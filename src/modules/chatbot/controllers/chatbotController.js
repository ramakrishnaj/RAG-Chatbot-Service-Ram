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
   *                 minimum: 5
   *                 maximum: 180
   *                 description: Inactivity Timeout (minutes)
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
      const options = req.query;

      logger.info('Listing chatbots', { userId, options });

      const result = await chatbotService.listChatbots(userId, options);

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
      const chatbotId = req.params.id;

      logger.info('Getting chatbot details', { userId, chatbotId });

      const chatbot = await chatbotService.getChatbotById(chatbotId, userId);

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
   *     description: Update an existing chatbot's configuration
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
  async updateChatbot(req, res) {
    try {
      const userId = req.user.id;
      const chatbotId = req.params.id;
      const updateData = req.body;

      logger.info('Updating chatbot', { userId, chatbotId, updateData });

      const chatbot = await chatbotService.updateChatbot(chatbotId, userId, updateData);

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
   * Partially update chatbot (PATCH)
   * PATCH /api/v1/chatbots/:id
   */
  async patchChatbot(req, res) {
    try {
      const userId = req.user.id;
      const chatbotId = req.params.id;
      const updateData = req.body;

      logger.info('Partially updating chatbot', { userId, chatbotId, updateData });

      const chatbot = await chatbotService.patchChatbot(chatbotId, userId, updateData);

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
      const chatbotId = req.params.id;

      logger.info('Deleting chatbot', { userId, chatbotId });

      const deleted = await chatbotService.deleteChatbot(chatbotId, userId);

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
      const chatbotId = req.params.id;
      const { isPublished } = req.body;

      logger.info('Updating chatbot publish status', { userId, chatbotId, isPublished });

      const result = await chatbotService.togglePublishStatus(chatbotId, userId, isPublished);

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
      const chatbotId = req.params.id;

      logger.info('Getting embed code', { userId, chatbotId });

      const embedData = await chatbotService.getEmbedCode(chatbotId, userId);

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
      const chatbotId = req.params.id;
      const { page = 1, limit = 20, status, search } = req.query;

      logger.info('Getting chatbot conversations', { userId, chatbotId, page, limit, status, search });

      const conversations = await chatbotService.getChatbotConversations(chatbotId, userId, {
        page: parseInt(page),
        limit: parseInt(limit),
        status,
        search,
      });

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
}

module.exports = new ChatbotController();
