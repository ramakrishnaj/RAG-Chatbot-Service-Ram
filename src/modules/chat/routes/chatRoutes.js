/**
 * Chat Routes
 * API routes for chat functionality
 */

const express = require('express');
const chatController = require('../controllers/chatController');
const chatValidator = require('../../../gateway/validators/chatValidator');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');

const router = express.Router();

// Apply API key validation to all chat routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: Chat
 *   description: Chat conversation management
 */

/**
 * Initialize chat session
 */
router.post('/init', 
  chatValidator.validateChatInit,
  chatController.initializeChat
);

/**
 * Send message in conversation
 */
router.post('/message',
  chatValidator.validateSendMessage,
  chatController.sendMessage
);

/**
 * Get conversation history
 */
router.get('/conversation/:conversationId',
  chatValidator.validateConversationId,
  chatController.getConversationHistory
);

/**
 * End conversation
 */
router.post('/conversation/:conversationId/end',
  chatValidator.validateConversationId,
  chatController.endConversation
);


module.exports = router;
