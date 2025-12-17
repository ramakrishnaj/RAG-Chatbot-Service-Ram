/**
 * Chatbot Routes
 * Express routes for chatbot management endpoints
 */

const express = require('express');
const chatbotController = require('../controllers/chatbotController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const {
  validateCreateChatbot,
  validateUpdateChatbot,
  validatePublishChatbot,
  validateListChatbots,
} = require('../../../gateway/validators/chatbotValidator');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

// Chatbot CRUD routes
router.post('/', 
  validateCreateChatbot, 
  chatbotController.createChatbot
);

router.get('/', 
  validateListChatbots, 
  chatbotController.listChatbots
);

router.get('/:id', 
  chatbotController.getChatbot
);

router.put('/:id', 
  validateUpdateChatbot, 
  chatbotController.updateChatbot
);

router.patch('/:id', 
  chatbotController.patchChatbot
);

router.delete('/:id', 
  chatbotController.deleteChatbot
);

// Chatbot management routes
router.post('/:id/publish', 
  validatePublishChatbot, 
  chatbotController.publishChatbot
);

router.get('/:id/embed-code', 
  chatbotController.getEmbedCode
);

router.get('/:id/conversations', 
  chatbotController.getChatbotConversations
);

module.exports = router;
