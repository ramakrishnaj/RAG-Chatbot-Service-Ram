/**
 * Chatbot Service
 * Business logic for chatbot management operations
 */

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');
const { generateUUID } = require('../../../utils/helpers');
const config = require('../../../config/app');

class ChatbotService {
  constructor() {
    this.prisma = null;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    this.prisma = prismaManager.getClient();
  }

  /**
   * Create a new chatbot
   */
  async createChatbot(userId, chatbotData) {
    try {
      if (!this.prisma) await this.initialize();

      // Extract the specific fields as per requirements
      const {
        title,                    // Chatbot Widget Title
        agentName,               // Chatbot Agent Name
        welcomeMessage,          // Chatbot Initial Welcome Message
        placeholderText,         // Visitor's Field Placeholder
        primaryColor,            // Primary Color
        primaryColorHover,       // Primary Color Hover
        inactivityTimeout,       // Inactivity Timeout (minutes)
        timezone,                // Time Zone
        systemPrompt,            // The prompt
        phoneAgentUrl,           // Phone Agent URL
      } = chatbotData;

      // Prepare appearance settings
      const appearance = {
        primaryColor: primaryColor || '#007bff',
        primaryColorHover: primaryColorHover || '#0056b3',
        fontFamily: 'Arial, sans-serif',
        borderRadius: 8,
      };

      // Prepare general settings
      const settings = {
        timezone: timezone || 'UTC',
        inactivityTimeout: inactivityTimeout || 30,
        enableTypingIndicator: true,
        enableSoundNotifications: false,
        maxMessagesPerSession: 50,
      };

      // Prepare AI configuration with the system prompt
      const aiConfig = {
        model: 'gpt-4o-mini',
        temperature: 0.7,
        maxTokens: 150,
        systemPrompt: systemPrompt || 'You are a helpful AI assistant. Be friendly, concise, and helpful.',
      };

      // Widget configuration
      const widgetConfig = {
        position: 'bottom-right',
        size: 'medium',
        showOnPages: [],
        hideOnPages: [],
      };

      // Create the chatbot
      const chatbot = await this.prisma.chatbot.create({
        data: {
          userId,
          title,
          agentName,
          welcomeMessage,
          placeholderText: placeholderText || 'Type your message...',
          appearance,
          settings,
          aiConfig,
          widgetConfig,
          phoneAgentUrl: phoneAgentUrl || null,
          prompts: [], // Start with empty prompts array
          analytics: {
            trackingCode: '',
            enableAnalytics: false,
          },
          isActive: true,
          isPublished: false,
          stats: {
            totalConversations: 0,
            totalMessages: 0,
            averageSessionDuration: 0,
            lastActiveAt: null,
          },
        },
      });

      // Generate embed code
      const embedCode = this.generateEmbedCode(chatbot.id);
      
      // Update chatbot with embed code
      const updatedChatbot = await this.prisma.chatbot.update({
        where: { id: chatbot.id },
        data: { embedCode },
      });

      logger.info('Chatbot created successfully', {
        chatbotId: chatbot.id,
        userId,
        title,
      });

      return updatedChatbot;
    } catch (error) {
      logger.error('Error creating chatbot:', error);
      throw error;
    }
  }

  /**
   * Get chatbot by ID (with user authentication)
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Chatbot object or null
   */
  async getChatbotById(chatbotId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const where = { id: chatbotId };
      
      // Admin can access any chatbot, regular users can only access their own
      if (!isAdmin) {
        where.userId = userId;
      }

      const chatbot = await this.prisma.chatbot.findFirst({
        where,
      });

      if (!chatbot) {
        return null;
      }

      return chatbot;
    } catch (error) {
      logger.error('Error getting chatbot:', error);
      throw error;
    }
  }

  /**
   * Get chatbot by ID (public access for widgets - no user authentication required)
   */
  async getPublicChatbotById(chatbotId) {
    try {
      if (!this.prisma) await this.initialize();

      const chatbot = await this.prisma.chatbot.findUnique({
        where: { id: chatbotId },
      });

      if (!chatbot) {
        return null;
      }

      return chatbot;
    } catch (error) {
      logger.error('Error getting public chatbot:', error);
      throw error;
    }
  }

  /**
   * List chatbots for a user
   * @param {string} userId - User ID
   * @param {object} options - Query options
   * @param {boolean} isAdmin - If true, return all chatbots (bypass ownership check)
   * @returns {Promise<object>} - Chatbots list with pagination
   */
  async listChatbots(userId, options = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const {
        page = 1,
        limit = 10,
        search,
        status,
      } = options;

      // Build where clause
      // Admin can see all chatbots, regular users can only see their own
      const where = {};
      if (!isAdmin) {
        where.userId = userId;
      }

      // Add search filter
      if (search) {
        where.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { agentName: { contains: search, mode: 'insensitive' } },
        ];
      }

      // Add status filter
      if (status) {
        switch (status) {
          case 'active':
            where.isActive = true;
            break;
          case 'inactive':
            where.isActive = false;
            break;
          case 'published':
            where.isPublished = true;
            break;
          case 'draft':
            where.isPublished = false;
            break;
        }
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get chatbots and total count
      const [chatbots, total] = await Promise.all([
        this.prisma.chatbot.findMany({
          where,
          skip,
          take: limit,
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            userId: true,
            title: true,
            agentName: true,
            welcomeMessage: true,
            phoneAgentUrl: true,
            isActive: true,
            isPublished: true,
            createdAt: true,
            updatedAt: true,
            stats: true,
          },
        }),
        this.prisma.chatbot.count({ where }),
      ]);

      return {
        chatbots,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error('Error listing chatbots:', error);
      throw error;
    }
  }

  /**
   * Update chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {object} updateData - Update data
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Updated chatbot or null
   */
  async updateChatbot(chatbotId, userId, updateData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Check if chatbot exists (admin can update any chatbot, regular users only their own)
      const existingChatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!existingChatbot) {
        return null;
      }

      // Extract updatable fields
      const {
        title,
        agentName,
        welcomeMessage,
        placeholderText,
        primaryColor,
        primaryColorHover,
        inactivityTimeout,
        timezone,
        systemPrompt,
        phoneAgentUrl,
      } = updateData;

      // Prepare update data
      const data = {};

      // Update basic fields
      if (title !== undefined) data.title = title;
      if (agentName !== undefined) data.agentName = agentName;
      if (welcomeMessage !== undefined) data.welcomeMessage = welcomeMessage;
      if (placeholderText !== undefined) data.placeholderText = placeholderText;
      if (phoneAgentUrl !== undefined) data.phoneAgentUrl = phoneAgentUrl || null;

      // Update appearance if color fields are provided
      if (primaryColor !== undefined || primaryColorHover !== undefined) {
        data.appearance = {
          ...existingChatbot.appearance,
          ...(primaryColor && { primaryColor }),
          ...(primaryColorHover && { primaryColorHover }),
        };
      }

      // Update settings if provided
      if (inactivityTimeout !== undefined || timezone !== undefined) {
        data.settings = {
          ...existingChatbot.settings,
          ...(inactivityTimeout !== undefined && { inactivityTimeout }),
          ...(timezone !== undefined && { timezone }),
        };
      }

      // Update AI config if system prompt is provided
      if (systemPrompt !== undefined) {
        data.aiConfig = {
          ...existingChatbot.aiConfig,
          systemPrompt,
        };
      }

      // Update the chatbot
      const updatedChatbot = await this.prisma.chatbot.update({
        where: { id: chatbotId },
        data,
      });

      logger.info('Chatbot updated successfully', {
        chatbotId,
        userId,
        updatedFields: Object.keys(data),
      });

      return updatedChatbot;
    } catch (error) {
      logger.error('Error updating chatbot:', error);
      throw error;
    }
  }

  /**
   * Partially update chatbot (PATCH)
   */
  /**
   * Partially update chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {object} partialData - Partial update data
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Updated chatbot or null
   */
  async patchChatbot(chatbotId, userId, partialData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Check if chatbot exists (admin can update any chatbot, regular users only their own)
      const existingChatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!existingChatbot) {
        return null;
      }

      // Extract updatable fields (including special fields that need nesting)
      const {
        title,
        agentName,
        welcomeMessage,
        placeholderText,
        primaryColor,
        primaryColorHover,
        inactivityTimeout,
        timezone,
        systemPrompt,
        phoneAgentUrl,
        // Allow direct updates to nested objects if provided
        appearance,
        settings,
        aiConfig,
        ...otherFields
      } = partialData;

      // Prepare update data
      const data = {};

      // Update basic fields
      if (title !== undefined) data.title = title;
      if (agentName !== undefined) data.agentName = agentName;
      if (welcomeMessage !== undefined) data.welcomeMessage = welcomeMessage;
      if (placeholderText !== undefined) data.placeholderText = placeholderText;
      if (phoneAgentUrl !== undefined) data.phoneAgentUrl = phoneAgentUrl || null;

      // Update appearance if color fields are provided
      if (primaryColor !== undefined || primaryColorHover !== undefined) {
        data.appearance = {
          ...(existingChatbot.appearance || {}),
          ...(primaryColor !== undefined && { primaryColor }),
          ...(primaryColorHover !== undefined && { primaryColorHover }),
        };
      } else if (appearance !== undefined) {
        // If appearance object is provided directly, merge it
        data.appearance = {
          ...(existingChatbot.appearance || {}),
          ...appearance,
        };
      }

      // Update settings if provided
      if (inactivityTimeout !== undefined || timezone !== undefined) {
        data.settings = {
          ...(existingChatbot.settings || {}),
          ...(inactivityTimeout !== undefined && { inactivityTimeout }),
          ...(timezone !== undefined && { timezone }),
        };
      } else if (settings !== undefined) {
        // If settings object is provided directly, merge it
        data.settings = {
          ...(existingChatbot.settings || {}),
          ...settings,
        };
      }

      // Update AI config if system prompt is provided
      if (systemPrompt !== undefined) {
        data.aiConfig = {
          ...(existingChatbot.aiConfig || {}),
          systemPrompt,
        };
      } else if (aiConfig !== undefined) {
        // If aiConfig object is provided directly, merge it
        data.aiConfig = {
          ...(existingChatbot.aiConfig || {}),
          ...aiConfig,
        };
      }

      // Handle other fields (isActive, isPublished, etc.)
      for (const [key, value] of Object.entries(otherFields)) {
        if (value !== undefined && value !== null) {
          // Skip nested objects that we've already handled
          if (key !== 'appearance' && key !== 'settings' && key !== 'aiConfig') {
            data[key] = value;
          }
        }
      }

      if (Object.keys(data).length === 0) {
        // No valid data to update, return existing chatbot
        return existingChatbot;
      }

      // Update only the provided fields
      const updatedChatbot = await this.prisma.chatbot.update({
        where: { id: chatbotId },
        data,
      });

      logger.info('Chatbot partially updated successfully', {
        chatbotId,
        userId,
        updatedFields: Object.keys(data),
      });

      return updatedChatbot;
    } catch (error) {
      logger.error('Error partially updating chatbot:', error);
      throw error;
    }
  }

  /**
   * Delete chatbot
   */
  /**
   * Delete chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<boolean>} - True if deleted, false if not found
   */
  async deleteChatbot(chatbotId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Check if chatbot exists (admin can delete any chatbot, regular users only their own)
      const existingChatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!existingChatbot) {
        return false;
      }

      // Delete the chatbot (this will cascade to conversations and messages)
      await this.prisma.chatbot.delete({
        where: { id: chatbotId },
      });

      logger.info('Chatbot deleted successfully', {
        chatbotId,
        userId,
        title: existingChatbot.title,
      });

      return true;
    } catch (error) {
      logger.error('Error deleting chatbot:', error);
      throw error;
    }
  }

  /**
   * Publish or unpublish chatbot
   */
  /**
   * Toggle publish status
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isPublished - Publish status
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Updated chatbot or null
   */
  async togglePublishStatus(chatbotId, userId, isPublished, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Check if chatbot exists (admin can publish/unpublish any chatbot, regular users only their own)
      const existingChatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!existingChatbot) {
        return null;
      }

      // Update publish status
      const updatedChatbot = await this.prisma.chatbot.update({
        where: { id: chatbotId },
        data: { isPublished },
      });

      logger.info('Chatbot publish status updated', {
        chatbotId,
        userId,
        isPublished,
      });

      return {
        id: updatedChatbot.id,
        isPublished: updatedChatbot.isPublished,
        embedCode: updatedChatbot.embedCode,
      };
    } catch (error) {
      logger.error('Error updating publish status:', error);
      throw error;
    }
  }

  /**
   * Generate embed code for chatbot
   */
  generateEmbedCode(chatbotId) {
    const widgetUrl = config.widget.cdnUrl || 'http://localhost:3000';
    const apiBaseUrl = config.server.baseUrl || config.widget.cdnUrl || 'http://localhost:3000';
    
    return `<script>
  (function() {
    var chatbotScript = document.createElement('script');
    chatbotScript.src = '${widgetUrl}/widget/chatbot-widget.js';
    chatbotScript.setAttribute('data-chatbot-id', '${chatbotId}');
    chatbotScript.setAttribute('data-api-url', '${apiBaseUrl}');
    chatbotScript.async = true;
    document.head.appendChild(chatbotScript);
  })();
</script>`;
  }

  /**
   * Get embed code for chatbot
   */
  /**
   * Get embed code for chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Embed code data or null
   */
  async getEmbedCode(chatbotId, userId, isAdmin = false) {
    try {
      const chatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!chatbot) {
        return null;
      }

      // Regenerate embed code with current API URL to ensure data-api-url is included
      const currentEmbedCode = this.generateEmbedCode(chatbotId);
      const apiBaseUrl = config.server.baseUrl || config.widget.cdnUrl || 'http://localhost:3000';

      return {
        embedCode: currentEmbedCode,
        widgetUrl: `${apiBaseUrl}/widget/chatbot-widget.js?id=${chatbotId}`,
        instructions: 'Copy and paste this code into your website\'s HTML, preferably before the closing </body> tag.',
      };
    } catch (error) {
      logger.error('Error getting embed code:', error);
      throw error;
    }
  }

  /**
   * Get all conversations for a chatbot
   */
  /**
   * Get chatbot conversations
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {object} options - Query options
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object|null>} - Conversations data or null
   */
  async getChatbotConversations(chatbotId, userId, options = {}, isAdmin = false) {
    try {
      const { page = 1, limit = 20, status, search } = options;

      // Verify chatbot exists (admin can see conversations for any chatbot, regular users only their own)
      const chatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!chatbot) {
        return null;
      }

      // Build where clause
      const where = { chatbotId };
      
      if (status) {
        where.status = status.toUpperCase();
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get conversations with full message details including toolCalls and ragRetrievals
      const [conversations, totalCount] = await Promise.all([
        this.prisma.conversation.findMany({
          where,
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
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
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.conversation.count({ where }),
      ]);

      // Filter by search term if provided
      let filteredConversations = conversations;
      if (search) {
        filteredConversations = conversations.filter(conv => {
          const searchLower = search.toLowerCase();
          return (
            conv.sessionId.toLowerCase().includes(searchLower) ||
            conv.messages.some(msg => msg.content.toLowerCase().includes(searchLower))
          );
        });
      }

      // Get analysis for all conversations in parallel
      const extractionService = require('../../extraction/services/extractionService');
      const analysisPromises = filteredConversations.map(async (conv) => {
        try {
          const analysis = await extractionService.getConversationAnalysis(conv.id);
          return { conversationId: conv.id, analysis };
        } catch (error) {
          logger.debug('No analysis found for conversation', { conversationId: conv.id, error: error.message });
          return { conversationId: conv.id, analysis: null };
        }
      });
      const analysesResults = await Promise.all(analysisPromises);
      const analysisMap = {};
      analysesResults.forEach(({ conversationId, analysis }) => {
        analysisMap[conversationId] = analysis;
      });

      // Format response to match single conversation endpoint structure
      const formattedConversations = filteredConversations.map(conv => {
        // Extract visitor info from first USER message metadata if available
        const firstUserMessage = conv.messages.find(msg => msg.sender === 'USER');
        const visitorInfo = { ...(conv.visitorInfo || {}) };
        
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

        const analysis = analysisMap[conv.id];

        return {
          conversationId: conv.id,
          chatbot: conv.chatbot,
          messages: conv.messages.map(msg => ({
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
          status: conv.status,
          startedAt: conv.startedAt || conv.createdAt,
          endedAt: conv.endedAt,
          duration: conv.duration,
          visitorInfo: visitorInfo,
          stats: {
            messageCount: conv.messages.length,
            createdAt: conv.createdAt,
            lastMessageAt: conv.updatedAt,
            totalToolCalls: conv.messages.reduce((sum, msg) => sum + msg.toolCalls.length, 0),
            totalRAGRetrievals: conv.messages.reduce((sum, msg) => sum + msg.ragRetrievals.length, 0),
          },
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
      });

      return {
        conversations: formattedConversations,
        pagination: {
          page,
          limit,
          total: totalCount,
          pages: Math.ceil(totalCount / limit),
        },
        stats: {
          totalConversations: totalCount,
          activeConversations: conversations.filter(c => c.status === 'ACTIVE').length,
          endedConversations: conversations.filter(c => c.status === 'ENDED').length,
        },
      };
    } catch (error) {
      logger.error('Error getting chatbot conversations:', error);
      throw error;
    }
  }

  /**
   * Delete a single conversation
   * @param {string} conversationId - Conversation ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @param {string} chatbotId - Optional chatbot ID to verify conversation belongs to this chatbot
   * @returns {Promise<boolean>} - True if deleted, false if not found
   */
  async deleteConversation(conversationId, userId, isAdmin = false, chatbotId = null) {
    try {
      if (!this.prisma) await this.initialize();

      // Get conversation with chatbot to verify ownership
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
          chatbot: {
            select: {
              id: true,
              userId: true,
            },
          },
        },
      });

      if (!conversation) {
        return false;
      }

      // Verify conversation belongs to the specified chatbot (if provided)
      if (chatbotId && conversation.chatbotId !== chatbotId) {
        throw new Error('Conversation does not belong to the specified chatbot');
      }

      // Check ownership (admin can delete any conversation, regular users only their own chatbot's conversations)
      if (!isAdmin && conversation.chatbot.userId !== userId) {
        throw new Error('Unauthorized: You do not have permission to delete this conversation');
      }

      // Delete conversation (cascade will delete messages, toolCalls, ragRetrievals, and analysis)
      await this.prisma.conversation.delete({
        where: { id: conversationId },
      });

      logger.info('Conversation deleted successfully', {
        conversationId,
        userId,
        chatbotId: conversation.chatbot.id,
      });

      return true;
    } catch (error) {
      logger.error('Error deleting conversation:', error);
      throw error;
    }
  }

  /**
   * Delete all conversations for a chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} - Object with deletedCount
   */
  async deleteAllChatbotConversations(chatbotId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Verify chatbot exists and user has permission (admin can delete any chatbot's conversations, regular users only their own)
      const chatbot = await this.getChatbotById(chatbotId, userId, isAdmin);
      if (!chatbot) {
        return null;
      }

      // Count conversations before deletion
      const countBefore = await this.prisma.conversation.count({
        where: { chatbotId },
      });

      // Delete all conversations for this chatbot (cascade will delete messages, toolCalls, ragRetrievals, and analysis)
      const deleteResult = await this.prisma.conversation.deleteMany({
        where: { chatbotId },
      });

      logger.info('All chatbot conversations deleted successfully', {
        chatbotId,
        userId,
        deletedCount: deleteResult.count,
      });

      return {
        deletedCount: deleteResult.count,
        chatbotId,
        chatbotTitle: chatbot.title,
      };
    } catch (error) {
      logger.error('Error deleting all chatbot conversations:', error);
      throw error;
    }
  }
}

module.exports = new ChatbotService();
