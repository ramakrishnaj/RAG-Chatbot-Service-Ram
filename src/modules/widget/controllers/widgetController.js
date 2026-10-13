/**
 * Widget Controller
 * Handles widget-specific API requests
 */

const chatbotService = require('../../chatbot/services/chatbotService');
const chatService = require('../../chat/services/chatService');
const liveChatService = require('../../liveChat/services/liveChatService');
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
        createApiResponse(true, 'Widget configuration retrieved successfully', widgetConfig)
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

      // Initialize chat session (or resume existing one)
      const chatSession = await chatService.initializeChat(chatbotId, sessionId);

      return res.json(
        createApiResponse(true, 'Chat session initialized successfully', {
          conversationId: chatSession.conversationId,
          resumed: chatSession.resumed || false,
          handoffStatus: chatSession.handoffStatus || 'NONE',
          welcomeMessage: chatSession.chatbot?.welcomeMessage || null,
          chatbot: {
            id: chatbot.id,
            title: chatbot.title,
            agentName: chatbot.agentName
          }
        })
      );

    } catch (error) {
      logger.error('Error in initializeChat:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'CHAT_INIT_ERROR')
      );
    }
  }

  /**
   * Process chat message from widget with streaming support
   * POST /api/v1/widget/:chatbotId/chat/message
   */
  async processMessage(req, res) {
    try {
      const { chatbotId } = req.params;
      const { conversationId, sessionId, message, metadata = {}, stream = true } = req.body;

      if (!message?.trim()) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Message is required', 'MISSING_REQUIRED_FIELDS')
        );
      }

      // conversationId is optional - will be created on first message if not provided
      // sessionId is required if conversationId is not provided
      if (!conversationId && !sessionId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Either conversation ID or session ID is required', 'MISSING_REQUIRED_FIELDS')
        );
      }

      logger.info('Processing widget message', { 
        chatbotId, 
        conversationId: conversationId || 'new',
        sessionId,
        messageLength: message.length,
        stream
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

      // If streaming is requested, use streaming response
      if (stream !== false) {
        // Set headers for Server-Sent Events (SSE)
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering

        try {
          // Stream the response - pass chatbotId and sessionId if conversationId is not provided
          const stream = chatService.streamResponse(conversationId || null, message, enrichedMetadata, chatbotId, sessionId);
          
          for await (const chunk of stream) {
            if (chunk.type === 'token') {
              // Send token as SSE
              res.write(`data: ${JSON.stringify({ type: 'token', content: chunk.content })}\n\n`);
            } else if (chunk.type === 'done') {
              // Send final metadata
              res.write(`data: ${JSON.stringify({ 
                type: 'done',
                messageId: chunk.messageId,
                conversationId: chunk.conversationId,
                timestamp: chunk.timestamp,
                ipAddress: chunk.ipAddress,
                toolCalls: chunk.toolCalls || [],
                ragRetrievals: chunk.ragRetrievals || [],
                handoff: chunk.handoff || null,
              })}\n\n`);
              res.end();
              return;
            } else if (chunk.type === 'error') {
              res.write(`data: ${JSON.stringify({ 
                type: 'error', 
                error: chunk.error 
              })}\n\n`);
              res.end();
              return;
            }
          }
        } catch (streamError) {
          logger.error('Error in streaming response:', streamError);
          res.write(`data: ${JSON.stringify({ 
            type: 'error', 
            error: streamError.message || 'Streaming error occurred'
          })}\n\n`);
          res.end();
        }
      } else {
        // Non-streaming fallback (original behavior)
        const result = await chatService.processMessage(conversationId || null, message, enrichedMetadata, chatbotId, sessionId);

        return res.json(
          createApiResponse(true, 'Message processed successfully', {
            messageId: result.messageId,
            response: result.response,
            conversationId: result.conversationId,
            timestamp: result.timestamp,
            ipAddress: result.ipAddress,
            toolCalls: result.toolCalls || [],
            ragRetrievals: result.ragRetrievals || [],
            handoff: result.handoff || null,
          })
        );
      }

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
        createApiResponse(true, 'Conversation history retrieved successfully', history)
      );

    } catch (error) {
      logger.error('Error in getConversationHistory:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'HISTORY_RETRIEVAL_ERROR')
      );
    }
  }

  /**
   * Poll for human agent replies and handoff status
   * GET /api/v1/widget/:chatbotId/chat/:conversationId/updates?sessionId=&after=
   */
  async getUpdates(req, res) {
    try {
      const { chatbotId, conversationId } = req.params;
      const { sessionId, after } = req.query;

      if (!sessionId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Session ID is required', 'MISSING_REQUIRED_FIELDS')
        );
      }

      const afterDate = after ? new Date(after) : null;
      const updates = await liveChatService.getWidgetUpdates(
        chatbotId,
        conversationId,
        sessionId,
        afterDate && !isNaN(afterDate.getTime()) ? afterDate : null
      );

      return res.json(createApiResponse(true, 'Updates retrieved successfully', updates));

    } catch (error) {
      if (error.statusCode === HTTP_STATUS.NOT_FOUND) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Conversation not found', 'CONVERSATION_NOT_FOUND')
        );
      }
      logger.error('Error in getUpdates:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'UPDATES_RETRIEVAL_ERROR')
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
        createApiResponse(true, 'Conversation ended successfully', { conversationId, endedAt: result.endedAt })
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
