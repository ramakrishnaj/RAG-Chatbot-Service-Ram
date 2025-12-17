/**
 * Knowledge Base Routes
 * API routes for linking documents to chatbots
 */

const express = require('express');
const knowledgeBaseController = require('../controllers/knowledgeBaseController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: Knowledge Base
 *   description: Link documents to chatbots for knowledge base
 */

/**
 * Link documents to chatbot's knowledge base
 * POST /api/v1/chatbots/:chatbotId/knowledge-base/link
 */
router.post('/:chatbotId/knowledge-base/link',
  knowledgeBaseController.linkDocuments
);

/**
 * Get chatbot's linked documents
 * GET /api/v1/chatbots/:chatbotId/knowledge-base
 */
router.get('/:chatbotId/knowledge-base',
  knowledgeBaseController.getChatbotKnowledgeBase
);

/**
 * Update document link settings
 * PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId
 */
router.put('/:chatbotId/knowledge-base/:linkId',
  knowledgeBaseController.updateDocumentLink
);

/**
 * Unlink documents from chatbot (bulk)
 * DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink
 */
router.delete('/:chatbotId/knowledge-base/unlink',
  knowledgeBaseController.unlinkDocuments
);

/**
 * Unlink single document from chatbot
 * DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId
 */
router.delete('/:chatbotId/knowledge-base/:documentId',
  knowledgeBaseController.unlinkSingleDocument
);

/**
 * Search within chatbot's knowledge base
 * POST /api/v1/chatbots/:chatbotId/knowledge-base/search
 */
router.post('/:chatbotId/knowledge-base/search',
  knowledgeBaseController.searchKnowledgeBase
);

module.exports = router;
