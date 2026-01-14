/**
 * Extraction Service
 * Core service for managing post-call data extraction configurations
 * Follows the same pattern as ToolService for consistency
 */

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');

class ExtractionService {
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
   * Create a new extraction config
   * @param {string} userId - User ID
   * @param {object} configData - Extraction config data
   * @returns {Promise<object>} Created extraction config
   */
  async createExtractionConfig(userId, configData) {
    try {
      if (!this.prisma) await this.initialize();

      const {
        name,
        displayName,
        description,
        postCallAnalysisData = [],
        isPublic = false,
      } = configData;

      // Validate post_call_analysis_data format
      this.validatePostCallAnalysisData(postCallAnalysisData);

      // Validate name uniqueness for user
      const existingConfig = await this.prisma.extractionConfig.findFirst({
        where: {
          userId,
          name,
        },
      });

      if (existingConfig) {
        throw new Error(`Extraction config with name '${name}' already exists`);
      }

      const extractionConfig = await this.prisma.extractionConfig.create({
        data: {
          userId,
          name,
          displayName,
          description,
          postCallAnalysisData,
          isPublic,
        },
      });

      logger.info('Extraction config created successfully', {
        configId: extractionConfig.id,
        userId,
        name,
      });

      // Format config to include isOwner and ownerId
      return {
        ...extractionConfig,
        ownerId: extractionConfig.userId,
        isOwner: true,
      };
    } catch (error) {
      logger.error('Error creating extraction config:', error);
      throw error;
    }
  }

  /**
   * Get user's extraction configs
   * @param {string} userId - User ID
   * @param {object} options - Query options
   * @param {boolean} isAdmin - If true, return all configs (bypass ownership check)
   * @returns {Promise<object>} Paginated extraction configs
   */
  async getUserExtractionConfigs(userId, options = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const {
        page = 1,
        limit = 20,
        search,
        includePublic = true,
      } = options;

      const skip = (page - 1) * limit;

      // Build where clause
      let where = {};

      // Admins can see all configs, regular users see their own + public configs
      if (!isAdmin) {
        const orConditions = [];

        // Add user's own configs (if userId provided)
        if (userId) {
          orConditions.push({ userId });
        }

        // Add public configs (if includePublic is true)
        if (includePublic) {
          orConditions.push({ isPublic: true, isActive: true });
        }

        if (orConditions.length > 0) {
          where.OR = orConditions;
        }
      }
      // If admin, where = {} (no filters) - returns all configs

      // Add search filter
      if (search) {
        const searchConditions = [
          { displayName: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
        ];

        // Combine search with existing OR conditions
        if (where.OR && where.OR.length > 0) {
          where.AND = [
            { OR: where.OR },
            { OR: searchConditions },
          ];
          delete where.OR;
        } else {
          where.OR = searchConditions;
        }
      }

      const [configs, total] = await Promise.all([
        this.prisma.extractionConfig.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            _count: {
              select: {
                chatbotExtractionConfigs: true,
                conversationAnalyses: true,
              },
            },
            chatbotExtractionConfigs: {
              where: { isEnabled: true },
              include: {
                chatbot: {
                  select: {
                    id: true,
                    title: true,
                    agentName: true,
                    isActive: true,
                  },
                },
              },
            },
          },
        }),
        this.prisma.extractionConfig.count({ where }),
      ]);

      // Format configs to include isOwner, ownerId, and linkedChatbots
      const formattedConfigs = configs.map(config => ({
        ...config,
        ownerId: config.userId,
        isOwner: config.userId === userId,
        linkedChatbots: config.chatbotExtractionConfigs.map(cec => ({
          chatbotId: cec.chatbot.id,
          chatbotTitle: cec.chatbot.title,
          chatbotAgentName: cec.chatbot.agentName,
          isActive: cec.chatbot.isActive,
          isEnabled: cec.isEnabled,
          priority: cec.priority,
          linkedAt: cec.createdAt,
        })),
      }));

      return {
        configs: formattedConfigs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error('Error getting extraction configs:', error);
      throw error;
    }
  }

  /**
   * Get extraction config by ID
   * @param {string} configId - Extraction config ID
   * @param {string} userId - User ID (for access control)
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} Extraction config
   */
  async getExtractionConfigById(configId, userId = null, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const config = await this.prisma.extractionConfig.findUnique({
        where: { id: configId },
        include: {
          _count: {
            select: {
              chatbotExtractionConfigs: true,
              conversationAnalyses: true,
            },
          },
          chatbotExtractionConfigs: {
            include: {
              chatbot: {
                select: {
                  id: true,
                  title: true,
                  agentName: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });

      if (!config) {
        throw new Error('Extraction config not found');
      }

      // Access control: admins can access any config, regular users can access their own or public configs
      if (!isAdmin && userId) {
        if (config.userId !== userId && !config.isPublic) {
          throw new Error('Access denied: Extraction config is private');
        }
      }

      // Format config
      return {
        ...config,
        ownerId: config.userId,
        isOwner: config.userId === userId,
        linkedChatbots: config.chatbotExtractionConfigs.map(cec => ({
          chatbotId: cec.chatbot.id,
          chatbotTitle: cec.chatbot.title,
          chatbotAgentName: cec.chatbot.agentName,
          isActive: cec.chatbot.isActive,
          isEnabled: cec.isEnabled,
          priority: cec.priority,
          linkedAt: cec.createdAt,
        })),
      };
    } catch (error) {
      logger.error('Error getting extraction config:', error);
      throw error;
    }
  }

  /**
   * Update extraction config
   * @param {string} configId - Extraction config ID
   * @param {string} userId - User ID
   * @param {object} updateData - Update data
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} Updated extraction config
   */
  async updateExtractionConfig(configId, userId, updateData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Verify ownership (unless admin)
      const existingConfig = await this.prisma.extractionConfig.findUnique({
        where: { id: configId },
      });

      if (!existingConfig) {
        throw new Error('Extraction config not found');
      }

      if (!isAdmin && existingConfig.userId !== userId) {
        throw new Error('Access denied: You can only update your own extraction configs');
      }

      // Validate post_call_analysis_data if provided
      if (updateData.postCallAnalysisData) {
        this.validatePostCallAnalysisData(updateData.postCallAnalysisData);
      }

      // Validate name uniqueness if name is being updated
      if (updateData.name && updateData.name !== existingConfig.name) {
        const nameExists = await this.prisma.extractionConfig.findFirst({
          where: {
            userId,
            name: updateData.name,
            id: { not: configId },
          },
        });

        if (nameExists) {
          throw new Error(`Extraction config with name '${updateData.name}' already exists`);
        }
      }

      const updatedConfig = await this.prisma.extractionConfig.update({
        where: { id: configId },
        data: updateData,
      });

      logger.info('Extraction config updated successfully', {
        configId,
        userId,
      });

      return {
        ...updatedConfig,
        ownerId: updatedConfig.userId,
        isOwner: updatedConfig.userId === userId,
      };
    } catch (error) {
      logger.error('Error updating extraction config:', error);
      throw error;
    }
  }

  /**
   * Delete extraction config
   * @param {string} configId - Extraction config ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} Deletion result
   */
  async deleteExtractionConfig(configId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Verify ownership (unless admin)
      const existingConfig = await this.prisma.extractionConfig.findUnique({
        where: { id: configId },
      });

      if (!existingConfig) {
        throw new Error('Extraction config not found');
      }

      if (!isAdmin && existingConfig.userId !== userId) {
        throw new Error('Access denied: You can only delete your own extraction configs');
      }

      await this.prisma.extractionConfig.delete({
        where: { id: configId },
      });

      logger.info('Extraction config deleted successfully', {
        configId,
        userId,
      });

      return {
        success: true,
        message: 'Extraction config deleted successfully',
      };
    } catch (error) {
      logger.error('Error deleting extraction config:', error);
      throw error;
    }
  }

  /**
   * Attach extraction config to chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} configId - Extraction config ID
   * @param {string} userId - User ID
   * @param {object} config - Attachment config (isEnabled, priority)
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} Chatbot extraction config link
   */
  async attachConfigToChatbot(chatbotId, configId, userId, config = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can attach to any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        throw new Error('Chatbot not found');
      }

      // Verify extraction config exists - admins can attach any config, regular users can attach their own or public configs
      const extractionConfig = await this.getExtractionConfigById(configId, userId, isAdmin);
      if (!extractionConfig) {
        throw new Error('Extraction config not found or access denied');
      }

      // Check if already attached
      const existing = await this.prisma.chatbotExtractionConfig.findUnique({
        where: {
          chatbotId_extractionConfigId: {
            chatbotId,
            extractionConfigId: configId,
          },
        },
      });

      if (existing) {
        throw new Error('Extraction config is already attached to this chatbot');
      }

      const chatbotExtractionConfig = await this.prisma.chatbotExtractionConfig.create({
        data: {
          chatbotId,
          extractionConfigId: configId,
          isEnabled: config.isEnabled !== undefined ? config.isEnabled : true,
          priority: config.priority || 5,
        },
        include: {
          extractionConfig: {
            select: {
              id: true,
              name: true,
              displayName: true,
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

      logger.info('Extraction config attached to chatbot', {
        chatbotId,
        configId,
        userId,
      });

      return chatbotExtractionConfig;
    } catch (error) {
      logger.error('Error attaching extraction config to chatbot:', error);
      throw error;
    }
  }

  /**
   * Detach extraction config from chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} configId - Extraction config ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<object>} Detachment result
   */
  async detachConfigFromChatbot(chatbotId, configId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can detach from any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        throw new Error('Chatbot not found');
      }

      // Find the link
      const link = await this.prisma.chatbotExtractionConfig.findUnique({
        where: {
          chatbotId_extractionConfigId: {
            chatbotId,
            extractionConfigId: configId,
          },
        },
      });

      if (!link) {
        throw new Error('Extraction config is not attached to this chatbot');
      }

      await this.prisma.chatbotExtractionConfig.delete({
        where: {
          chatbotId_extractionConfigId: {
            chatbotId,
            extractionConfigId: configId,
          },
        },
      });

      logger.info('Extraction config detached from chatbot', {
        chatbotId,
        configId,
        userId,
      });

      return {
        success: true,
        message: 'Extraction config detached successfully',
      };
    } catch (error) {
      logger.error('Error detaching extraction config from chatbot:', error);
      throw error;
    }
  }

  /**
   * Get extraction configs attached to a chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<array>} Attached extraction configs
   */
  async getChatbotExtractionConfigs(chatbotId, userId = null, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can view configs for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin && userId) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      if (userId || isAdmin) {
        const chatbot = await this.prisma.chatbot.findFirst({
          where: chatbotWhere,
        });

        if (!chatbot) {
          throw new Error('Chatbot not found');
        }
      }

      const chatbotExtractionConfigs = await this.prisma.chatbotExtractionConfig.findMany({
        where: { chatbotId },
        include: {
          extractionConfig: true,
        },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'asc' },
        ],
      });

      return chatbotExtractionConfigs.map(cec => ({
        id: cec.id,
        chatbotId: cec.chatbotId,
        extractionConfig: {
          ...cec.extractionConfig,
          ownerId: cec.extractionConfig.userId,
          isOwner: cec.extractionConfig.userId === userId,
        },
        isEnabled: cec.isEnabled,
        priority: cec.priority,
        createdAt: cec.createdAt,
        updatedAt: cec.updatedAt,
      }));
    } catch (error) {
      logger.error('Error getting chatbot extraction configs:', error);
      throw error;
    }
  }

  /**
   * Process conversation and extract data using LLM
   * Called when conversation ends
   * @param {string} conversationId - Conversation ID
   * @returns {Promise<object|null>} Analysis result or null if skipped
   */
  async processConversation(conversationId) {
    try {
      if (!this.prisma) await this.initialize();

      // Get conversation with messages
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: conversationId },
        include: {
          chatbot: true,
          messages: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Skip if no meaningful conversation (like Retell)
      if (conversation.messages.length < 2) {
        logger.info(`Skipping analysis for ${conversationId} - no conversation`);
        return null;
      }

      // Get enabled extraction config for this chatbot
      const chatbotExtractionConfig = await this.prisma.chatbotExtractionConfig.findFirst({
        where: {
          chatbotId: conversation.chatbotId,
          isEnabled: true,
        },
        include: {
          extractionConfig: true,
        },
        orderBy: {
          priority: 'desc', // Use highest priority config if multiple
        },
      });

      if (!chatbotExtractionConfig || !chatbotExtractionConfig.extractionConfig.isActive) {
        logger.info(`Extraction disabled or no config for chatbot ${conversation.chatbotId}`);
        return null;
      }

      const extractionConfig = chatbotExtractionConfig.extractionConfig;

      // Build transcript
      const transcript = this._buildTranscript(conversation.messages);

      // Extract with LLM
      const startTime = Date.now();
      const extractedData = await this._extractWithLLM(transcript, extractionConfig.postCallAnalysisData);
      const processingTime = Date.now() - startTime;

      // Save analysis to database
      const analysis = await this._saveAnalysis(
        conversationId,
        extractionConfig.id,
        extractedData,
        processingTime
      );

      // Update usage statistics
      await this.prisma.extractionConfig.update({
        where: { id: extractionConfig.id },
        data: {
          usageCount: { increment: 1 },
          lastUsedAt: new Date(),
        },
      });

      logger.info(`Analysis completed for ${conversationId} in ${processingTime}ms`, {
        configId: extractionConfig.id,
        tokensUsed: extractedData.tokensUsed,
      });

      return analysis;
    } catch (error) {
      logger.error('Extraction processing error:', error);
      throw error;
    }
  }

  /**
   * Build conversation transcript from messages
   * @param {array} messages - Array of message objects
   * @returns {string} Formatted transcript
   */
  _buildTranscript(messages) {
    return messages
      .map(msg => {
        const role = msg.sender === 'USER' ? 'Customer' : 'Agent';
        return `${role}: ${msg.content}`;
      })
      .join('\n\n');
  }

  /**
   * Build LLM extraction prompt
   * @param {string} transcript - Conversation transcript
   * @param {array} postCallAnalysisData - Field definitions
   * @returns {string} Formatted prompt
   */
  _buildExtractionPrompt(transcript, postCallAnalysisData) {
    const fieldInstructions = postCallAnalysisData.map(field => {
      let instruction = `\n${field.name} (${field.type}): ${field.description}`;
      
      if (field.examples && field.examples.length > 0) {
        instruction += `\n  Examples: ${JSON.stringify(field.examples)}`;
      }
      
      return instruction;
    }).join('\n');

    return `Analyze the following customer service conversation and extract structured data.

CONVERSATION TRANSCRIPT:
${transcript}

EXTRACTION TASKS:

1. BUILT-IN ANALYSIS (always extract):
   - conversation_summary: Provide a 2-3 sentence summary of the conversation
   - conversation_successful: Was the conversation successful? (true/false)
     * True if: Issue resolved, appointment scheduled, question answered, customer satisfied
     * False if: Customer frustrated, issue unresolved, conversation abandoned, no meaningful interaction
   - user_sentiment: Classify sentiment as "Positive", "Negative", or "Neutral"

2. CUSTOM FIELDS:${fieldInstructions}

IMPORTANT RULES:
- Only extract information explicitly mentioned in the conversation
- If information is not mentioned, use null for that field
- For string fields, use empty string "" if not found (not null)
- For boolean fields, use true or false (never null unless truly uncertain)
- For number fields, use only numeric values or null
- Be accurate and conservative - don't infer information not clearly stated
- If the conversation is just a greeting or no meaningful interaction, set conversation_successful to false

RESPONSE FORMAT (valid JSON only):
{
  "conversation_summary": "string",
  "conversation_successful": true|false,
  "user_sentiment": "Positive"|"Negative"|"Neutral",
  "extracted_data": {
    ${postCallAnalysisData.map(f => `"${f.name}": ${this._getFieldTypeExample(f.type)}`).join(',\n    ')}
  }
}`;
  }

  /**
   * Get example value for field type
   * @param {string} type - Field type
   * @returns {string} Example value
   */
  _getFieldTypeExample(type) {
    switch (type.toLowerCase()) {
      case 'boolean':
        return 'true|false';
      case 'number':
        return '0';
      case 'string':
      default:
        return '"string"|null';
    }
  }

  /**
   * Extract data using OpenAI LLM
   * @param {string} transcript - Conversation transcript
   * @param {array} postCallAnalysisData - Field definitions
   * @returns {Promise<object>} Extracted data
   */
  async _extractWithLLM(transcript, postCallAnalysisData) {
    try {
      const { OpenAI } = require('openai');
      const config = require('../../../config/app');

      if (!config.langchain?.openaiApiKey) {
        throw new Error('OpenAI API key is required for extraction');
      }

      const openai = new OpenAI({
        apiKey: config.langchain.openaiApiKey,
      });

      const prompt = this._buildExtractionPrompt(transcript, postCallAnalysisData);

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini', // Fast and cheap like Retell
        messages: [
          {
            role: 'system',
            content: 'You are a data extraction assistant. Extract structured information from conversations accurately and conservatively. Always respond with valid JSON only.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1, // Low for consistency
        max_tokens: 2000, // Enough for summary + extracted data
      });

      const extracted = JSON.parse(response.choices[0].message.content);

      // Validate and normalize extracted data
      const normalizedData = {
        conversationSummary: extracted.conversation_summary || null,
        conversationSuccessful: extracted.conversation_successful !== undefined ? extracted.conversation_successful : null,
        userSentiment: extracted.user_sentiment || null,
        extractedData: extracted.extracted_data || {},
        tokensUsed: response.usage.total_tokens,
        modelUsed: 'gpt-4o-mini',
      };

      // Validate sentiment value
      const validSentiments = ['Positive', 'Negative', 'Neutral'];
      if (normalizedData.userSentiment && !validSentiments.includes(normalizedData.userSentiment)) {
        logger.warn(`Invalid sentiment value: ${normalizedData.userSentiment}, defaulting to null`);
        normalizedData.userSentiment = null;
      }

      return normalizedData;
    } catch (error) {
      logger.error('LLM extraction error:', error);
      throw new Error(`Extraction failed: ${error.message}`);
    }
  }

  /**
   * Save analysis to database
   * @param {string} conversationId - Conversation ID
   * @param {string} extractionConfigId - Extraction config ID
   * @param {object} extractedData - Extracted data
   * @param {number} processingTime - Processing time in milliseconds
   * @returns {Promise<object>} Saved analysis
   */
  async _saveAnalysis(conversationId, extractionConfigId, extractedData, processingTime) {
    try {
      if (!this.prisma) await this.initialize();

      // Check if analysis already exists (for rerun scenarios)
      const existing = await this.prisma.conversationAnalysis.findUnique({
        where: { conversationId },
      });

      const analysisData = {
        conversationId,
        extractionConfigId,
        conversationSummary: extractedData.conversationSummary,
        conversationSuccessful: extractedData.conversationSuccessful,
        userSentiment: extractedData.userSentiment,
        extractedData: extractedData.extractedData,
        tokensUsed: extractedData.tokensUsed,
        processingTime,
        modelUsed: extractedData.modelUsed,
      };

      let analysis;
      if (existing) {
        // Update existing analysis
        analysis = await this.prisma.conversationAnalysis.update({
          where: { conversationId },
          data: analysisData,
        });
        logger.info(`Updated existing analysis for conversation ${conversationId}`);
      } else {
        // Create new analysis
        analysis = await this.prisma.conversationAnalysis.create({
          data: analysisData,
        });
        logger.info(`Created new analysis for conversation ${conversationId}`);
      }

      return analysis;
    } catch (error) {
      logger.error('Error saving analysis:', error);
      throw error;
    }
  }

  /**
   * Get analysis for a conversation
   * @param {string} conversationId - Conversation ID
   * @returns {Promise<object|null>} Analysis or null
   */
  async getConversationAnalysis(conversationId) {
    try {
      if (!this.prisma) await this.initialize();

      const analysis = await this.prisma.conversationAnalysis.findUnique({
        where: { conversationId },
        include: {
          extractionConfig: {
            select: {
              id: true,
              name: true,
              displayName: true,
            },
          },
        },
      });

      return analysis;
    } catch (error) {
      logger.error('Error getting conversation analysis:', error);
      throw error;
    }
  }

  /**
   * Rerun analysis for a conversation
   * @param {string} conversationId - Conversation ID
   * @returns {Promise<object>} Updated analysis
   */
  async rerunAnalysis(conversationId) {
    try {
      logger.info(`Rerunning analysis for conversation ${conversationId}`);
      return await this.processConversation(conversationId);
    } catch (error) {
      logger.error('Error rerunning analysis:', error);
      throw error;
    }
  }

  /**
   * Validate post_call_analysis_data format
   * @param {array} postCallAnalysisData - Array of field definitions
   * @throws {Error} If validation fails
   */
  validatePostCallAnalysisData(postCallAnalysisData) {
    if (!Array.isArray(postCallAnalysisData)) {
      throw new Error('postCallAnalysisData must be an array');
    }

    for (const field of postCallAnalysisData) {
      if (!field.name || typeof field.name !== 'string') {
        throw new Error('Each field must have a valid "name" (string)');
      }

      if (!field.description || typeof field.description !== 'string') {
        throw new Error('Each field must have a valid "description" (string)');
      }

      if (!field.type || typeof field.type !== 'string') {
        throw new Error('Each field must have a valid "type" (string)');
      }

      // Validate type values (Retell uses "string" for all types)
      const validTypes = ['string', 'boolean', 'number'];
      if (!validTypes.includes(field.type.toLowerCase())) {
        throw new Error(`Field type must be one of: ${validTypes.join(', ')}`);
      }

      // Examples is optional but must be an array if provided
      if (field.examples !== undefined && !Array.isArray(field.examples)) {
        throw new Error('Field "examples" must be an array if provided');
      }
    }
  }
}

module.exports = new ExtractionService();
