/**
 * Chatbot Controller
 * HTTP request handlers for chatbot management endpoints
 */

const chatbotService = require('../services/chatbotService');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const logger = require('../../../utils/logger');

class ChatbotController {
  /**
   * @swagger
   * /api/v1/chatbots:
   *   post:
   *     summary: Create a new chatbot
   *     description: Create a new chatbot with the specified configuration
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [title, agentName, welcomeMessage]
   *             properties:
   *               title:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 100
   *                 description: Chatbot Widget Title
   *                 example: "Customer Support Bot"
   *               agentName:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 50
   *                 description: Chatbot Agent Name
   *                 example: "Sarah"
   *               welcomeMessage:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 500
   *                 description: Chatbot Initial Welcome Message
   *                 example: "Hello! How can I help you today?"
   *               placeholderText:
   *                 type: string
   *                 maxLength: 100
   *                 description: Visitor's Field Placeholder
   *                 example: "Type your message..."
   *               primaryColor:
   *                 type: string
   *                 pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$"
   *                 description: Primary Color
   *                 example: "#007bff"
   *               primaryColorHover:
   *                 type: string
   *                 pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$"
   *                 description: Primary Color Hover
   *                 example: "#0056b3"
   *               inactivityTimeout:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 180
   *                 description: |
   *                   Auto-end conversation after this many minutes of inactivity.
   *                   Set to 0 to disable auto-end for this chatbot.
   *                   Default: 30 minutes. Recommended: 15-60 minutes.
   *                 example: 30
   *               timezone:
   *                 type: string
   *                 description: Time Zone
   *                 example: "UTC"
   *               systemPrompt:
   *                 type: string
   *                 maxLength: 50000
   *                 description: The AI system prompt (maximum 50000 characters)
   *                 example: "You are a helpful customer support assistant."
   *     responses:
   *       201:
   *         description: Chatbot created successfully
   *         content:
   *           application/json:
   *             schema:
   *               allOf:
   *                 - $ref: '#/components/schemas/SuccessResponse'
   *                 - type: object
   *                   properties:
   *                     data:
   *                       type: object
   *                       properties:
   *                         chatbot:
   *                           $ref: '#/components/schemas/Chatbot'
   */
  async createChatbot(req, res) {
    try {
      const userId = req.user.id;
      const chatbotData = req.body;

      logger.info('Creating new chatbot', {
        userId,
        title: chatbotData.title,
      });

      const chatbot = await chatbotService.createChatbot(userId, chatbotData);

      res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(true, MESSAGES.CHATBOT_CREATED, { chatbot })
      );
    } catch (error) {
      logger.error('Error in createChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_CREATE_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots:
   *   get:
   *     summary: List chatbots
   *     description: Get a paginated list of chatbots for the authenticated user
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: query
   *         name: page
   *         schema:
   *           type: integer
   *           minimum: 1
   *           default: 1
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           minimum: 1
   *           maximum: 100
   *           default: 10
   *       - in: query
   *         name: search
   *         schema:
   *           type: string
   *           maxLength: 100
   *       - in: query
   *         name: status
   *         schema:
   *           type: string
   *           enum: [active, inactive, published, draft]
   */
  async listChatbots(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const options = req.query;

      logger.info('Listing chatbots', { 
        userId, 
        isAdmin,
        options 
      });

      // Pass isAdmin flag to service - admins see all chatbots, regular users see only their own
      const result = await chatbotService.listChatbots(userId, options, isAdmin);

      res.json(
        createApiResponse(true, 'Chatbots retrieved successfully', result)
      );
    } catch (error) {
      logger.error('Error in listChatbots controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_LIST_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}:
   *   get:
   *     summary: Get chatbot details
   *     description: Retrieve detailed information about a specific chatbot
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   */
  async getChatbot(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;

      logger.info('Getting chatbot details', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      // Pass isAdmin flag to service - admins can access any chatbot, regular users only their own
      const chatbot = await chatbotService.getChatbotById(chatbotId, userId, isAdmin);

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(true, 'Chatbot retrieved successfully', { chatbot })
      );
    } catch (error) {
      logger.error('Error in getChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_GET_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}:
   *   put:
   *     summary: Update chatbot
   *     description: |
   *       Update an existing chatbot's configuration.
   *       
   *       **Regular Users:** Can only update chatbots they own.
   *       
   *       **Admin Users:** Can update any chatbot (requires admin API key and admin user ID).
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               title:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 100
   *                 description: Chatbot Widget Title
   *               agentName:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 50
   *                 description: Chatbot Agent Name
   *               welcomeMessage:
   *                 type: string
   *                 minLength: 1
   *                 maxLength: 500
   *                 description: Chatbot Initial Welcome Message
   *               placeholderText:
   *                 type: string
   *                 maxLength: 100
   *                 description: Visitor's Field Placeholder
   *               primaryColor:
   *                 type: string
   *                 pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$"
   *                 description: Primary Color
   *               primaryColorHover:
   *                 type: string
   *                 pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$"
   *                 description: Primary Color Hover
   *               inactivityTimeout:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 180
   *                 description: |
   *                   Auto-end conversation after this many minutes of inactivity.
   *                   Set to 0 to disable auto-end for this chatbot.
   *                   Default: 30 minutes. Recommended: 15-60 minutes.
   *               timezone:
   *                 type: string
   *                 description: Time Zone
   *               systemPrompt:
   *                 type: string
   *                 maxLength: 50000
   *                 description: The AI system prompt
   *     responses:
   *       200:
   *         description: Chatbot updated successfully
   *       404:
   *         description: Chatbot not found
   *       401:
   *         description: Unauthorized
   */
  async updateChatbot(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;
      const updateData = req.body;

      logger.info('Updating chatbot', { 
        userId, 
        isAdmin,
        chatbotId, 
        updateData 
      });

      // Pass isAdmin flag - admins can update any chatbot, regular users only their own
      const chatbot = await chatbotService.updateChatbot(chatbotId, userId, updateData, isAdmin);

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(true, MESSAGES.CHATBOT_UPDATED, { chatbot })
      );
    } catch (error) {
      logger.error('Error in updateChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_UPDATE_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}:
   *   patch:
   *     summary: Partially update chatbot
   *     description: |
   *       Partially update a chatbot's configuration. Only provided fields will be updated.
   *       
   *       **Regular Users:** Can only update chatbots they own.
   *       
   *       **Admin Users:** Can update any chatbot (requires admin API key and admin user ID).
   *       
   *       **Key differences from PUT:**
   *       - Only updates fields you provide
   *       - Missing fields are left unchanged
   *       - No validation errors for missing required fields
   *       - Perfect for updating just systemPrompt or appearance settings
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               title:
   *                 type: string
   *               agentName:
   *                 type: string
   *               welcomeMessage:
   *                 type: string
   *               placeholderText:
   *                 type: string
   *               primaryColor:
   *                 type: string
   *               primaryColorHover:
   *                 type: string
   *                 pattern: "^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$"
   *                 description: Primary Color Hover
   *               inactivityTimeout:
   *                 type: number
   *                 minimum: 0
   *                 maximum: 180
   *                 description: |
   *                   Auto-end conversation after this many minutes of inactivity.
   *                   Set to 0 to disable auto-end for this chatbot.
   *                   Default: 30 minutes. Recommended: 15-60 minutes.
   *               timezone:
   *                 type: string
   *                 description: Time Zone
   *               systemPrompt:
   *                 type: string
   *                 maxLength: 50000
   *                 description: The AI system prompt
   *     responses:
   *       200:
   *         description: Chatbot partially updated successfully
   *       404:
   *         description: Chatbot not found
   *       401:
   *         description: Unauthorized
   */
  async patchChatbot(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;
      const updateData = req.body;

      logger.info('Partially updating chatbot', { 
        userId, 
        isAdmin,
        chatbotId, 
        updateData 
      });

      // Pass isAdmin flag - admins can update any chatbot, regular users only their own
      const chatbot = await chatbotService.patchChatbot(chatbotId, userId, updateData, isAdmin);

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(chatbot, 'Chatbot updated successfully')
      );
    } catch (error) {
      logger.error('Error in patchChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_PATCH_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}:
   *   delete:
   *     summary: Delete chatbot
   *     description: Permanently delete a chatbot and all associated data
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   */
  async deleteChatbot(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;

      logger.info('Deleting chatbot', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      // Pass isAdmin flag - admins can delete any chatbot, regular users only their own
      const deleted = await chatbotService.deleteChatbot(chatbotId, userId, isAdmin);

      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(true, MESSAGES.CHATBOT_DELETED)
      );
    } catch (error) {
      logger.error('Error in deleteChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_DELETE_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}/publish:
   *   post:
   *     summary: Publish or unpublish chatbot
   *     description: Change the publication status of a chatbot
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [isPublished]
   *             properties:
   *               isPublished:
   *                 type: boolean
   *                 description: Whether to publish (true) or unpublish (false) the chatbot
   */
  async publishChatbot(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;
      const { isPublished } = req.body;

      logger.info('Updating chatbot publish status', { 
        userId, 
        isAdmin,
        chatbotId, 
        isPublished 
      });

      // Pass isAdmin flag - admins can publish/unpublish any chatbot, regular users only their own
      const result = await chatbotService.togglePublishStatus(chatbotId, userId, isPublished, isAdmin);

      if (!result) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      const message = isPublished ? MESSAGES.CHATBOT_PUBLISHED : MESSAGES.CHATBOT_UNPUBLISHED;

      res.json(
        createApiResponse(true, message, { chatbot: result })
      );
    } catch (error) {
      logger.error('Error in publishChatbot controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'CHATBOT_PUBLISH_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/chatbots/{id}/embed-code:
   *   get:
   *     summary: Get embed code
   *     description: Retrieve the embed code for integrating the chatbot into websites
   *     tags: [Chatbots]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *         description: Chatbot ID
   */
  async getEmbedCode(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;

      logger.info('Getting embed code', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      // Pass isAdmin flag - admins can get embed code for any chatbot, regular users only their own
      const embedData = await chatbotService.getEmbedCode(chatbotId, userId, isAdmin);

      if (!embedData) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(true, MESSAGES.EMBED_CODE_GENERATED, embedData)
      );
    } catch (error) {
      logger.error('Error in getEmbedCode controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'EMBED_CODE_ERROR')
      );
    }
  }

  /**
   * Get all conversations for a chatbot
   * GET /api/v1/chatbots/:id/conversations
   */
  async getChatbotConversations(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false; // Check if user is admin
      const chatbotId = req.params.id;
      const { page = 1, limit = 20, status, search } = req.query;

      logger.info('Getting chatbot conversations', { 
        userId, 
        isAdmin,
        chatbotId, 
        page, 
        limit, 
        status, 
        search 
      });

      // Pass isAdmin flag - admins can see conversations for any chatbot, regular users only their own
      const conversations = await chatbotService.getChatbotConversations(chatbotId, userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        status,
        search,
      }, isAdmin);

      if (!conversations) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(conversations, 'Conversations retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getChatbotConversations controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'GET_CONVERSATIONS_ERROR')
      );
    }
  }

  /**
   * Delete a single conversation
   * DELETE /api/v1/chatbots/:chatbotId/conversations/:conversationId
   */
  async deleteConversation(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { chatbotId, conversationId } = req.params;

      if (!conversationId) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Conversation ID is required', 'MISSING_CONVERSATION_ID')
        );
      }

      logger.info('Deleting conversation', { 
        userId, 
        isAdmin,
        chatbotId,
        conversationId 
      });

      const deleted = await chatbotService.deleteConversation(conversationId, userId, isAdmin, chatbotId);

      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Conversation not found', 'CONVERSATION_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(true, 'Conversation deleted successfully')
      );
    } catch (error) {
      logger.error('Error in deleteConversation controller:', error);
      
      if (error.message.includes('Unauthorized')) {
        return res.status(HTTP_STATUS.FORBIDDEN).json(
          createErrorResponse(error.message, 'UNAUTHORIZED')
        );
      }

      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'DELETE_CONVERSATION_ERROR')
      );
    }
  }

  /**
   * Delete all conversations for a chatbot
   * DELETE /api/v1/chatbots/:id/conversations
   */
  async deleteAllChatbotConversations(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const chatbotId = req.params.id;

      logger.info('Deleting all chatbot conversations', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      const result = await chatbotService.deleteAllChatbotConversations(chatbotId, userId, isAdmin);

      if (!result) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(MESSAGES.CHATBOT_NOT_FOUND, 'CHATBOT_NOT_FOUND')
        );
      }

      res.json(
        createApiResponse(result, `Successfully deleted ${result.deletedCount} conversation(s)`)
      );
    } catch (error) {
      logger.error('Error in deleteAllChatbotConversations controller:', error);
      res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'DELETE_CONVERSATIONS_ERROR')
      );
    }
  }
}

module.exports = new ChatbotController();
