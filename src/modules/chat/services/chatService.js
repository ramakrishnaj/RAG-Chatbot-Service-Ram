/**
 * Chat Service
 * Handles chat conversations using LangChain and RAG
 */

const { v4: uuidv4 } = require('uuid');

const prismaManager = require('../../../config/prisma');
const langchainManager = require('../../../config/langchain');
const LangChainToolAdapter = require('../../../services/langchainToolAdapter');
const liveChatService = require('../../liveChat/services/liveChatService');
const logger = require('../../../utils/logger');

class ChatService {
  constructor() {
    this.activeChains = new Map(); // Cache for chat chains
    this.prisma = prismaManager.getClient();
  }

  /**
   * Initialize or resume a chat session
   * Resumes recent ACTIVE conversations (< 30 min), otherwise creates new one
   */
  async initializeChat(chatbotId, sessionId = null, inactivityMinutes = 30) {
    try {
      // Get chatbot configuration
      const chatbot = await this.prisma.chatbot.findUnique({
        where: { 
          id: chatbotId,
          isActive: true,
          isPublished: true,
        },
      });

      if (!chatbot) {
        throw new Error('Chatbot not found or not active');
      }

      // Generate session ID if not provided
      const actualSessionId = sessionId || uuidv4();

      // Check for existing ACTIVE conversation for this session
      const cutoffTime = new Date(Date.now() - inactivityMinutes * 60 * 1000);
      const existingConversation = await this.prisma.conversation.findFirst({
        where: {
          chatbotId,
          sessionId: actualSessionId,
          status: 'ACTIVE',
          updatedAt: {
            gte: cutoffTime, // Only resume if updated within last X minutes
          },
        },
        orderBy: {
          updatedAt: 'desc',
        },
      });

      // If found recent active conversation, return it for resuming
      if (existingConversation) {
        logger.info(`Found existing conversation ${existingConversation.id} for session ${actualSessionId}`);
        
        return {
          conversationId: existingConversation.id,
          resumed: true,
          sessionId: actualSessionId,
          handoffStatus: existingConversation.handoffStatus,
          chatbot: {
            id: chatbot.id,
            title: chatbot.title,
            agentName: chatbot.agentName,
            welcomeMessage: null, // Don't show welcome message on resume
            placeholderText: chatbot.placeholderText,
            appearance: chatbot.appearance,
            settings: chatbot.settings,
          },
        };
      }

      // No recent conversation found - don't create one yet
      // Conversation will be created when first user message is sent
      logger.info(`No existing conversation for session ${actualSessionId}, will create on first message`);

      return {
        conversationId: null, // No conversation created yet
        resumed: false,
        sessionId: actualSessionId,
        chatbot: {
          id: chatbot.id,
          title: chatbot.title,
          agentName: chatbot.agentName,
          welcomeMessage: chatbot.welcomeMessage,
          placeholderText: chatbot.placeholderText,
          appearance: chatbot.appearance,
          settings: chatbot.settings,
        },
      };

    } catch (error) {
      logger.error('Error initializing chat:', error);
      throw error;
    }
  }

  /**
   * Human agent handoff check, run after the user message is saved.
   * Returns null when the AI should answer; otherwise the handoff state
   * (the AI stays silent while a human is handling the conversation).
   * @returns {Promise<null|{status: string, agentName: string|null, notice: object|null}>}
   */
  async handleHumanHandoff(conversation, conversationId, message) {
    if (liveChatService.isHandedOff(conversation)) {
      await this.updateConversationStats(conversationId);
      return {
        status: conversation.handoffStatus,
        agentName: conversation.assignedAgentName || null,
        notice: null,
      };
    }

    if (liveChatService.detectHandoffIntent(message)) {
      const { notice, handoffStatus } = await liveChatService.requestHandoff(conversationId);
      await this.updateConversationStats(conversationId);
      return { status: handoffStatus, agentName: null, notice };
    }

    return null;
  }

  /**
   * Process a chat message
   */
  async processMessage(conversationId, message, metadata = {}, chatbotId = null, sessionId = null) {
    try {
      // Periodically clean up stale conversations (every ~10th message)
      // This is a lightweight check that runs occasionally
      if (Math.random() < 0.1) {
        this.endStaleConversations(30).catch(err => {
          logger.warn('Background cleanup of stale conversations failed:', err);
        });
      }

      let conversation = null;
      let actualConversationId = conversationId;

      // If conversationId is not provided, create a new conversation
      if (!actualConversationId) {
        if (!chatbotId || !sessionId) {
          throw new Error('Chatbot ID and Session ID are required when conversation ID is not provided');
        }

        // Get chatbot configuration
        const chatbot = await this.prisma.chatbot.findUnique({
          where: { 
            id: chatbotId,
            isActive: true,
            isPublished: true,
          },
        });

        if (!chatbot) {
          throw new Error('Chatbot not found or not active');
        }

        // Create new conversation
        actualConversationId = uuidv4();
        const newConversation = await this.prisma.conversation.create({
          data: {
            id: actualConversationId,
            chatbotId,
            sessionId,
            status: 'ACTIVE',
            visitorInfo: {
              userAgent: metadata.userAgent || null,
              ipAddress: metadata.ipAddress || null,
              referrer: metadata.referrer || null,
            },
          },
        });

        logger.info(`Created new conversation ${actualConversationId} for session ${sessionId} on first message`);

        // Save welcome message as first BOT message in conversation history
        // This welcome message will be included in the chat history sent to the LLM
        if (chatbot.welcomeMessage && chatbot.welcomeMessage.trim()) {
          await this.prisma.message.create({
            data: {
              id: uuidv4(),
              conversationId: newConversation.id,
              sender: 'BOT',
              content: chatbot.welcomeMessage,
              metadata: {
                type: 'welcome',
                model: chatbot.aiConfig?.model || 'gpt-4o-mini',
                timestamp: new Date().toISOString(),
              },
            },
          });
          logger.info(`Saved welcome message for conversation ${newConversation.id} - will be included in LLM context`);
        }

        // Fetch the conversation with chatbot and messages for processing
        conversation = await this.prisma.conversation.findUnique({
          where: { id: actualConversationId },
          include: {
            chatbot: true,
            messages: {
              orderBy: { createdAt: 'desc' },
              // Fetch all messages - no limit to preserve full conversation context
            },
          },
        });
      } else {
        // Get existing conversation
        conversation = await this.prisma.conversation.findUnique({
          where: { id: actualConversationId },
          include: {
            chatbot: true,
            messages: {
              orderBy: { createdAt: 'desc' },
              // Fetch all messages - no limit to preserve full conversation context
            },
          },
        });

        if (!conversation) {
          throw new Error('Conversation not found');
        }
      }

      if (conversation.status === 'ENDED') {
        throw new Error('Conversation has ended');
      }

      if (!conversation.chatbot.isActive) {
        throw new Error('Chatbot is not active');
      }

      // Save user message
      const userMessage = await this.prisma.message.create({
        data: {
          id: uuidv4(),
          conversationId: actualConversationId,
          sender: 'USER',
          content: message,
          metadata: metadata || {},
        },
      });

      // Human agent handoff: skip the AI while staff are handling the conversation
      const handoff = await this.handleHumanHandoff(conversation, actualConversationId, message);
      if (handoff) {
        return {
          messageId: handoff.notice?.id || null,
          response: handoff.notice?.content || null,
          conversationId: actualConversationId,
          timestamp: handoff.notice?.createdAt || userMessage.createdAt,
          ipAddress: metadata.ipAddress || null,
          toolCalls: [],
          ragRetrievals: [],
          handoff: { status: handoff.status, agentName: handoff.agentName },
        };
      }

      // Generate assistant message ID upfront so RAG retrievals can be linked to it
      const assistantMessageId = uuidv4();

      // Create assistant message placeholder FIRST so RAG retrievals can reference it
      // We'll update it with the actual response later
      const assistantMessage = await this.prisma.message.create({
        data: {
          id: assistantMessageId,
          conversationId: actualConversationId,
          sender: 'BOT',
          content: '', // Placeholder - will be updated with actual response
          metadata: {
            model: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
            timestamp: new Date().toISOString(),
            status: 'GENERATING', // Indicate message is being generated
          },
        },
      });

      // Get chat chain (pass assistant message ID for RAG tracking)
      const chatChain = await this.getChatChain(conversation.chatbot, assistantMessageId);

      // Generate response (pass assistant message ID for RAG/tool tracking)
      const response = await this.generateResponse(
        chatChain,
        message,
        conversation.messages,
        conversation.chatbot,
        assistantMessageId
      );

      // Update assistant message with actual response
      await this.prisma.message.update({
        where: { id: assistantMessageId },
        data: {
          content: response,
          metadata: {
            model: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
            timestamp: new Date().toISOString(),
            status: 'COMPLETED',
          },
        },
      });

      // Fetch tool calls and RAG retrievals for the assistant message (audit trail)
      const messageWithAudit = await this.prisma.message.findUnique({
        where: { id: assistantMessage.id },
        include: {
          toolCalls: {
            include: {
              tool: {
                select: {
                  id: true,
                  name: true,
                  displayName: true,
                  description: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          ragRetrievals: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      // Update conversation stats
      await this.updateConversationStats(actualConversationId);

      return {
        messageId: assistantMessage.id,
        response,
        conversationId: actualConversationId,
        timestamp: assistantMessage.createdAt,
        ipAddress: metadata.ipAddress || null,
        toolCalls: messageWithAudit.toolCalls.map(tc => ({
          id: tc.id,
          tool: {
            id: tc.tool.id,
            name: tc.tool.name,
            displayName: tc.tool.displayName,
            description: tc.tool.description,
          },
          functionName: tc.functionName,
          parameters: tc.parameters,
          result: tc.result,
          status: tc.status,
          duration: tc.duration,
          error: tc.error,
          executedAt: tc.createdAt,
        })),
        ragRetrievals: messageWithAudit.ragRetrievals.map(rr => ({
          id: rr.id,
          query: rr.query,
          retrievedChunks: rr.retrievedChunks,
          totalDocumentsSearched: rr.totalDocumentsSearched,
          totalChunksRetrieved: rr.totalChunksRetrieved,
          averageSimilarity: rr.averageSimilarity,
          contextLength: rr.contextLength,
          status: rr.status,
          duration: rr.duration,
          error: rr.error,
          retrievedAt: rr.createdAt,
        })),
      };

    } catch (error) {
      logger.error('Error processing message:', error);
      throw error;
    }
  }

  /**
   * Get or create chat chain for a chatbot
   * @param {Object} chatbot - Chatbot object
   * @param {string|null} messageId - Optional message ID for RAG tracking
   */
  async getChatChain(chatbot, messageId = null) {
    try {
      const cacheKey = `${chatbot.id}_${chatbot.updatedAt.getTime()}`;
      
      // Check cache first
      if (this.activeChains.has(cacheKey)) {
        return this.activeChains.get(cacheKey);
      }

      // Clear old cache entries for this chatbot
      for (const [key] of this.activeChains) {
        if (key.startsWith(`${chatbot.id}_`)) {
          this.activeChains.delete(key);
        }
      }

      // Get system prompt
      const systemPrompt = await this.buildSystemPrompt(chatbot);

      // Get attached tools
      const chatbotTools = await this.getChatbotTools(chatbot.id);

      // Create chat model with chatbot-specific config
      const chatModel = langchainManager.getChatModel({
        model: chatbot.aiConfig?.model || 'gpt-4o-mini',
        temperature: chatbot.aiConfig?.temperature || 0.7,
        maxTokens: parseInt(chatbot.aiConfig?.maxTokens) || 150,
      });

      let chatChain;

      // Check if chatbot has linked documents
      const linkedDocuments = await this.getLinkedDocuments(chatbot.id);

      if (linkedDocuments.length > 0) {
        // Create RAG-enabled chat chain with tools (pass messageId for tracking)
        chatChain = await this.createRAGChain(chatbot, systemPrompt, chatModel, chatbotTools, messageId);
        logger.info(`Created RAG chain for chatbot ${chatbot.id} with ${linkedDocuments.length} documents and ${chatbotTools.length} tools`);
      } else {
        // Create simple chat chain with tools
        chatChain = await this.createSimpleChatChain(systemPrompt, chatModel, chatbotTools);
        logger.info(`Created simple chat chain for chatbot ${chatbot.id} with ${chatbotTools.length} tools`);
      }

      // Cache the chain
      this.activeChains.set(cacheKey, chatChain);

      return chatChain;

    } catch (error) {
      logger.error('Error getting chat chain:', error);
      throw error;
    }
  }

  /**
   * Build system prompt for chatbot
   */
  async buildSystemPrompt(chatbot) {
    let systemPrompt = `You are ${chatbot.agentName}, a helpful AI assistant.`;

    // Add custom system prompt if available
    if (chatbot.aiConfig?.systemPrompt) {
      systemPrompt = chatbot.aiConfig.systemPrompt;
    }

    // Prepend global prompts (system-level reusable prompts)
    try {
      const globalPrompts = await this.getActiveGlobalPromptsForChatbot(chatbot);
      if (globalPrompts.length > 0) {
        const globalText = globalPrompts
          .map((p, idx) => `${idx + 1}. ${p.content}`.trim())
          .filter(Boolean)
          .join('\n');

        if (globalText) {
          systemPrompt = `Global System Instructions:\n${globalText}\n\n${systemPrompt}`;
        }
      }
    } catch (error) {
      logger.warn('Failed to load global prompts for chatbot', {
        chatbotId: chatbot?.id,
        error: error.message,
      });
    }

    // Add custom prompts/instructions
    if (chatbot.prompts && Array.isArray(chatbot.prompts) && chatbot.prompts.length > 0) {
      systemPrompt += '\n\nAdditional Instructions:\n';
      chatbot.prompts.forEach((prompt, index) => {
        systemPrompt += `${index + 1}. ${prompt}\n`;
      });
    }

    // Add behavior guidelines
    systemPrompt += `

Behavior Guidelines:
- Be helpful, friendly, and professional
- Keep responses concise and relevant
- If you don't know something, admit it honestly
- Stay in character as ${chatbot.agentName}
- Follow any specific instructions provided above`;

    return systemPrompt;
  }

  /**
   * Get active global prompts that apply to this chatbot.
   * Rules:
   * - Only prompts owned by the chatbot owner (chatbot.userId)
   * - Must be isActive = true
   * - Included if applyToAllChatbots = true OR explicitly attached via ChatbotGlobalPrompt
   * - Ordered: applyToAll first (stable), then attached by priority desc, createdAt asc
   */
  async getActiveGlobalPromptsForChatbot(chatbot) {
    if (!chatbot?.userId) return [];

    // Apply-to-all prompts
    const [applyToAll, attached] = await Promise.all([
      this.prisma.globalPrompt.findMany({
        where: {
          userId: chatbot.userId,
          isActive: true,
          applyToAllChatbots: true,
        },
        orderBy: [{ updatedAt: 'desc' }],
        select: { id: true, name: true, content: true, applyToAllChatbots: true },
      }),
      this.prisma.chatbotGlobalPrompt.findMany({
        where: {
          chatbotId: chatbot.id,
          globalPrompt: {
            userId: chatbot.userId,
            isActive: true,
          },
        },
        orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
        select: {
          priority: true,
          globalPrompt: {
            select: { id: true, name: true, content: true, applyToAllChatbots: true },
          },
        },
      }),
    ]);

    const attachedPrompts = attached.map((x) => x.globalPrompt);

    // De-duplicate (applyToAll + attached could overlap)
    const merged = new Map();
    for (const p of [...applyToAll, ...attachedPrompts]) {
      if (!p?.id) continue;
      if (!merged.has(p.id)) merged.set(p.id, p);
    }

    return Array.from(merged.values());
  }

  /**
   * Generate response using LangChain with proper function calling
   */
  async generateResponse(chatChain, message, conversationHistory, chatbot, messageId = null) {
    try {
      // Get chatbot tools for LangChain function calling
      const chatbotTools = await this.getChatbotTools(chatbot.id);

      // Format conversation history for LangChain
      const chatHistory = [];
      
      if (conversationHistory && conversationHistory.length > 0) {
        // Pass complete conversation history to maintain context
        // Reverse to get chronological order (oldest first)
        const allMessages = conversationHistory.reverse();

        for (const msg of allMessages) {
          if (msg.sender === 'USER') {
            chatHistory.push(['human', msg.content]);
          } else if (msg.sender === 'BOT' || msg.sender === 'AGENT') {
            chatHistory.push(['assistant', msg.content]);
          }
        }
      }

      // Add current message
      chatHistory.push(['human', message]);

      // Log chat history for debugging
      const hasWelcomeMessage = conversationHistory?.some(msg => msg.sender === 'BOT' && msg.metadata?.type === 'welcome');
      logger.info('📝 Chat History passed to LLM', {
        historyLength: chatHistory.length,
        totalMessagesInConversation: conversationHistory?.length || 0,
        messageId,
        firstMessage: chatHistory.length > 0 ? chatHistory[0] : null,
        lastMessage: chatHistory.length > 0 ? chatHistory[chatHistory.length - 1] : null,
        includesWelcomeMessage: hasWelcomeMessage || false,
        welcomeMessageInHistory: hasWelcomeMessage ? conversationHistory.find(msg => msg.metadata?.type === 'welcome')?.content : null,
        note: 'Complete conversation history is now passed to maintain full context'
      });

      // If chatbot has tools, use LangChain function calling
      if (chatbotTools.length > 0) {
        return await this.generateResponseWithLangChainTools(chatChain, message, chatHistory, chatbotTools, chatbot, messageId);
      } else {
        // No tools - use regular chat chain
      const response = await chatChain.invoke({
        question: message,
        chat_history: chatHistory,
          messageId: messageId, // Pass messageId for RAG tracking
      });
      return response.trim();
      }

    } catch (error) {
      logger.error('Error generating response:', error);
      
      // Fallback response
      return `I apologize, but I'm having trouble processing your request right now. Please try again in a moment.`;
    }
  }

  /**
   * Generate streaming response for widget
   * Returns an async generator that yields tokens
   */
  async *streamResponse(conversationId, message, metadata = {}, chatbotId = null, sessionId = null) {
    try {
      let conversation = null;
      let actualConversationId = conversationId;

      // If conversationId is not provided, create a new conversation
      if (!actualConversationId) {
        if (!chatbotId || !sessionId) {
          throw new Error('Chatbot ID and Session ID are required when conversation ID is not provided');
        }

        // Get chatbot configuration
        const chatbot = await this.prisma.chatbot.findUnique({
          where: { 
            id: chatbotId,
            isActive: true,
            isPublished: true,
          },
        });

        if (!chatbot) {
          throw new Error('Chatbot not found or not active');
        }

        // Create new conversation
        actualConversationId = uuidv4();
        const newConversation = await this.prisma.conversation.create({
          data: {
            id: actualConversationId,
            chatbotId,
            sessionId,
            status: 'ACTIVE',
            visitorInfo: {
              userAgent: metadata.userAgent || null,
              ipAddress: metadata.ipAddress || null,
              referrer: metadata.referrer || null,
            },
          },
        });

        logger.info(`Created new conversation ${actualConversationId} for session ${sessionId} on first message (streaming)`);

        // Save welcome message as first BOT message in conversation history
        if (chatbot.welcomeMessage && chatbot.welcomeMessage.trim()) {
          await this.prisma.message.create({
            data: {
              id: uuidv4(),
              conversationId: newConversation.id,
              sender: 'BOT',
              content: chatbot.welcomeMessage,
              metadata: {
                type: 'welcome',
                model: chatbot.aiConfig?.model || 'gpt-4o-mini',
                timestamp: new Date().toISOString(),
              },
            },
          });
          logger.info(`Saved welcome message for conversation ${newConversation.id}`);
        }

        // Fetch the conversation with chatbot and messages for processing
        conversation = await this.prisma.conversation.findUnique({
          where: { id: actualConversationId },
          include: {
            chatbot: true,
            messages: {
              orderBy: { createdAt: 'desc' },
              // Fetch all messages - no limit to preserve full conversation context
            },
          },
        });
      } else {
        // Get existing conversation
        conversation = await this.prisma.conversation.findUnique({
          where: { id: actualConversationId },
          include: {
            chatbot: true,
            messages: {
              orderBy: { createdAt: 'desc' },
              // Fetch all messages - no limit to preserve full conversation context
            },
          },
        });

        if (!conversation) {
          throw new Error('Conversation not found');
        }
      }

      if (conversation.status === 'ENDED') {
        throw new Error('Conversation has ended');
      }

      if (!conversation.chatbot.isActive) {
        throw new Error('Chatbot is not active');
      }

      // Save user message
      const userMessage = await this.prisma.message.create({
        data: {
          id: uuidv4(),
          conversationId: actualConversationId,
          sender: 'USER',
          content: message,
          metadata: metadata || {},
        },
      });

      // Human agent handoff: skip the AI while staff are handling the conversation
      const handoff = await this.handleHumanHandoff(conversation, actualConversationId, message);
      if (handoff) {
        if (handoff.notice) {
          yield { type: 'token', content: handoff.notice.content };
        }
        yield {
          type: 'done',
          messageId: handoff.notice?.id || null,
          conversationId: actualConversationId,
          timestamp: new Date().toISOString(),
          ipAddress: metadata.ipAddress || null,
          toolCalls: [],
          ragRetrievals: [],
          handoff: { status: handoff.status, agentName: handoff.agentName },
        };
        return;
      }

      // Generate assistant message ID upfront
      const assistantMessageId = uuidv4();

      // Create assistant message placeholder
      const assistantMessage = await this.prisma.message.create({
        data: {
          id: assistantMessageId,
          conversationId: actualConversationId,
          sender: 'BOT',
          content: '',
          metadata: {
            model: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
            timestamp: new Date().toISOString(),
            status: 'GENERATING',
          },
        },
      });

      // Get chat chain
      const chatChain = await this.getChatChain(conversation.chatbot, assistantMessageId);

      // Get chatbot tools
      const chatbotTools = await this.getChatbotTools(conversation.chatbot.id);

      // Format conversation history
      const chatHistory = [];
      if (conversation.messages && conversation.messages.length > 0) {
        // Pass complete conversation history to maintain context
        // Reverse to get chronological order (oldest first)
        const allMessages = conversation.messages.reverse();

        for (const msg of allMessages) {
          if (msg.sender === 'USER') {
            chatHistory.push(['human', msg.content]);
          } else if (msg.sender === 'BOT' || msg.sender === 'AGENT') {
            chatHistory.push(['assistant', msg.content]);
          }
        }
      }
      chatHistory.push(['human', message]);

      let fullResponse = '';
      let toolCalls = [];
      let ragRetrievals = [];

      // Stream response based on whether tools are available
      if (chatbotTools.length > 0) {
        // Use LangChain tools with streaming
        const { ChatOpenAI } = require('@langchain/openai');
        const { createReactAgent } = require('@langchain/langgraph/prebuilt');
        const LangChainToolAdapter = require('../../../services/langchainToolAdapter');

        const langchainTools = LangChainToolAdapter.createLangChainTools(chatbotTools, assistantMessageId);
        const model = new ChatOpenAI({
          openAIApiKey: process.env.OPENAI_API_KEY,
          modelName: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
          temperature: conversation.chatbot.aiConfig?.temperature || 0.7,
          maxTokens: parseInt(conversation.chatbot.aiConfig?.maxTokens) || 150,
          streaming: true,
        });

        const systemPrompt = await this.buildSystemPrompt(conversation.chatbot);
        const linkedDocuments = await this.getLinkedDocuments(conversation.chatbot.id);
        let ragContext = '';

        if (linkedDocuments.length > 0) {
          try {
            ragContext = await this.retrieveRelevantContext(conversation.chatbot.id, message, 4, assistantMessageId);
          } catch (error) {
            logger.warn('Error retrieving RAG context:', error);
            ragContext = 'No relevant context found.';
          }
        }

        const completeSystemPrompt = linkedDocuments.length > 0 
          ? `${systemPrompt}\n\nContext from knowledge base:\n${ragContext}\n\nCRITICAL INSTRUCTIONS:\n- You MUST prioritize information from the above context when available\n- Use tools when you need external data or real-time information\n- Stay in character as ${conversation.chatbot.agentName || 'Assistant'}`
          : systemPrompt;

        const agentExecutor = createReactAgent({
          llm: model,
          tools: langchainTools,
          stateModifier: completeSystemPrompt,
        });

        // Stream the agent execution (await to get the async iterable)
        const stream = await agentExecutor.stream({
          messages: [
            ...chatHistory.map(([role, content]) => ({
              role: role === 'human' ? 'user' : 'assistant',
              content
            })),
            { role: 'user', content: message }
          ]
        });

        // Yield tokens as they come
        let lastContent = '';
        let chunkCount = 0;
        for await (const chunk of stream) {
          chunkCount++;
          
          // LangGraph returns chunks with structure: { agent: { messages: [...] } }
          const messages = chunk?.agent?.messages || chunk?.messages;
          
          if (messages && messages.length > 0) {
            const lastMessage = messages[messages.length - 1];
            
            // Extract content from LangChain message structure
            // LangChain messages have content in kwargs.content
            const content = lastMessage?.kwargs?.content || lastMessage?.content;
            
            if (content && typeof content === 'string') {
              // For LangGraph agent, we get the full response in one chunk (not streaming tokens)
              // So we need to yield it all at once or character by character
              if (content !== lastContent) {
                // Yield the new content incrementally
                const newToken = content.slice(lastContent.length);
                if (newToken) {
                  fullResponse = content;
                  yield { type: 'token', content: newToken };
                  lastContent = content;
                }
              }
            }
          }
        }
        
        logger.info(`🏁 Agent streaming completed`, { 
          totalChunks: chunkCount, 
          fullResponseLength: fullResponse.length 
        });
      } else {
        // No tools - stream from regular chain
        // For RAG chains, we need to use the model's streaming directly
        const { ChatOpenAI } = require('@langchain/openai');
        const chatModel = new ChatOpenAI({
          openAIApiKey: process.env.OPENAI_API_KEY,
          modelName: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
          temperature: conversation.chatbot.aiConfig?.temperature || 0.7,
          maxTokens: parseInt(conversation.chatbot.aiConfig?.maxTokens) || 150,
          streaming: true,
        });

        // Get RAG context if needed
        const linkedDocuments = await this.getLinkedDocuments(conversation.chatbot.id);
        let ragContext = '';
        if (linkedDocuments.length > 0) {
          try {
            ragContext = await this.retrieveRelevantContext(conversation.chatbot.id, message, 4, assistantMessageId);
          } catch (error) {
            logger.warn('Error retrieving RAG context:', error);
            ragContext = 'No relevant context found.';
          }
        }

        // Format messages for streaming
        const messages = chatHistory.map(([role, content]) => ({
          role: role === 'human' ? 'user' : 'assistant',
          content
        }));

        // Add system message with RAG context if available
        const systemPrompt = await this.buildSystemPrompt(conversation.chatbot);
        if (ragContext) {
          messages.unshift({
            role: 'system',
            content: `${systemPrompt}\n\nContext from knowledge base:\n${ragContext}`
          });
        } else {
          messages.unshift({
            role: 'system',
            content: systemPrompt
          });
        }

        // Add current user message
        messages.push({ role: 'user', content: message });

        // Stream from model
        const stream = await chatModel.stream(messages);
        for await (const chunk of stream) {
          if (chunk && chunk.content) {
            const token = chunk.content;
            fullResponse += token;
            yield { type: 'token', content: token };
          }
        }
      }

      // Update assistant message with full response
      await this.prisma.message.update({
        where: { id: assistantMessageId },
        data: {
          content: fullResponse.trim(),
          metadata: {
            model: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
            timestamp: new Date().toISOString(),
            status: 'COMPLETED',
          },
        },
      });

      // Fetch tool calls and RAG retrievals
      const messageWithAudit = await this.prisma.message.findUnique({
        where: { id: assistantMessageId },
        include: {
          toolCalls: {
            include: {
              tool: {
                select: {
                  id: true,
                  name: true,
                  displayName: true,
                  description: true,
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
          ragRetrievals: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      toolCalls = messageWithAudit.toolCalls.map(tc => ({
        id: tc.id,
        tool: {
          id: tc.tool.id,
          name: tc.tool.name,
          displayName: tc.tool.displayName,
          description: tc.tool.description,
        },
        functionName: tc.functionName,
        parameters: tc.parameters,
        result: tc.result,
        status: tc.status,
        duration: tc.duration,
        error: tc.error,
        executedAt: tc.createdAt,
      }));

      ragRetrievals = messageWithAudit.ragRetrievals.map(rr => ({
        id: rr.id,
        query: rr.query,
        retrievedChunks: rr.retrievedChunks,
        totalDocumentsSearched: rr.totalDocumentsSearched,
        totalChunksRetrieved: rr.totalChunksRetrieved,
        averageSimilarity: rr.averageSimilarity,
        contextLength: rr.contextLength,
        status: rr.status,
        duration: rr.duration,
        error: rr.error,
        retrievedAt: rr.createdAt,
      }));

      // Update conversation stats
      await this.updateConversationStats(actualConversationId);

      // Yield final metadata
      yield { 
        type: 'done', 
        messageId: assistantMessageId,
        conversationId: actualConversationId,
        timestamp: new Date().toISOString(),
        ipAddress: metadata.ipAddress || null,
        toolCalls,
        ragRetrievals,
      };

    } catch (error) {
      logger.error('Error in streamResponse:', error);
      yield { type: 'error', error: error.message };
    }
  }

  /**
   * Generate response with LangChain function calling
   */
  async generateResponseWithLangChainTools(chatChain, message, chatHistory, chatbotTools, chatbot, messageId) {
    try {
      const { ChatOpenAI } = require('@langchain/openai');
      const { createReactAgent } = require('@langchain/langgraph/prebuilt');

      // Convert external tools to LangChain tools
      const langchainTools = LangChainToolAdapter.createLangChainTools(chatbotTools, messageId);
      
      logger.info('🛠️ Created LangChain tools', {
        toolCount: langchainTools.length,
        toolNames: langchainTools.map(t => t.name)
      });

      // Create a function calling enabled model (no manual binding needed)
      const model = new ChatOpenAI({
        openAIApiKey: process.env.OPENAI_API_KEY,
        modelName: chatbot.aiConfig?.model || 'gpt-4o-mini',
        temperature: chatbot.aiConfig?.temperature || 0.7,
        maxTokens: parseInt(chatbot.aiConfig?.maxTokens) || 150,
      });

      // Create system prompt for the agent
      const systemPrompt = await this.buildSystemPrompt(chatbot);
      
      // Check if chatbot has linked documents for RAG
      const linkedDocuments = await this.getLinkedDocuments(chatbot.id);
      let ragContext = '';
      
      if (linkedDocuments.length > 0) {
        // Retrieve relevant context from knowledge base (with messageId for tracking)
        try {
          ragContext = await this.retrieveRelevantContext(chatbot.id, message, 4, messageId);
          logger.info('📚 Retrieved RAG context for agent', {
            contextLength: ragContext.length,
            linkedDocuments: linkedDocuments.length,
            messageId
          });
        } catch (error) {
          logger.warn('Error retrieving RAG context for agent:', error);
          ragContext = 'No relevant context found in knowledge base.';
        }
      }
      
      // Build the complete system prompt with RAG context
      const completeSystemPrompt = linkedDocuments.length > 0 
        ? `${systemPrompt}

Context from knowledge base:
${ragContext}

CRITICAL INSTRUCTIONS:
- You MUST prioritize information from the above context when available
- Use tools when you need external data or real-time information
- If the context contains relevant information, use it in your response
- If asked about something not in the context or tools, admit you don't know
- Stay in character as ${chatbot.agentName || 'Assistant'}`
        : systemPrompt;

      // Create the modern React agent using LangGraph
      const agentExecutor = createReactAgent({
        llm: model,
        tools: langchainTools,
        stateModifier: completeSystemPrompt,
      });

      // Execute the agent
      logger.info('🚀 Executing LangChain agent', {
        input: message,
        toolCount: langchainTools.length
      });
      
      const result = await agentExecutor.invoke({
        messages: [
          ...chatHistory.map(([role, content]) => ({
            role: role === 'human' ? 'user' : 'assistant',
            content
          })),
          { role: 'user', content: message }
        ]
      });

      // Extract the final message content
      const finalMessage = result.messages[result.messages.length - 1];
      const output = finalMessage?.content || '';

      logger.info('📤 Agent execution completed', {
        output: output,
        outputLength: output?.length || 0
      });

      return output.trim();

    } catch (error) {
      logger.error('Error with LangChain function calling:', error);
      
      // Fallback to regular chat
      const response = await chatChain.invoke({
        question: message,
        chat_history: chatHistory,
        messageId: messageId, // Pass messageId for RAG tracking
      });
      return response.trim();
    }
  }






  /**
   * Update conversation statistics
   */
  async updateConversationStats(conversationId) {
    try {
      // Update the conversation's updatedAt timestamp to track last activity
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: {
          updatedAt: new Date(),
        },
      });

    } catch (error) {
      logger.error('Error updating conversation stats:', error);
      // Don't throw - this is not critical
    }
  }

  /**
   * Get conversation history
   */
  async getConversationHistory(conversationId, limit = 50) {
    try {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
            take: limit,
            include: {
              toolCalls: {
                include: {
                  tool: {
                    select: {
                      id: true,
                      name: true,
                      displayName: true,
                      description: true,
                    },
                  },
                },
                orderBy: { createdAt: 'asc' },
              },
              ragRetrievals: {
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          chatbot: {
            select: {
              id: true,
              title: true,
              agentName: true,
            },
          },
        },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Get analysis if available
      let analysis = null;
      try {
        const extractionService = require('../../extraction/services/extractionService');
        analysis = await extractionService.getConversationAnalysis(conversationId);
      } catch (error) {
        logger.debug('No analysis found or error fetching analysis', { conversationId, error: error.message });
      }

      // Extract visitor info from first USER message metadata if available
      const firstUserMessage = conversation.messages.find(msg => msg.sender === 'USER');
      const visitorInfo = { ...(conversation.visitorInfo || {}) };
      
      // Override with values from message metadata if available
      if (firstUserMessage && firstUserMessage.metadata) {
        if (firstUserMessage.metadata.ipAddress) {
          visitorInfo.ipAddress = firstUserMessage.metadata.ipAddress;
        }
        if (firstUserMessage.metadata.userAgent) {
          visitorInfo.userAgent = firstUserMessage.metadata.userAgent;
        }
        if (firstUserMessage.metadata.referrer) {
          visitorInfo.referrer = firstUserMessage.metadata.referrer;
        }
        if (firstUserMessage.metadata.url) {
          visitorInfo.url = firstUserMessage.metadata.url;
        }
      }

      return {
        conversationId: conversation.id,
        chatbot: conversation.chatbot,
        messages: conversation.messages.map(msg => ({
          id: msg.id,
          sender: msg.sender,
          content: msg.content,
          timestamp: msg.createdAt,
          metadata: msg.metadata,
          toolCalls: msg.toolCalls.map(tc => ({
            id: tc.id,
            tool: {
              id: tc.tool.id,
              name: tc.tool.name,
              displayName: tc.tool.displayName,
              description: tc.tool.description,
            },
            functionName: tc.functionName,
            parameters: tc.parameters,
            result: tc.result,
            status: tc.status,
            duration: tc.duration,
            error: tc.error,
            executedAt: tc.createdAt,
          })),
          ragRetrievals: msg.ragRetrievals.map(rr => ({
            id: rr.id,
            query: rr.query,
            retrievedChunks: rr.retrievedChunks,
            totalDocumentsSearched: rr.totalDocumentsSearched,
            totalChunksRetrieved: rr.totalChunksRetrieved,
            averageSimilarity: rr.averageSimilarity,
            contextLength: rr.contextLength,
            status: rr.status,
            duration: rr.duration,
            error: rr.error,
            retrievedAt: rr.createdAt,
          })),
        })),
        // Conversation metadata
        status: conversation.status, // ACTIVE or ENDED
        startedAt: conversation.startedAt,
        endedAt: conversation.endedAt,
        duration: conversation.duration, // in seconds
        visitorInfo: visitorInfo,
        stats: {
          messageCount: conversation.messages.length,
          createdAt: conversation.createdAt,
          lastMessageAt: conversation.updatedAt,
          totalToolCalls: conversation.messages.reduce((sum, msg) => sum + msg.toolCalls.length, 0),
          totalRAGRetrievals: conversation.messages.reduce((sum, msg) => sum + msg.ragRetrievals.length, 0),
        },
        // Include analysis if available
        analysis: analysis ? {
          conversationSummary: analysis.conversationSummary,
          conversationSuccessful: analysis.conversationSuccessful,
          userSentiment: analysis.userSentiment,
          extractedData: analysis.extractedData,
          extractionConfig: analysis.extractionConfig ? {
            id: analysis.extractionConfig.id,
            name: analysis.extractionConfig.name,
            displayName: analysis.extractionConfig.displayName,
          } : null,
          metadata: {
            tokensUsed: analysis.tokensUsed,
            processingTime: analysis.processingTime,
            modelUsed: analysis.modelUsed,
            createdAt: analysis.createdAt,
          },
        } : null,
      };

    } catch (error) {
      logger.error('Error getting conversation history:', error);
      throw error;
    }
  }

  /**
   * End conversation and calculate duration
   * @param {string} conversationId - The conversation ID
   * @param {string} reason - Reason for ending (manual, timeout, user_closed_widget, page_unload, etc.)
   */
  async endConversation(conversationId, reason = 'manual') {
    try {
      // Get conversation to calculate duration and get chatbotId
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { 
          startedAt: true, 
          updatedAt: true,  // For accurate duration on timeout
          status: true,
          chatbotId: true  // Need chatbotId for webhook
        },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Don't re-end already ended conversations
      if (conversation.status === 'ENDED' || conversation.status === 'ABANDONED') {
        return {
          success: true,
          message: 'Conversation already ended',
          alreadyEnded: true,
          status: conversation.status,
        };
      }

      // Check if there are any USER messages in the conversation
      // Only send webhook if there's at least one user message (not just welcome message)
      const userMessageCount = await this.prisma.message.count({
        where: {
          conversationId,
          sender: 'USER',
        },
      });

      const hasUserMessages = userMessageCount > 0;

      const endedAt = new Date();
      
      // For timeout-based endings, use updatedAt (last activity) for duration
      // For user-initiated endings, use current time
      const durationStartTime = (reason === 'timeout' || reason === 'auto_end' || reason === 'inactivity') 
        ? conversation.updatedAt 
        : endedAt;
      const durationMs = durationStartTime.getTime() - conversation.startedAt.getTime();
      const durationSeconds = Math.floor(durationMs / 1000);

      // Determine status based on reason
      let status = 'ENDED';
      if (reason === 'timeout' || reason === 'auto_end' || reason === 'inactivity') {
        status = 'ABANDONED';
      }

      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: {
          status,
          endedAt,
          duration: durationSeconds,
          customFields: {
            endReason: reason,
            endedBy: (reason === 'timeout' || reason === 'auto_end' || reason === 'inactivity') ? 'system' : 'user',
            endedAt: endedAt.toISOString(),
          },
        },
      });

      logger.info(`Conversation ${conversationId} ended`, {
        reason,
        status,
        duration: `${durationSeconds}s`,
        hasUserMessages,
        userMessageCount,
      });

      // Only process extraction and send webhook if there are user messages
      // Skip if conversation only has welcome message (no actual user interaction)
      if (hasUserMessages) {
        // Process extraction first (wait for it), then send webhook with analysis included
        let analysis = null;
        try {
          analysis = await this.processExtraction(conversationId);
        } catch (err) {
          logger.warn('Failed to process extraction:', err.message);
          // Continue even if extraction fails - send webhook without analysis
        }

        // Send webhook notification with analysis included (if available)
        this.sendEndConversationWebhook(conversation.chatbotId, conversationId, reason, analysis).catch(err => {
          logger.warn('Failed to send end conversation webhook:', err.message);
        });
      } else {
        logger.info(`Skipping webhook for conversation ${conversationId} - no user messages (only welcome message)`);
      }

      return {
        success: true,
        message: 'Conversation ended successfully',
        endedAt,
        duration: durationSeconds,
        reason,
        status,
        hasUserMessages,
      };

    } catch (error) {
      logger.error('Error ending conversation:', error);
      throw error;
    }
  }

  /**
   * Process extraction when conversation ends
   * @param {string} conversationId - The conversation ID
   */
  async processExtraction(conversationId) {
    try {
      // Dynamically require to avoid circular dependency
      const extractionService = require('../../extraction/services/extractionService');
      
      logger.info('Processing extraction for conversation', { conversationId });
      
      const analysis = await extractionService.processConversation(conversationId);
      
      // Note: Analysis webhook is now sent as part of end conversation webhook
      // Only send separate analysis webhook if end webhook wasn't sent (edge case)
      // This happens if conversation was already ended before extraction completed
      
      return analysis;
    } catch (error) {
      // Log but don't throw - extraction failures shouldn't break conversation ending
      logger.warn('Error processing extraction:', {
        conversationId,
        error: error.message,
      });
      return null;
    }
  }

  /**
   * Send webhook notification when conversation ends
   * @param {string} chatbotId - The chatbot ID
   * @param {string} conversationId - The conversation ID
   * @param {string} reason - The reason for conversation ending
   * @param {object|null} analysis - Optional analysis data to include in webhook
   */
  async sendEndConversationWebhook(chatbotId, conversationId, reason = 'manual', analysis = null) {
    try {
      // Dynamically require to avoid circular dependency
      const webhookDeliveryService = require('../../webhook/services/webhookDeliveryService');

      // Get chatbot to include phoneAgentUrl in payload
      const chatbot = await this.prisma.chatbot.findUnique({
        where: { id: chatbotId },
        select: { phoneAgentUrl: true },
      });

      const event = reason === 'timeout' ? 'conversation.abandoned' : 'conversation.ended';
      
      const payload = {
        event, // Include event type in payload
        chatid: chatbotId,
        chatbotId,
        conversationId,
        action: 'endnotification',
        phoneAgentUrl: chatbot?.phoneAgentUrl || null,
        timestamp: new Date().toISOString(),
      };

      // Include analysis if available
      if (analysis) {
        payload.analysis = {
          conversation_summary: analysis.conversationSummary,
          conversation_successful: analysis.conversationSuccessful,
          user_sentiment: analysis.userSentiment,
          extracted_data: analysis.extractedData,
        };
        payload.metadata = {
          extractionConfigId: analysis.extractionConfigId,
          tokensUsed: analysis.tokensUsed,
          processingTime: analysis.processingTime,
          modelUsed: analysis.modelUsed,
        };
      }

      logger.info('Sending end conversation webhook', { 
        chatbotId, 
        conversationId,
        event,
        reason,
      });

      // Send webhook (this will use the configured webhook for the chatbot)
      await webhookDeliveryService.sendWebhook(chatbotId, event, payload);

    } catch (error) {
      // Log but don't throw - webhook failures shouldn't break conversation ending
      logger.warn('Error sending end conversation webhook:', {
        chatbotId,
        conversationId,
        error: error.message
      });
    }
  }

  /**
   * Send webhook notification when analysis is completed
   * @param {string} conversationId - The conversation ID
   * @param {object} analysis - The analysis result
   */
  async sendAnalysisWebhook(conversationId, analysis) {
    try {
      // Get conversation to get chatbotId
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { chatbotId: true, endedAt: true },
      });

      if (!conversation) {
        logger.warn('Conversation not found for analysis webhook', { conversationId });
        return;
      }

      // Get chatbot to include phoneAgentUrl in payload
      const chatbot = await this.prisma.chatbot.findUnique({
        where: { id: conversation.chatbotId },
        select: { phoneAgentUrl: true },
      });

      // Dynamically require to avoid circular dependency
      const webhookDeliveryService = require('../../webhook/services/webhookDeliveryService');

      const payload = {
        event: 'conversation.analyzed',
        chatbotId: conversation.chatbotId,
        conversationId,
        endedAt: conversation.endedAt?.toISOString() || new Date().toISOString(),
        phoneAgentUrl: chatbot?.phoneAgentUrl || null,
        analysis: {
          conversation_summary: analysis.conversationSummary,
          conversation_successful: analysis.conversationSuccessful,
          user_sentiment: analysis.userSentiment,
          extracted_data: analysis.extractedData,
        },
        metadata: {
          extractionConfigId: analysis.extractionConfigId,
          tokensUsed: analysis.tokensUsed,
          processingTime: analysis.processingTime,
          modelUsed: analysis.modelUsed,
        },
        timestamp: new Date().toISOString(),
      };

      logger.info('Sending analysis webhook', { 
        chatbotId: conversation.chatbotId,
        conversationId,
      });

      // Send webhook (this will use the configured webhook for the chatbot)
      await webhookDeliveryService.sendWebhook(conversation.chatbotId, 'conversation.analyzed', payload);

    } catch (error) {
      // Log but don't throw - webhook failures shouldn't break extraction
      logger.warn('Error sending analysis webhook:', {
        conversationId,
        error: error.message
      });
    }
  }

  /**
   * Auto-end stale conversations (inactive for > 30 minutes)
   * @param {number} inactivityMinutes - Minutes of inactivity before auto-ending (default: 30)
   * @returns {Object} - { endedCount, conversationIds }
   */
  async endStaleConversations(inactivityMinutes = 30) {
    try {
      const cutoffTime = new Date(Date.now() - inactivityMinutes * 60 * 1000);

      // Find ACTIVE conversations that haven't been updated since cutoff
      const staleConversations = await this.prisma.conversation.findMany({
        where: {
          status: 'ACTIVE',
          updatedAt: {
            lt: cutoffTime,
          },
        },
        select: {
          id: true,
          startedAt: true,
          updatedAt: true,
        },
      });

      if (staleConversations.length === 0) {
        return {
          endedCount: 0,
          conversationIds: [],
        };
      }

      // End each stale conversation
      const conversationIds = [];
      for (const conv of staleConversations) {
        const durationMs = conv.updatedAt.getTime() - conv.startedAt.getTime();
        const durationSeconds = Math.floor(durationMs / 1000);

        await this.prisma.conversation.update({
          where: { id: conv.id },
          data: {
            status: 'ENDED',
            endedAt: conv.updatedAt, // Use last activity time as end time
            duration: durationSeconds,
          },
        });

        conversationIds.push(conv.id);
      }

      logger.info(`Auto-ended ${staleConversations.length} stale conversations (inactive > ${inactivityMinutes} min)`);

      return {
        endedCount: staleConversations.length,
        conversationIds,
      };

    } catch (error) {
      logger.error('Error ending stale conversations:', error);
      throw error;
    }
  }

  /**
   * Auto-end stale conversations based on each chatbot's individual timeout setting
   * This respects per-chatbot inactivityTimeout configuration
   * @returns {Object} - { totalChecked, staleFound, endedCount, failedCount, conversationIds, duration }
   */
  async autoEndStaleConversations() {
    const startTime = Date.now();
    
    try {
      logger.info('🧹 Running auto-end stale conversations check...');

      // Find all ACTIVE conversations with their chatbot settings
      const activeConversations = await this.prisma.conversation.findMany({
        where: {
          status: 'ACTIVE',
        },
        select: {
          id: true,
          chatbotId: true,
          startedAt: true,
          updatedAt: true,
          chatbot: {
            select: {
              settings: true,
            },
          },
        },
      });

      if (activeConversations.length === 0) {
        logger.info('No active conversations to check');
        return {
          totalChecked: 0,
          staleFound: 0,
          endedCount: 0,
          failedCount: 0,
          conversationIds: [],
          duration: Date.now() - startTime,
        };
      }

      logger.info(`Checking ${activeConversations.length} active conversations for staleness`);

      const staleConversations = [];
      const now = new Date();

      // Check each conversation against its chatbot's timeout
      for (const conv of activeConversations) {
        try {
          // Get timeout from chatbot settings (default: 30 minutes)
          const settings = conv.chatbot.settings || {};
          const timeoutMinutes = settings.inactivityTimeout !== undefined 
            ? settings.inactivityTimeout 
            : 30;
          
          // If timeout is 0, skip this conversation (never auto-end)
          if (timeoutMinutes === 0) {
            continue;
          }
          
          // Calculate inactivity duration
          const inactivityMs = now.getTime() - conv.updatedAt.getTime();
          const inactivityMinutes = inactivityMs / (1000 * 60);

          // Check if conversation is stale
          if (inactivityMinutes >= timeoutMinutes) {
            staleConversations.push({
              conversationId: conv.id,
              chatbotId: conv.chatbotId,
              inactivityMinutes: Math.floor(inactivityMinutes),
              timeoutMinutes: timeoutMinutes,
              lastActivity: conv.updatedAt,
            });
          }
        } catch (convError) {
          logger.warn('Error checking conversation for staleness', {
            conversationId: conv.id,
            error: convError.message,
          });
        }
      }

      if (staleConversations.length === 0) {
        logger.info(`No stale conversations found (checked ${activeConversations.length} conversations)`);
        return {
          totalChecked: activeConversations.length,
          staleFound: 0,
          endedCount: 0,
          failedCount: 0,
          conversationIds: [],
          duration: Date.now() - startTime,
        };
      }

      logger.info(`Found ${staleConversations.length} stale conversations to end`);

      // End each stale conversation
      const endedConversationIds = [];
      let successCount = 0;
      let failCount = 0;

      for (const staleConv of staleConversations) {
        try {
          logger.info('Auto-ending stale conversation', {
            conversationId: staleConv.conversationId,
            chatbotId: staleConv.chatbotId,
            inactivityMinutes: staleConv.inactivityMinutes,
            timeoutMinutes: staleConv.timeoutMinutes,
            lastActivity: staleConv.lastActivity,
          });

          // End the conversation with reason 'timeout'
          await this.endConversation(staleConv.conversationId, 'timeout');
          
          endedConversationIds.push(staleConv.conversationId);
          successCount++;

        } catch (error) {
          logger.error('Failed to auto-end conversation', {
            conversationId: staleConv.conversationId,
            error: error.message,
          });
          failCount++;
        }
      }

      const duration = Date.now() - startTime;

      logger.info('✅ Auto-end stale conversations completed', {
        totalChecked: activeConversations.length,
        staleFound: staleConversations.length,
        successCount,
        failCount,
        duration: `${duration}ms`,
      });

      return {
        totalChecked: activeConversations.length,
        staleFound: staleConversations.length,
        endedCount: successCount,
        failedCount: failCount,
        conversationIds: endedConversationIds,
        duration,
      };

    } catch (error) {
      logger.error('Error in autoEndStaleConversations:', error);
      throw error;
    }
  }

  /**
   * Get linked documents for a chatbot
   */
  async getLinkedDocuments(chatbotId) {
    try {
      const linkedDocuments = await this.prisma.chatbotDocument.findMany({
        where: {
          chatbotId,
          isActive: true,
          document: {
            status: 'COMPLETED',
          },
        },
        include: {
          document: {
            select: {
              id: true,
              title: true,
              originalName: true,
              vectorCount: true,
            },
          },
        },
      });

      return linkedDocuments;
    } catch (error) {
      logger.error('Error getting linked documents:', error);
      return [];
    }
  }

  /**
   * Get attached tools for a chatbot
   */
  async getChatbotTools(chatbotId) {
    try {
      const chatbotTools = await this.prisma.chatbotTool.findMany({
        where: {
          chatbotId,
          isEnabled: true,
        },
        include: {
          tool: true,
        },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'asc' },
        ],
      });

      // Filter only active EXTERNAL tools
      const activeExternalTools = chatbotTools.filter(
        (ct) => ct.tool.isActive && ct.tool.category === 'EXTERNAL'
      );

      return activeExternalTools;
    } catch (error) {
      logger.error('Error getting chatbot tools:', error);
      return [];
    }
  }

  /**
   * Create RAG chain for chatbot with knowledge base
   * @param {Object} chatbot - Chatbot object
   * @param {string} systemPrompt - System prompt
   * @param {Object} chatModel - LangChain chat model
   * @param {Array} chatbotTools - Array of chatbot tools
   * @param {string|null} messageId - Optional message ID for RAG tracking
   */
  async createRAGChain(chatbot, systemPrompt, chatModel, chatbotTools = [], messageId = null) {
    const { ChatPromptTemplate, MessagesPlaceholder } = require('@langchain/core/prompts');
    const { RunnableSequence, RunnablePassthrough } = require('@langchain/core/runnables');
    const { StringOutputParser } = require('@langchain/core/output_parsers');

    // Create RAG prompt template with conversation history support
    const ragPromptTemplate = ChatPromptTemplate.fromMessages([
      ['system', `${systemPrompt}

Context from knowledge base:
{context}

CRITICAL INSTRUCTIONS:
- You MUST ONLY use information from the above context and the system prompt
- Consider the conversation history to provide contextual responses
- If the context doesn't contain relevant information, respond with: "I don't have information about that in my knowledge base. Please ask about topics covered in the provided documents."
- NEVER use general knowledge or information not explicitly provided in the context
- Stay in character as ${chatbot.agentName || 'Assistant'}
- Be helpful but strictly constrained to the provided information
- If asked about something outside the knowledge base, politely redirect to available topics`],
      new MessagesPlaceholder('chat_history'),
      ['human', '{question}'],
    ]);

    // Create the RAG chain
    // Note: messageId will be passed through input at runtime, not captured here
    const ragChain = RunnableSequence.from([
      {
        context: async (input) => {
          try {
            // Get messageId from input if provided, otherwise use null
            const currentMessageId = input.messageId || messageId || null;
            // Get relevant documents from knowledge base (pass messageId for tracking)
            const context = await this.retrieveRelevantContext(chatbot.id, input.question, 4, currentMessageId);
            return context;
          } catch (error) {
            logger.warn('Error retrieving context:', error);
            return 'No relevant context found.';
          }
        },
        question: new RunnablePassthrough(),
        chat_history: (input) => input.chat_history || [],
        messageId: (input) => input.messageId || null, // Pass messageId through
      },
      ragPromptTemplate,
      chatModel,
      new StringOutputParser(),
    ]);

    return ragChain;
  }

  /**
   * Create simple chat chain without RAG
   */
  async createSimpleChatChain(systemPrompt, chatModel, chatbotTools = []) {
    const { ChatPromptTemplate, MessagesPlaceholder } = require('@langchain/core/prompts');
    const { StringOutputParser } = require('@langchain/core/output_parsers');

    const constrainedPrompt = `${systemPrompt}

CRITICAL INSTRUCTIONS:
- You MUST ONLY respond based on the information and instructions provided in the system prompt above
- Consider the conversation history to provide contextual responses
- If asked about topics not covered in your instructions, respond with: "I can only help with topics related to my specific role and instructions. Please ask about something within my designated scope."
- NEVER use general knowledge or information not explicitly provided in your instructions
- Stay strictly within your defined role and capabilities
- Be helpful but only within the constraints of your given instructions`;

    const promptTemplate = ChatPromptTemplate.fromMessages([
      ['system', constrainedPrompt],
      new MessagesPlaceholder('chat_history'),
      ['human', '{question}'],
    ]);

    const chain = promptTemplate.pipe(chatModel).pipe(new StringOutputParser());
    return chain;
  }

  /**
   * Retrieve relevant context from linked documents
   * @param {string} chatbotId - The chatbot ID
   * @param {string} query - The user query
   * @param {number} limit - Maximum number of chunks to retrieve
   * @param {string|null} messageId - Optional message ID for tracking
   * @returns {Promise<string>} Formatted context string
   */
  async retrieveRelevantContext(chatbotId, query, limit = 4, messageId = null) {
    const startTime = Date.now();
    let ragRetrieval = null;

    try {
      // Create RAG retrieval record for tracking
      if (messageId) {
        ragRetrieval = await this.prisma.rAGRetrieval.create({
          data: {
            messageId,
            chatbotId,
            query,
            status: 'PENDING',
            retrievedChunks: [],
            totalDocumentsSearched: 0,
            totalChunksRetrieved: 0,
            contextLength: 0,
          },
        });
      }

      // Get linked documents
      const linkedDocuments = await this.getLinkedDocuments(chatbotId);
      
      if (linkedDocuments.length === 0) {
        const noContextMessage = 'No knowledge base available.';
        
        // Update retrieval record
        if (ragRetrieval) {
          await this.prisma.rAGRetrieval.update({
            where: { id: ragRetrieval.id },
            data: {
              status: 'SUCCESS',
              duration: Date.now() - startTime,
              contextLength: noContextMessage.length,
            },
          });
        }
        
        return noContextMessage;
      }

      // Get embeddings for the query
      const embeddings = await langchainManager.getEmbeddings();
      const queryVector = await embeddings.embedQuery(query);

      // Search across all linked documents
      const searchResults = [];
      const searchThreshold = 0.7;
      const retrievedChunks = [];

      for (const link of linkedDocuments) {
        try {
          // Get vector store for this document
          const vectorStore = await langchainManager.getVectorStore(`doc_${link.documentId}`);
          
          // Perform similarity search
          const results = await vectorStore.similaritySearchVectorWithScore(
            queryVector,
            limit,
            {
              documentId: link.documentId,
            }
          );

          // Process results
          for (const [doc, score] of results) {
            if (score >= searchThreshold) {
              const chunkData = {
                documentId: link.documentId,
                documentTitle: link.document.title,
                content: doc.pageContent,
                similarityScore: score,
                priority: link.priority,
                chunkIndex: doc.metadata?.chunkIndex || null,
                metadata: doc.metadata || {},
              };
              
              searchResults.push({
                content: doc.pageContent,
                score: score,
                documentTitle: link.document.title,
                priority: link.priority,
              });
              
              retrievedChunks.push(chunkData);
            }
          }
        } catch (docError) {
          logger.warn(`Error searching document ${link.documentId}:`, docError.message);
        }
      }

      // Sort by priority and similarity score
      searchResults.sort((a, b) => {
        // First sort by priority (higher priority first)
        if (a.priority !== b.priority) {
          return b.priority - a.priority;
        }
        // Then by similarity score (higher score first)
        return b.score - a.score;
      });

      // Limit results and format context
      const limitedResults = searchResults.slice(0, limit);
      const limitedChunks = retrievedChunks.slice(0, limit);
      
      if (limitedResults.length === 0) {
        const noResultsMessage = 'No relevant information found in knowledge base.';
        
        // Update retrieval record
        if (ragRetrieval) {
          await this.prisma.rAGRetrieval.update({
            where: { id: ragRetrieval.id },
            data: {
              status: 'SUCCESS',
              duration: Date.now() - startTime,
              totalDocumentsSearched: linkedDocuments.length,
              totalChunksRetrieved: 0,
              contextLength: noResultsMessage.length,
            },
          });
        }
        
        return noResultsMessage;
      }

      // Format context for the prompt
      const context = limitedResults
        .map((result, index) => 
          `[${index + 1}] From "${result.documentTitle}":\n${result.content}`
        )
        .join('\n\n');

      // Calculate average similarity score
      const averageSimilarity = limitedChunks.reduce((sum, chunk) => sum + chunk.similarityScore, 0) / limitedChunks.length;

      // Update retrieval record with results
      if (ragRetrieval) {
        await this.prisma.rAGRetrieval.update({
          where: { id: ragRetrieval.id },
          data: {
            status: 'SUCCESS',
            duration: Date.now() - startTime,
            retrievedChunks: limitedChunks,
            totalDocumentsSearched: linkedDocuments.length,
            totalChunksRetrieved: limitedChunks.length,
            averageSimilarity: averageSimilarity,
            contextLength: context.length,
          },
        });
      }

      logger.info('📚 RAG retrieval completed', {
        messageId,
        chatbotId,
        totalDocumentsSearched: linkedDocuments.length,
        totalChunksRetrieved: limitedChunks.length,
        averageSimilarity,
        duration: Date.now() - startTime,
      });

      return context;

    } catch (error) {
      logger.error('Error retrieving relevant context:', error);
      
      // Update retrieval record with error
      if (ragRetrieval) {
        await this.prisma.rAGRetrieval.update({
          where: { id: ragRetrieval.id },
          data: {
            status: 'FAILED',
            duration: Date.now() - startTime,
            error: error.message || 'Error accessing knowledge base.',
          },
        });
      }
      
      return 'Error accessing knowledge base.';
    }
  }
}

module.exports = new ChatService();
