/**
 * Chat Service
 * Handles chat conversations using LangChain and RAG
 */

const { v4: uuidv4 } = require('uuid');

const prismaManager = require('../../../config/prisma');
const langchainManager = require('../../../config/langchain');
const LangChainToolAdapter = require('../../../services/langchainToolAdapter');
const logger = require('../../../utils/logger');

class ChatService {
  constructor() {
    this.activeChains = new Map(); // Cache for chat chains
    this.prisma = prismaManager.getClient();
  }

  /**
   * Initialize a chat session
   */
  async initializeChat(chatbotId, sessionId = null) {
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

      // Generate conversation ID and session ID
      const conversationId = uuidv4();
      const actualSessionId = sessionId || uuidv4();

      // Create or get conversation
      let conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        conversation = await this.prisma.conversation.create({
          data: {
            id: conversationId,
            chatbotId,
            sessionId: actualSessionId,
            status: 'ACTIVE',
            visitorInfo: {
              userAgent: null,
              ipAddress: null,
              referrer: null,
            },
          },
        });
      }

      // Get or create chat chain
      const chatChain = await this.getChatChain(chatbot);

      return {
        conversationId,
        chatbot: {
          id: chatbot.id,
          title: chatbot.title,
          agentName: chatbot.agentName,
          welcomeMessage: chatbot.welcomeMessage,
          placeholderText: chatbot.placeholderText,
          appearance: chatbot.appearance,
          settings: chatbot.settings,
        },
        chain: chatChain,
      };

    } catch (error) {
      logger.error('Error initializing chat:', error);
      throw error;
    }
  }

  /**
   * Process a chat message
   */
  async processMessage(conversationId, message, metadata = {}) {
    try {
      // Get conversation
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
          chatbot: true,
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 10, // Last 10 messages for context
          },
        },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      if (!conversation.chatbot.isActive) {
        throw new Error('Chatbot is not active');
      }

      // Save user message
      const userMessage = await this.prisma.message.create({
        data: {
          id: uuidv4(),
          conversationId,
          sender: 'USER',
          content: message,
          metadata: metadata || {},
        },
      });

      // Get chat chain
      const chatChain = await this.getChatChain(conversation.chatbot);

      // Generate response
      const response = await this.generateResponse(
        chatChain,
        message,
        conversation.messages,
        conversation.chatbot,
        userMessage.id
      );

      // Save assistant message
      const assistantMessage = await this.prisma.message.create({
        data: {
          id: uuidv4(),
          conversationId,
          sender: 'BOT',
          content: response,
          metadata: {
            model: conversation.chatbot.aiConfig?.model || 'gpt-4o-mini',
            timestamp: new Date().toISOString(),
          },
        },
      });

      // Update conversation stats
      await this.updateConversationStats(conversationId);

      return {
        messageId: assistantMessage.id,
        response,
        conversationId,
        timestamp: assistantMessage.createdAt,
      };

    } catch (error) {
      logger.error('Error processing message:', error);
      throw error;
    }
  }

  /**
   * Get or create chat chain for a chatbot
   */
  async getChatChain(chatbot) {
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
      const systemPrompt = this.buildSystemPrompt(chatbot);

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
        // Create RAG-enabled chat chain with tools
        chatChain = await this.createRAGChain(chatbot, systemPrompt, chatModel, chatbotTools);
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
  buildSystemPrompt(chatbot) {
    let systemPrompt = `You are ${chatbot.agentName}, a helpful AI assistant.`;

    // Add custom system prompt if available
    if (chatbot.aiConfig?.systemPrompt) {
      systemPrompt = chatbot.aiConfig.systemPrompt;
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
   * Generate response using LangChain with proper function calling
   */
  async generateResponse(chatChain, message, conversationHistory, chatbot, messageId = null) {
    try {
      // Get chatbot tools for LangChain function calling
      const chatbotTools = await this.getChatbotTools(chatbot.id);

      // Format conversation history for LangChain
      const chatHistory = [];
      
      if (conversationHistory && conversationHistory.length > 0) {
        // Get last 8 messages (4 exchanges) for context, excluding the current user message
        const recentMessages = conversationHistory
          .slice(0, 8)
          .reverse(); // Reverse to get chronological order

        for (const msg of recentMessages) {
          if (msg.sender === 'USER') {
            chatHistory.push(['human', msg.content]);
          } else if (msg.sender === 'BOT') {
            chatHistory.push(['assistant', msg.content]);
          }
        }
      }

      // Add current message
      chatHistory.push(['human', message]);

      // If chatbot has tools, use LangChain function calling
      if (chatbotTools.length > 0) {
        return await this.generateResponseWithLangChainTools(chatChain, message, chatHistory, chatbotTools, chatbot, messageId);
      } else {
        // No tools - use regular chat chain
        const response = await chatChain.invoke({
          question: message,
          chat_history: chatHistory,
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
      const systemPrompt = this.buildSystemPrompt(chatbot);
      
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
        stats: {
          messageCount: conversation.messages.length,
          createdAt: conversation.createdAt,
          lastMessageAt: conversation.updatedAt,
          totalToolCalls: conversation.messages.reduce((sum, msg) => sum + msg.toolCalls.length, 0),
          totalRAGRetrievals: conversation.messages.reduce((sum, msg) => sum + msg.ragRetrievals.length, 0),
        },
      };

    } catch (error) {
      logger.error('Error getting conversation history:', error);
      throw error;
    }
  }

  /**
   * End conversation
   */
  async endConversation(conversationId) {
    try {
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: {
          status: 'ENDED',
          endedAt: new Date(),
        },
      });

      return {
        success: true,
        message: 'Conversation ended successfully',
      };

    } catch (error) {
      logger.error('Error ending conversation:', error);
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
   */
  async createRAGChain(chatbot, systemPrompt, chatModel, chatbotTools = []) {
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
    const ragChain = RunnableSequence.from([
      {
        context: async (input) => {
          try {
            // Get relevant documents from knowledge base
            const context = await this.retrieveRelevantContext(chatbot.id, input.question);
            return context;
          } catch (error) {
            logger.warn('Error retrieving context:', error);
            return 'No relevant context found.';
          }
        },
        question: new RunnablePassthrough(),
        chat_history: (input) => input.chat_history || [],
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
