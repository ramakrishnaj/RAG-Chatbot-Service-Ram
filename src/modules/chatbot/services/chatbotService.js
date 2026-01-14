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
      } = updateData;

      // Prepare update data
      const data = {};

      // Update basic fields
      if (title !== undefined) data.title = title;
      if (agentName !== undefined) data.agentName = agentName;
      if (welcomeMessage !== undefined) data.welcomeMessage = welcomeMessage;
      if (placeholderText !== undefined) data.placeholderText = placeholderText;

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

      // Get conversations with message count, latest message, and first USER message for visitor info
      const [conversations, totalCount] = await Promise.all([
        this.prisma.conversation.findMany({
          where,
          include: {
            messages: {
              select: {
                id: true,
                sender: true,
                content: true,
                createdAt: true,
                metadata: true, // Include metadata to extract visitor info
              },
              orderBy: { createdAt: 'desc' },
              take: 1, // Get only the latest message for preview
            },
            _count: {
              select: { messages: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.conversation.count({ where }),
      ]);

      // For each conversation, get the first USER message to extract visitor info
      const conversationIds = conversations.map(c => c.id);
      
      // Get first USER message for each conversation
      // Using Promise.all to fetch first USER message for each conversation efficiently
      const firstUserMessagesPromises = conversationIds.map(async (convId) => {
        const firstUserMsg = await this.prisma.message.findFirst({
          where: {
            conversationId: convId,
            sender: 'USER',
          },
          select: {
            conversationId: true,
            metadata: true,
          },
          orderBy: {
            createdAt: 'asc',
          },
        });
        return firstUserMsg;
      });
      
      const firstUserMessages = await Promise.all(firstUserMessagesPromises);

      // Create a map of conversationId -> first USER message metadata
      const visitorInfoMap = {};
      firstUserMessages.forEach(msg => {
        if (msg) {
          visitorInfoMap[msg.conversationId] = msg.metadata || {};
        }
      });

      // Filter by search term if provided
      let filteredConversations = conversations;
      if (search) {
        filteredConversations = conversations.filter(conv => {
          const latestMessage = conv.messages[0];
          return (
            conv.sessionId.toLowerCase().includes(search.toLowerCase()) ||
            (latestMessage && latestMessage.content.toLowerCase().includes(search.toLowerCase()))
          );
        });
      }

      // Format response
      const formattedConversations = filteredConversations.map(conv => {
        // Extract visitor info from first USER message metadata if available
        const firstUserMessageMetadata = visitorInfoMap[conv.id] || {};
        const visitorInfo = { ...(conv.visitorInfo || {}) };
        
        // Override with values from message metadata if available
        if (firstUserMessageMetadata.ipAddress) {
          visitorInfo.ipAddress = firstUserMessageMetadata.ipAddress;
        }
        if (firstUserMessageMetadata.userAgent) {
          visitorInfo.userAgent = firstUserMessageMetadata.userAgent;
        }
        if (firstUserMessageMetadata.referrer) {
          visitorInfo.referrer = firstUserMessageMetadata.referrer;
        }
        if (firstUserMessageMetadata.url) {
          visitorInfo.url = firstUserMessageMetadata.url;
        }

        return {
          id: conv.id,
          sessionId: conv.sessionId,
          status: conv.status,
          startedAt: conv.createdAt,
          lastActivity: conv.updatedAt,
          endedAt: conv.endedAt,
          duration: conv.duration,
          messageCount: conv._count.messages,
          latestMessage: conv.messages[0] ? {
            sender: conv.messages[0].sender,
            content: conv.messages[0].content.substring(0, 100) + (conv.messages[0].content.length > 100 ? '...' : ''),
            timestamp: conv.messages[0].createdAt,
          } : null,
          visitorInfo: visitorInfo,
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
}

module.exports = new ChatbotService();
