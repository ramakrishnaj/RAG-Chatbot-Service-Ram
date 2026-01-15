/**
 * Tool Service
 * Core service for managing tools and tool execution
 */

const prismaManager = require('../config/prisma');
const logger = require('../utils/logger');
const { generateUUID } = require('../utils/helpers');

class ToolService {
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
   * Create a new tool
   */
  async createTool(userId, toolData) {
    try {
      if (!this.prisma) await this.initialize();

      const {
        name,
        displayName,
        description,
        category,
        schema,
        config = {},
        endpoint,
        method,
        headers = {},
        timeout = 30,
        isPublic = false
      } = toolData;

      // Validate tool name uniqueness for user
      const existingTool = await this.prisma.tool.findFirst({
        where: {
          userId,
          name,
        },
      });

      if (existingTool) {
        throw new Error(`Tool with name '${name}' already exists`);
      }

      // Validate schema format
      this.validateToolSchema(schema);

      const tool = await this.prisma.tool.create({
        data: {
          userId,
          name,
          displayName,
          description,
          category,
          schema,
          config,
          endpoint,
          method: method?.toUpperCase(),
          headers,
          timeout,
          isPublic,
        },
      });

      logger.info('Tool created successfully', {
        toolId: tool.id,
        userId,
        name,
        category,
      });

      // Format tool to include isOwner and ownerId
      return {
        ...tool,
        ownerId: tool.userId, // Alias for consistency
        isOwner: true, // User always owns the tool they just created
      };
    } catch (error) {
      logger.error('Error creating tool:', error);
      throw error;
    }
  }

  /**
   * Get user's tools
   * @param {string} userId - User ID
   * @param {object} options - Query options
   * @param {boolean} isAdmin - If true, return all tools (bypass ownership check)
   */
  async getUserTools(userId, options = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const {
        page = 1,
        limit = 20,
        category,
        search,
        includePublic = true,
      } = options;

      const skip = (page - 1) * limit;
      
      // Build where clause
      let where = {};
      
      // Admins can see all tools, regular users see their own + public tools
      if (!isAdmin) {
        const orConditions = [];
        
        // Add user's own tools (if userId provided)
        if (userId) {
          orConditions.push({ userId });
        }
        
        // Add public tools (if includePublic is true)
        if (includePublic) {
          orConditions.push({ isPublic: true, isActive: true });
        }
        
        if (orConditions.length > 0) {
          where.OR = orConditions;
        }
      }
      // If admin, where = {} (no filters) - returns all tools

      // Add category filter
      if (category) {
        where.category = category;
      }

      // Add search filter
      if (search) {
        const searchConditions = [
          { displayName: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
        
        // Combine search with existing OR conditions
        if (where.OR && where.OR.length > 0) {
          where.AND = [
            { OR: where.OR },
            { OR: searchConditions }
          ];
          delete where.OR;
        } else {
          where.OR = searchConditions;
        }
      }

      const [tools, total] = await Promise.all([
        this.prisma.tool.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            _count: {
              select: {
                chatbotTools: true,
                toolCalls: true,
              },
            },
            chatbotTools: {
              where: { isEnabled: true }, // Only include enabled attachments
              include: {
                chatbot: {
                  select: { 
                    id: true, 
                    title: true, 
                    agentName: true,
                    isActive: true,
                  }
                }
              }
            }
          },
        }),
        this.prisma.tool.count({ where }),
      ]);

      // Format tools to include isOwner, ownerId, and linkedChatbots
      const formattedTools = tools.map(tool => ({
        ...tool,
        ownerId: tool.userId, // Alias for consistency
        isOwner: tool.userId === userId, // Check if current user owns the tool
        linkedChatbots: tool.chatbotTools.map(ct => ({
          chatbotId: ct.chatbot.id,
          chatbotTitle: ct.chatbot.title,
          chatbotAgentName: ct.chatbot.agentName,
          chatbotIsActive: ct.chatbot.isActive,
          isEnabled: ct.isEnabled,
          priority: ct.priority,
          config: ct.config,
          linkedAt: ct.createdAt,
        })),
        // Remove the raw chatbotTools array as we've formatted it into linkedChatbots
        chatbotTools: undefined,
      }));

      return {
        tools: formattedTools,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error('Error getting user tools:', error);
      throw error;
    }
  }

  /**
   * Get tool by ID
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async getToolById(toolId, userId = null, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const where = { id: toolId };
      
      // Admins can access any tool, regular users can access their own or public tools
      if (!isAdmin && userId) {
        where.OR = [
          { userId },
          { isPublic: true, isActive: true },
        ];
      }

      const tool = await this.prisma.tool.findFirst({
        where,
        include: {
          _count: {
            select: {
              chatbotTools: true,
              toolCalls: true,
            },
          },
          chatbotTools: {
            where: { isEnabled: true }, // Only include enabled attachments
            include: {
              chatbot: {
                select: { 
                  id: true, 
                  title: true, 
                  agentName: true,
                  isActive: true,
                }
              }
            }
          }
        },
      });

      if (!tool) {
        return null;
      }

      // Format tool to include isOwner, ownerId, and linkedChatbots
      return {
        ...tool,
        ownerId: tool.userId, // Alias for consistency
        isOwner: userId ? tool.userId === userId : false, // Check if current user owns the tool
        linkedChatbots: tool.chatbotTools.map(ct => ({
          chatbotId: ct.chatbot.id,
          chatbotTitle: ct.chatbot.title,
          chatbotAgentName: ct.chatbot.agentName,
          chatbotIsActive: ct.chatbot.isActive,
          isEnabled: ct.isEnabled,
          priority: ct.priority,
          config: ct.config,
          linkedAt: ct.createdAt,
        })),
        // Remove the raw chatbotTools array as we've formatted it into linkedChatbots
        chatbotTools: undefined,
      };
    } catch (error) {
      logger.error('Error getting tool:', error);
      throw error;
    }
  }

  /**
   * Update tool
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {object} updateData - Update data
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async updateTool(toolId, userId, updateData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build where clause - admins can update any tool, regular users only their own
      let where = { id: toolId };
      if (!isAdmin) {
        where.userId = userId;
      }

      // Check if tool exists (and belongs to user if not admin)
      const existingTool = await this.prisma.tool.findFirst({
        where,
      });

      if (!existingTool) {
        return null;
      }

      // Validate name uniqueness if name is being updated
      if (updateData.name && updateData.name !== existingTool.name) {
        const nameConflict = await this.prisma.tool.findFirst({
          where: {
            userId: existingTool.userId, // Use existing tool's userId (not the requesting user's)
            name: updateData.name,
            id: { not: toolId }, // Exclude the current tool
          },
        });

        if (nameConflict) {
          throw new Error(`Tool with name '${updateData.name}' already exists`);
        }
      }

      // Validate schema if provided
      if (updateData.schema) {
        this.validateToolSchema(updateData.schema);
      }

      // Prepare update data
      const data = { ...updateData };
      if (data.method) {
        data.method = data.method.toUpperCase();
      }

      const updatedTool = await this.prisma.tool.update({
        where: { id: toolId },
        data,
      });

      logger.info('Tool updated successfully', {
        toolId,
        userId,
        updatedFields: Object.keys(updateData),
      });

      // Format tool to include isOwner and ownerId
      return {
        ...updatedTool,
        ownerId: updatedTool.userId, // Alias for consistency
        isOwner: true, // User always owns the tool they're updating
      };
    } catch (error) {
      logger.error('Error updating tool:', error);
      throw error;
    }
  }

  /**
   * Delete tool
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async deleteTool(toolId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build where clause - admins can delete any tool, regular users only their own
      let where = { id: toolId };
      if (!isAdmin) {
        where.userId = userId;
      }

      // Check if tool exists (and belongs to user if not admin)
      const existingTool = await this.prisma.tool.findFirst({
        where,
      });

      if (!existingTool) {
        return false;
      }

      // Check if tool is attached to any chatbots
      const attachedChatbots = await this.prisma.chatbotTool.count({
        where: { toolId },
      });

      if (attachedChatbots > 0) {
        throw new Error('Cannot delete tool that is attached to chatbots. Please detach it first.');
      }

      // Delete related tool calls first (cascade delete)
      const toolCallsCount = await this.prisma.toolCall.count({
        where: { toolId },
      });

      if (toolCallsCount > 0) {
        logger.info(`Deleting ${toolCallsCount} tool call records for tool ${toolId}`);
        await this.prisma.toolCall.deleteMany({
          where: { toolId },
        });
      }

      // Now delete the tool
      await this.prisma.tool.delete({
        where: { id: toolId },
      });

      logger.info('Tool deleted successfully', { toolId, userId });

      return true;
    } catch (error) {
      logger.error('Error deleting tool:', error);
      throw error;
    }
  }

  /**
   * Attach tool to chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {object} config - Tool configuration
   * @param {boolean} isAdmin - If true, bypass ownership checks
   */
  async attachToolToChatbot(chatbotId, toolId, userId, config = {}, isAdmin = false) {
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

      // Verify tool exists - admins can attach any tool, regular users can attach their own or public tools
      const tool = await this.getToolById(toolId, userId, isAdmin);
      if (!tool) {
        throw new Error('Tool not found or access denied');
      }

      // Check if already attached
      const existing = await this.prisma.chatbotTool.findUnique({
        where: {
          chatbotId_toolId: {
            chatbotId,
            toolId,
          },
        },
      });

      if (existing) {
        throw new Error('Tool is already attached to this chatbot');
      }

      const chatbotTool = await this.prisma.chatbotTool.create({
        data: {
          chatbotId,
          toolId,
          config,
        },
        include: {
          tool: true,
        },
      });

      logger.info('Tool attached to chatbot', {
        chatbotId,
        toolId,
        userId,
      });

      return chatbotTool;
    } catch (error) {
      logger.error('Error attaching tool to chatbot:', error);
      throw error;
    }
  }

  /**
   * Get chatbot's tools
   * @param {string} chatbotId - Chatbot ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async getChatbotTools(chatbotId, userId = null, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      const where = { chatbotId, isEnabled: true };

      // Build chatbot where clause - admins can view tools for any chatbot, regular users only their own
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

      const chatbotTools = await this.prisma.chatbotTool.findMany({
        where,
        include: {
          tool: true,
        },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'asc' },
        ],
      });

      // Format tools to include isOwner and ownerId
      return chatbotTools.map(chatbotTool => ({
        ...chatbotTool,
        tool: chatbotTool.tool ? {
          ...chatbotTool.tool,
          ownerId: chatbotTool.tool.userId, // Alias for consistency
          isOwner: userId ? chatbotTool.tool.userId === userId : false, // Check if current user owns the tool
        } : null,
      }));
    } catch (error) {
      logger.error('Error getting chatbot tools:', error);
      throw error;
    }
  }

  /**
   * Update tool attachment configuration
   * @param {string} chatbotId - Chatbot ID
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {object} config - Updated configuration
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async updateToolAttachment(chatbotId, toolId, userId, config = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can update attachments for any chatbot, regular users only their own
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

      // Check if attachment exists
      const existingAttachment = await this.prisma.chatbotTool.findFirst({
        where: {
          chatbotId,
          toolId,
        },
      });

      if (!existingAttachment) {
        throw new Error('Tool attachment not found');
      }

      // Merge existing config with new config
      const updatedConfig = {
        ...existingAttachment.config,
        ...config,
      };

      // Update the attachment
      const updated = await this.prisma.chatbotTool.update({
        where: {
          id: existingAttachment.id,
        },
        data: {
          config: updatedConfig,
          updatedAt: new Date(),
        },
        include: {
          tool: true,
        },
      });

      logger.info('Tool attachment updated', {
        chatbotId,
        toolId,
        userId,
        isAdmin,
      });

      return updated;
    } catch (error) {
      logger.error('Error updating tool attachment:', error);
      throw error;
    }
  }

  /**
   * Detach tool from chatbot
   * @param {string} chatbotId - Chatbot ID
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async detachToolFromChatbot(chatbotId, toolId, userId, isAdmin = false) {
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

      const deleted = await this.prisma.chatbotTool.deleteMany({
        where: {
          chatbotId,
          toolId,
        },
      });

      if (deleted.count === 0) {
        return false;
      }

      logger.info('Tool detached from chatbot', {
        chatbotId,
        toolId,
        userId,
      });

      return true;
    } catch (error) {
      logger.error('Error detaching tool from chatbot:', error);
      throw error;
    }
  }

  /**
   * Validate tool schema
   */
  validateToolSchema(schema) {
    if (!schema || typeof schema !== 'object') {
      throw new Error('Tool schema must be a valid JSON object');
    }

    if (schema.type !== 'object') {
      throw new Error('Tool schema must have type "object"');
    }

    if (!schema.properties || typeof schema.properties !== 'object') {
      throw new Error('Tool schema must have properties object');
    }

    // Additional validation can be added here
    return true;
  }

  /**
   * Test tool execution
   * @param {string} toolId - Tool ID
   * @param {string} userId - User ID
   * @param {object} testParameters - Test parameters
   * @param {boolean} isAdmin - If true, bypass ownership check
   */
  async testTool(toolId, userId, testParameters = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Admins can test any tool, regular users can test their own or public tools
      const tool = await this.getToolById(toolId, userId, isAdmin);
      if (!tool) {
        throw new Error('Tool not found');
      }

      logger.info('Tool test requested', { toolId, userId, toolName: tool.name });

      // Only handle EXTERNAL tools (CUSTOM tools would need custom implementation)
      if (tool.category === 'EXTERNAL') {
        const externalToolExecutor = require('./externalToolExecutor');
        
        // Validate parameters against schema
        const validation = externalToolExecutor.validateParameters(tool, testParameters);
        if (!validation.valid) {
          return {
            success: false,
            message: 'Parameter validation failed',
            errors: validation.errors,
            tool: tool.name,
            parameters: testParameters,
            executedAt: new Date().toISOString()
          };
        }

        // Execute the external tool
        const result = await externalToolExecutor.testExternalTool(tool, testParameters);
        
        return {
          success: result.success,
          message: result.success ? 'Tool executed successfully' : 'Tool execution failed',
          tool: tool.name,
          parameters: testParameters,
          result: result.result,
          error: result.error,
          duration: result.duration,
          executedAt: new Date().toISOString()
        };
      } else {
        // CUSTOM tools would need custom implementation
        return {
          success: false,
          message: 'CUSTOM tools are not supported in this implementation. Only EXTERNAL tools are handled.',
          tool: tool.name,
          parameters: testParameters,
          executedAt: new Date().toISOString()
        };
      }
    } catch (error) {
      logger.error('Error testing tool:', error);
      throw error;
    }
  }
}

module.exports = new ToolService();
