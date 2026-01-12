/**
 * Chat Controller
 * Handles HTTP requests for chat functionality
 */

const chatService = require('../services/chatService');
const logger = require('../../../utils/logger');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');

class ChatController {
  /**
   * Initialize a new chat session
   * POST /api/v1/chat/init
   */
  async initializeChat(req, res) {
    try {
      const { chatbotId } = req.body;
      const { sessionId } = req.body;

      if (!chatbotId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Chatbot ID is required', HTTP_STATUS.BAD_REQUEST)
        );
      }

      const result = await chatService.initializeChat(chatbotId, sessionId);

      logger.info(`Chat initialized for chatbot ${chatbotId}, conversation ${result.conversationId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse(result, 'Chat session initialized successfully')
      );

    } catch (error) {
      logger.error('Error in initializeChat:', error);

      if (error.message.includes('not found') || error.message.includes('not active')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, HTTP_STATUS.NOT_FOUND)
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, HTTP_STATUS.INTERNAL_SERVER_ERROR)
      );
    }
  }

  /**
   * Send a message in a chat conversation
   * POST /api/v1/chat/message
   */
  async sendMessage(req, res) {
    try {
      const { conversationId, message } = req.body;
      const metadata = {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip || req.connection.remoteAddress,
        timestamp: new Date().toISOString(),
      };

      if (!conversationId || !message) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Conversation ID and message are required', HTTP_STATUS.BAD_REQUEST)
        );
      }

      if (typeof message !== 'string' || message.trim().length === 0) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Message must be a non-empty string', HTTP_STATUS.BAD_REQUEST)
        );
      }

      if (message.length > 1000) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Message too long (max 1000 characters)', HTTP_STATUS.BAD_REQUEST)
        );
      }

      const result = await chatService.processMessage(conversationId, message.trim(), metadata);

      logger.info(`Message processed for conversation ${conversationId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse(true, 'Message processed successfully', result)
      );

    } catch (error) {
      logger.error('Error in sendMessage:', error);

      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, HTTP_STATUS.NOT_FOUND)
        );
      }

      if (error.message.includes('not active')) {
        return res.status(HTTP_STATUS.FORBIDDEN).json(
          createErrorResponse(error.message, HTTP_STATUS.FORBIDDEN)
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, HTTP_STATUS.INTERNAL_SERVER_ERROR)
      );
    }
  }

  /**
   * Get conversation history
   * GET /api/v1/chat/conversation/:conversationId
   */
  async getConversationHistory(req, res) {
    try {
      const { conversationId } = req.params;
      const { limit } = req.query;

      if (!conversationId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Conversation ID is required', HTTP_STATUS.BAD_REQUEST)
        );
      }

      const parsedLimit = limit ? parseInt(limit, 10) : 50;
      if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Limit must be between 1 and 100', HTTP_STATUS.BAD_REQUEST)
        );
      }

      const result = await chatService.getConversationHistory(conversationId, parsedLimit);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse(result, 'Conversation history retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getConversationHistory:', error);

      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, HTTP_STATUS.NOT_FOUND)
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, HTTP_STATUS.INTERNAL_SERVER_ERROR)
      );
    }
  }

  /**
   * End a conversation
   * POST /api/v1/chat/conversation/:conversationId/end
   */
  async endConversation(req, res) {
    try {
      const { conversationId } = req.params;
      const { reason } = req.body || {};

      if (!conversationId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Conversation ID is required', HTTP_STATUS.BAD_REQUEST)
        );
      }

      // Pass reason to chatService (defaults to 'manual' if not provided)
      const result = await chatService.endConversation(conversationId, reason || 'manual');

      logger.info(`Conversation ${conversationId} ended`, { reason: reason || 'manual' });

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse(result, 'Conversation ended successfully')
      );

    } catch (error) {
      logger.error('Error in endConversation:', error);

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, HTTP_STATUS.INTERNAL_SERVER_ERROR)
      );
    }
  }

}

module.exports = new ChatController();
