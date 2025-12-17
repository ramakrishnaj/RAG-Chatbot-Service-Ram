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
      const {
        page = 1,
        limit = 20,
        category,
        search,
        includePublic = 'true',
      } = req.query;

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        category,
        search,
        includePublic: includePublic === 'true',
      };

      const result = await toolService.getUserTools(userId, options);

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
      const { toolId } = req.params;

      const tool = await toolService.getToolById(toolId, userId);

      if (!tool) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Tool not found', 'TOOL_NOT_FOUND')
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
      const { toolId } = req.params;
      const updateData = req.body;

      const tool = await toolService.updateTool(toolId, userId, updateData);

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
      const { toolId } = req.params;

      const deleted = await toolService.deleteTool(toolId, userId);

      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Tool not found', 'TOOL_NOT_FOUND')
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
      const { toolId } = req.params;
      const testParameters = req.body;

      const result = await toolService.testTool(toolId, userId, testParameters);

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
    try {
      const userId = req.user.id;
      const { chatbotId } = req.params;
      const { toolId, config = {} } = req.body;

      const chatbotTool = await toolService.attachToolToChatbot(
        chatbotId,
        toolId,
        userId,
        config
      );

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(chatbotTool, 'Tool attached to chatbot successfully')
      );
    } catch (error) {
      logger.error('Error in attachTool controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'RESOURCE_NOT_FOUND')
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
   * Get chatbot's tools
   * GET /api/v1/chatbots/:chatbotId/tools
   */
  async getChatbotTools(req, res) {
    try {
      const userId = req.user.id;
      const { chatbotId } = req.params;

      const tools = await toolService.getChatbotTools(chatbotId, userId);

      return res.json(
        createApiResponse(tools, 'Chatbot tools retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getChatbotTools controller:', error);
      
      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Chatbot not found', 'CHATBOT_NOT_FOUND')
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
    try {
      const userId = req.user.id;
      const { chatbotId, toolId } = req.params;

      const detached = await toolService.detachToolFromChatbot(
        chatbotId,
        toolId,
        userId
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
          createErrorResponse('Chatbot not found', 'CHATBOT_NOT_FOUND')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'TOOL_DETACH_ERROR')
      );
    }
  }
}

module.exports = new ToolController();
