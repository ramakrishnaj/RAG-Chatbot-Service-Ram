/**
 * Widget Controller
 * Handles widget-specific API requests
 */

const chatbotService = require('../../chatbot/services/chatbotService');
const chatService = require('../../chat/services/chatService');
const logger = require('../../../utils/logger');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');

class WidgetController {
  /**
   * Get chatbot configuration for widget
   * GET /api/v1/widget/:chatbotId/config
   */
  async getConfig(req, res) {
    try {
      const { chatbotId } = req.params;

      logger.info('Getting widget config', { chatbotId });

      // Get chatbot without user authentication (public endpoint)
      const chatbot = await chatbotService.getPublicChatbotById(chatbotId);

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Chatbot not found', 'CHATBOT_NOT_FOUND')
        );
      }

      if (!chatbot.isActive || !chatbot.isPublished) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Chatbot not available', 'CHATBOT_NOT_AVAILABLE')
        );
      }

      // Return widget-specific configuration
      const widgetConfig = {
        chatbotId: chatbot.id,
        title: chatbot.title,
        agentName: chatbot.agentName,
        welcomeMessage: chatbot.welcomeMessage,
        placeholder: chatbot.placeholderText,
        appearance: chatbot.appearance,
        settings: {
          inactivityTimeout: chatbot.settings?.inactivityTimeout || 30,
          position: chatbot.widgetConfig?.position || 'bottom-right'
        }
      };

      return res.json(
        createApiResponse(widgetConfig, 'Widget configuration retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getConfig:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'WIDGET_CONFIG_ERROR')
      );
    }
  }

  /**
   * Initialize chat session for widget
   * POST /api/v1/widget/:chatbotId/chat/init
   */
  async initializeChat(req, res) {
    try {
      const { chatbotId } = req.params;
      const { sessionId, metadata = {} } = req.body;

      logger.info('Initializing widget chat session', { chatbotId, sessionId });

      // Get chatbot without user authentication (public endpoint)
      const chatbot = await chatbotService.getPublicChatbotById(chatbotId);

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Chatbot not found', 'CHATBOT_NOT_FOUND')
        );
      }

      if (!chatbot.isActive || !chatbot.isPublished) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Chatbot not available', 'CHATBOT_NOT_AVAILABLE')
        );
      }

      // Initialize chat session
      const chatSession = await chatService.initializeChat(chatbotId, sessionId);

      return res.json(
        createApiResponse({
          conversationId: chatSession.conversationId,
          sessionId: chatSession.sessionId,
          chatbot: {
            id: chatbot.id,
            title: chatbot.title,
            agentName: chatbot.agentName
          }
        }, 'Chat session initialized successfully')
      );

    } catch (error) {
      logger.error('Error in initializeChat:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'CHAT_INIT_ERROR')
      );
    }
  }

  /**
   * Process chat message from widget
   * POST /api/v1/widget/:chatbotId/chat/message
   */
  async processMessage(req, res) {
    try {
      const { chatbotId } = req.params;
      const { conversationId, message, metadata = {} } = req.body;

      if (!conversationId || !message?.trim()) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Conversation ID and message are required', 'MISSING_REQUIRED_FIELDS')
        );
      }

      logger.info('Processing widget message', { 
        chatbotId, 
        conversationId, 
        messageLength: message.length 
      });

      // Add widget-specific metadata
      const enrichedMetadata = {
        ...metadata,
        source: 'widget',
        chatbotId,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString()
      };

      // Process the message
      const result = await chatService.processMessage(conversationId, message, enrichedMetadata);

      return res.json(
        createApiResponse({
          messageId: result.messageId,
          response: result.response,
          conversationId: result.conversationId,
          timestamp: result.timestamp
        }, 'Message processed successfully')
      );

    } catch (error) {
      logger.error('Error in processMessage:', error);
      
      // Handle specific error types
      if (error.message === 'Conversation not found') {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Conversation not found', 'CONVERSATION_NOT_FOUND')
        );
      }

      if (error.message === 'Chatbot is not active') {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Chatbot is not active', 'CHATBOT_NOT_ACTIVE')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'MESSAGE_PROCESSING_ERROR')
      );
    }
  }

  /**
   * Get conversation history for widget (optional endpoint)
   * GET /api/v1/widget/:chatbotId/chat/:conversationId/history
   */
  async getConversationHistory(req, res) {
    try {
      const { chatbotId, conversationId } = req.params;
      const { limit = 50 } = req.query;

      logger.info('Getting widget conversation history', { chatbotId, conversationId });

      const history = await chatService.getConversationHistory(conversationId, parseInt(limit));

      if (!history) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Conversation not found', 'CONVERSATION_NOT_FOUND')
        );
      }

      return res.json(
        createApiResponse(history, 'Conversation history retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getConversationHistory:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'HISTORY_RETRIEVAL_ERROR')
      );
    }
  }

  /**
   * End conversation from widget
   * POST /api/v1/widget/:chatbotId/chat/:conversationId/end
   */
  async endConversation(req, res) {
    try {
      const { chatbotId, conversationId } = req.params;
      const { reason = 'user_ended' } = req.body;

      logger.info('Ending widget conversation', { chatbotId, conversationId, reason });

      const result = await chatService.endConversation(conversationId, reason);

      if (!result) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Conversation not found', 'CONVERSATION_NOT_FOUND')
        );
      }

      return res.json(
        createApiResponse({ conversationId, endedAt: result.endedAt }, 'Conversation ended successfully')
      );

    } catch (error) {
      logger.error('Error in endConversation:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'CONVERSATION_END_ERROR')
      );
    }
  }
}

module.exports = new WidgetController();
