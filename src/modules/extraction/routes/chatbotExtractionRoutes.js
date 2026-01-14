/**
 * Chatbot-Extraction Config Routes
 * Express routes for chatbot-extraction config integration endpoints
 */

const express = require('express');
const extractionController = require('../controllers/extractionController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: Extraction
 *   description: Post-call data extraction configuration management
 */

/**
 * Get extraction configs attached to a chatbot
 * GET /api/v1/chatbots/:chatbotId/extraction-configs
 */
router.get('/:chatbotId/extraction-configs',
  extractionController.getChatbotExtractionConfigs
);

module.exports = router;
