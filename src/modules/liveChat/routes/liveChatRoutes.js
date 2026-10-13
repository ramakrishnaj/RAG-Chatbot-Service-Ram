/**
 * Live Chat Routes
 * Staff endpoints for human agent handoff
 */

const express = require('express');
const liveChatController = require('../controllers/liveChatController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');

const router = express.Router();

router.use(validateApiKey);

router.get('/chatbots', liveChatController.getChatbots.bind(liveChatController));
router.get('/chatbots/:chatbotId/conversations', liveChatController.getConversations.bind(liveChatController));

router.get('/conversations/:conversationId/messages', liveChatController.getMessages.bind(liveChatController));
router.post('/conversations/:conversationId/messages', liveChatController.sendMessage.bind(liveChatController));
router.post('/conversations/:conversationId/accept', liveChatController.accept.bind(liveChatController));
router.post('/conversations/:conversationId/release', liveChatController.release.bind(liveChatController));
router.post('/conversations/:conversationId/end', liveChatController.end.bind(liveChatController));

module.exports = router;
