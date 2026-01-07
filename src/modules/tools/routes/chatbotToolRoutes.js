/**
 * Chatbot-Tool Routes
 * Express routes for chatbot-tool integration endpoints
 */

const express = require('express');
const toolController = require('../controllers/toolController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const toolValidator = require('../../../gateway/validators/toolValidator');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: Chatbot Tools
 *   description: Chatbot-tool integration management
 */

/**
 * Attach tool to chatbot
 * POST /api/v1/chatbots/:chatbotId/tools/attach
 */
router.post('/:chatbotId/tools/attach',
  toolValidator.validateChatbotId,
  toolValidator.validateAttachTool,
  toolController.attachTool
);

/**
 * Get chatbot's tools
 * GET /api/v1/chatbots/:chatbotId/tools
 */
router.get('/:chatbotId/tools',
  toolValidator.validateChatbotId,
  toolController.getChatbotTools
);

/**
 * Update tool attachment configuration
 * PUT /api/v1/chatbots/:chatbotId/tools/:toolId
 */
router.put('/:chatbotId/tools/:toolId',
  toolValidator.validateChatbotId,
  toolValidator.validateToolId,
  toolController.updateToolAttachment
);

/**
 * Detach tool from chatbot
 * DELETE /api/v1/chatbots/:chatbotId/tools/:toolId
 */
router.delete('/:chatbotId/tools/:toolId',
  toolValidator.validateChatbotId,
  toolValidator.validateToolId,
  toolController.detachTool
);

module.exports = router;
