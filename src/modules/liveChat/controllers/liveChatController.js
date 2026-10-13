/**
 * Live Chat Controller
 * Staff (dashboard) endpoints for replying to customers as a human agent
 */

const liveChatService = require('../services/liveChatService');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const logger = require('../../../utils/logger');

/**
 * Parse the optional ?after= timestamp used for incremental polling
 */
const parseAfter = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date;
};

const handleError = (res, error, logLabel, code) => {
  const status = error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
  if (status >= 500) {
    logger.error(`Error in ${logLabel}:`, error);
  }
  return res.status(status).json(
    createErrorResponse(status >= 500 ? MESSAGES.INTERNAL_ERROR : error.message, error.code || code)
  );
};

class LiveChatController {
  /**
   * @swagger
   * tags:
   *   name: LiveChat
   *   description: Human agent handoff - staff reply to customers from the dashboard
   */

  /**
   * @swagger
   * /api/v1/live-chat/chatbots:
   *   get:
   *     summary: List chatbots with live conversation counts
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     responses:
   *       200:
   *         description: Chatbots with counts (waiting = customer asked for a human, withAgent = staff replying, live = all active)
   */
  async getChatbots(req, res) {
    try {
      const data = await liveChatService.getChatbotSummaries(req.user.id, req.user.isAdmin || false);
      return res.json(createApiResponse(true, 'Live chat summary retrieved successfully', data));
    } catch (error) {
      return handleError(res, error, 'getChatbots', 'LIVE_CHAT_SUMMARY_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/chatbots/{chatbotId}/conversations:
   *   get:
   *     summary: List conversations for a chatbot
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: chatbotId
   *         required: true
   *         schema: { type: string }
   *       - in: query
   *         name: filter
   *         schema: { type: string, enum: [live, handoff, ended], default: live }
   *       - in: query
   *         name: limit
   *         schema: { type: integer, default: 50, maximum: 100 }
   *     responses:
   *       200:
   *         description: Conversations, customers waiting for a human first
   *       404:
   *         description: Chatbot not found
   */
  async getConversations(req, res) {
    try {
      const { chatbotId } = req.params;
      const { filter, limit } = req.query;
      const conversations = await liveChatService.listConversations(
        chatbotId, req.user.id, req.user.isAdmin || false, { filter, limit }
      );
      return res.json(createApiResponse(true, 'Conversations retrieved successfully', { conversations }));
    } catch (error) {
      return handleError(res, error, 'getConversations', 'LIVE_CHAT_CONVERSATIONS_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/conversations/{conversationId}/messages:
   *   get:
   *     summary: Get conversation details and messages
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: conversationId
   *         required: true
   *         schema: { type: string }
   *       - in: query
   *         name: after
   *         description: ISO timestamp; only return messages created at or after it (for polling)
   *         schema: { type: string, format: date-time }
   *     responses:
   *       200:
   *         description: Conversation and messages
   *       404:
   *         description: Conversation not found
   */
  async getMessages(req, res) {
    try {
      const data = await liveChatService.getConversationMessages(
        req.params.conversationId, req.user.id, req.user.isAdmin || false, parseAfter(req.query.after)
      );
      return res.json(createApiResponse(true, 'Messages retrieved successfully', data));
    } catch (error) {
      return handleError(res, error, 'getMessages', 'LIVE_CHAT_MESSAGES_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/conversations/{conversationId}/messages:
   *   post:
   *     summary: Send a message to the customer as a human agent
   *     description: Takes over the conversation if it is not already assigned to this staff member, so the AI stops replying.
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: conversationId
   *         required: true
   *         schema: { type: string }
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [content]
   *             properties:
   *               content: { type: string, maxLength: 5000, example: "Hi, I'm Sarah. How can I help?" }
   *               agentName: { type: string, maxLength: 100, example: Sarah }
   *     responses:
   *       201:
   *         description: Message sent
   *       400:
   *         description: Empty message or conversation already ended
   */
  async sendMessage(req, res) {
    try {
      const { content, agentName } = req.body || {};
      const message = await liveChatService.sendAgentMessage(
        req.params.conversationId, req.user.id, req.user.isAdmin || false, content, agentName
      );
      return res.status(HTTP_STATUS.CREATED).json(createApiResponse(true, 'Message sent successfully', { message }));
    } catch (error) {
      return handleError(res, error, 'sendMessage', 'LIVE_CHAT_SEND_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/conversations/{conversationId}/accept:
   *   post:
   *     summary: Take over a conversation (AI stops replying)
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: conversationId
   *         required: true
   *         schema: { type: string }
   *     requestBody:
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             properties:
   *               agentName: { type: string, maxLength: 100, example: Sarah }
   *     responses:
   *       200:
   *         description: Conversation accepted
   */
  async accept(req, res) {
    try {
      const conversation = await liveChatService.acceptConversation(
        req.params.conversationId, req.user.id, req.user.isAdmin || false, req.body?.agentName
      );
      return res.json(createApiResponse(true, 'Conversation accepted', { conversation }));
    } catch (error) {
      return handleError(res, error, 'accept', 'LIVE_CHAT_ACCEPT_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/conversations/{conversationId}/release:
   *   post:
   *     summary: Hand the conversation back to the AI
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: conversationId
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Conversation handed back to the AI
   */
  async release(req, res) {
    try {
      const conversation = await liveChatService.releaseConversation(
        req.params.conversationId, req.user.id, req.user.isAdmin || false
      );
      return res.json(createApiResponse(true, 'Conversation handed back to AI', { conversation }));
    } catch (error) {
      return handleError(res, error, 'release', 'LIVE_CHAT_RELEASE_ERROR');
    }
  }

  /**
   * @swagger
   * /api/v1/live-chat/conversations/{conversationId}/end:
   *   post:
   *     summary: End the conversation
   *     tags: [LiveChat]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: conversationId
   *         required: true
   *         schema: { type: string }
   *     responses:
   *       200:
   *         description: Conversation ended
   */
  async end(req, res) {
    try {
      const result = await liveChatService.endConversation(
        req.params.conversationId, req.user.id, req.user.isAdmin || false
      );
      return res.json(createApiResponse(true, 'Conversation ended', {
        conversationId: req.params.conversationId,
        endedAt: result?.endedAt || null,
      }));
    } catch (error) {
      return handleError(res, error, 'end', 'LIVE_CHAT_END_ERROR');
    }
  }
}

module.exports = new LiveChatController();
