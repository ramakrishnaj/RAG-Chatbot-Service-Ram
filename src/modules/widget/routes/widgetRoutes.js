/**
 * Widget Routes
 * Public API endpoints for chatbot widget integration
 */

const express = require('express');
const router = express.Router();
const widgetController = require('../controllers/widgetController');
const rateLimiter = require('../../../gateway/middleware/rateLimiter');

// Apply rate limiting to widget endpoints
router.use(rateLimiter.widgetRateLimiter);

/**
 * Get chatbot configuration for widget
 * GET /api/v1/widget/:chatbotId/config
 */
router.get('/:chatbotId/config', widgetController.getConfig);

/**
 * Initialize chat session
 * POST /api/v1/widget/:chatbotId/chat/init
 */
router.post('/:chatbotId/chat/init', widgetController.initializeChat);

/**
 * Process chat message
 * POST /api/v1/widget/:chatbotId/chat/message
 */
router.post('/:chatbotId/chat/message', widgetController.processMessage);

/**
 * Get conversation history (for resuming conversations)
 * POST /api/v1/widget/:chatbotId/chat/history
 */
router.post('/:chatbotId/chat/history', widgetController.getConversationHistory);

/**
 * End conversation
 * POST /api/v1/widget/:chatbotId/chat/:conversationId/end
 */
router.post('/:chatbotId/chat/:conversationId/end', widgetController.endConversation);

/**
 * Poll for human agent replies and handoff status
 * GET /api/v1/widget/:chatbotId/chat/:conversationId/updates?sessionId=&after=
 */
router.get('/:chatbotId/chat/:conversationId/updates', widgetController.getUpdates);

module.exports = router;
