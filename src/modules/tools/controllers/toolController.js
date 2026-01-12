/**
 * Tool Controller
 * HTTP request handlers for tool management endpoints
 */

const toolService = require('../../../services/toolService');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const logger = require('../../../utils/logger');

class ToolController {
  /**
   * Create a new tool
   * POST /api/v1/tools
   */
  async createTool(req, res) {
    try {
      const userId = req.user.id;
      const toolData = req.body;

      logger.info('Creating tool', { userId, toolName: toolData.name });

      const tool = await toolService.createTool(userId, toolData);

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(tool, 'Tool created successfully')
      );
    } catch (error) {
      logger.error('Error in createTool controller:', error);
      
      if (error.message.includes('already exists')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'TOOL_ALREADY_EXISTS')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_CREATE_ERROR')
      );
    }
  }

  /**
   * Get user's tools
   * GET /api/v1/tools
   */
  async getTools(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const {
        page = 1,
        limit = 20,
        category,
        search,
        includePublic = 'true',
      } = req.query;

      logger.info('Listing tools', { 
        userId, 
        isAdmin,
        category,
        includePublic 
      });

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        category,
        search,
        includePublic: includePublic === 'true',
      };

      const result = await toolService.getUserTools(userId, options, isAdmin);

      return res.json(
        createApiResponse(result, 'Tools retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getTools controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOLS_FETCH_ERROR')
      );
    }
  }


  /**
   * Get specific tool
   * GET /api/v1/tools/:toolId
   */
  async getTool(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { toolId } = req.params;

      logger.info('Getting tool', { 
        userId, 
        isAdmin,
        toolId 
      });

      const tool = await toolService.getToolById(toolId, userId, isAdmin);

      if (!tool) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Tool not found' : 'Tool not found or you do not have permission to access it',
            'TOOL_NOT_FOUND'
          )
        );
      }

      return res.json(
        createApiResponse(tool, 'Tool retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getTool controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_FETCH_ERROR')
      );
    }
  }

  /**
   * Update tool
   * PUT /api/v1/tools/:toolId
   */
  async updateTool(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { toolId } = req.params;
      const updateData = req.body;

      logger.info('Updating tool', { 
        userId, 
        isAdmin,
        toolId 
      });

      const tool = await toolService.updateTool(toolId, userId, updateData, isAdmin);

      if (!tool) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Tool not found', 'TOOL_NOT_FOUND')
        );
      }

      return res.json(
        createApiResponse(tool, 'Tool updated successfully')
      );
    } catch (error) {
      logger.error('Error in updateTool controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_UPDATE_ERROR')
      );
    }
  }

  /**
   * Delete tool
   * DELETE /api/v1/tools/:toolId
   */
  async deleteTool(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { toolId } = req.params;

      logger.info('Deleting tool', { 
        userId, 
        isAdmin,
        toolId 
      });

      const deleted = await toolService.deleteTool(toolId, userId, isAdmin);

      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Tool not found' : 'Tool not found or you do not have permission to delete it',
            'TOOL_NOT_FOUND'
          )
        );
      }

      return res.json(
        createApiResponse({ toolId }, 'Tool deleted successfully')
      );
    } catch (error) {
      logger.error('Error in deleteTool controller:', error);
      
      if (error.message.includes('attached to chatbots')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'TOOL_IN_USE')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_DELETE_ERROR')
      );
    }
  }

  /**
   * Test tool execution
   * POST /api/v1/tools/:toolId/test
   */
  async testTool(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { toolId } = req.params;
      const testParameters = req.body;

      logger.info('Testing tool', { 
        userId, 
        isAdmin,
        toolId 
      });

      const result = await toolService.testTool(toolId, userId, testParameters, isAdmin);

      return res.json(
        createApiResponse(result, 'Tool test completed')
      );
    } catch (error) {
      logger.error('Error in testTool controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_TEST_ERROR')
      );
    }
  }

  /**
   * Attach tool to chatbot
   * POST /api/v1/chatbots/:chatbotId/tools/attach
   */
  async attachTool(req, res) {
    // Declare variables outside try-catch to make them accessible in error handler
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin || false;
    const { chatbotId } = req.params;
    const { toolId, config = {} } = req.body;

    try {
      logger.info('Attaching tool to chatbot', { 
        userId, 
        isAdmin,
        chatbotId,
        toolId 
      });

      const chatbotTool = await toolService.attachToolToChatbot(
        chatbotId,
        toolId,
        userId,
        config,
        isAdmin
      );

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(chatbotTool, 'Tool attached to chatbot successfully')
      );
    } catch (error) {
      logger.error('Error in attachTool controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? error.message : error.message + ' or you do not have permission',
            'RESOURCE_NOT_FOUND'
          )
        );
      }

      if (error.message.includes('already attached')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'TOOL_ALREADY_ATTACHED')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_ATTACH_ERROR')
      );
    }
  }

  /**
   * Update tool attachment configuration
   * PUT /api/v1/chatbots/:chatbotId/tools/:toolId
   */
  async updateToolAttachment(req, res) {
    // Declare variables outside try-catch to make them accessible in error handler
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin || false;
    const { chatbotId, toolId } = req.params;
    const { config = {} } = req.body;

    try {
      logger.info('Updating tool attachment configuration', { 
        userId, 
        isAdmin,
        chatbotId,
        toolId 
      });

      const updated = await toolService.updateToolAttachment(
        chatbotId,
        toolId,
        userId,
        config,
        isAdmin
      );

      return res.json(
        createApiResponse(updated, 'Tool attachment configuration updated successfully')
      );
    } catch (error) {
      logger.error('Error in updateToolAttachment controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? error.message : error.message + ' or you do not have permission',
            'RESOURCE_NOT_FOUND'
          )
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_ATTACHMENT_UPDATE_ERROR')
      );
    }
  }

  /**
   * Get chatbot's tools
   * GET /api/v1/chatbots/:chatbotId/tools
   */
  async getChatbotTools(req, res) {
    // Declare variables outside try-catch to make them accessible in error handler
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin || false;
    const { chatbotId } = req.params;

    try {
      logger.info('Getting chatbot tools', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      const tools = await toolService.getChatbotTools(chatbotId, userId, isAdmin);

      return res.json(
        createApiResponse(tools, 'Chatbot tools retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getChatbotTools controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'CHATBOT_TOOLS_FETCH_ERROR')
      );
    }
  }

  /**
   * Detach tool from chatbot
   * DELETE /api/v1/chatbots/:chatbotId/tools/:toolId
   */
  async detachTool(req, res) {
    // Declare variables outside try-catch to make them accessible in error handler
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin || false;
    const { chatbotId, toolId } = req.params;

    try {
      logger.info('Detaching tool from chatbot', { 
        userId, 
        isAdmin,
        chatbotId,
        toolId 
      });

      const detached = await toolService.detachToolFromChatbot(
        chatbotId,
        toolId,
        userId,
        isAdmin
      );

      if (!detached) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Tool attachment not found', 'ATTACHMENT_NOT_FOUND')
        );
      }

      return res.json(
        createApiResponse({ chatbotId, toolId }, 'Tool detached from chatbot successfully')
      );
    } catch (error) {
      logger.error('Error in detachTool controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_DETACH_ERROR')
      );
    }
  }
}

module.exports = new ToolController();
