/**
 * Extraction Routes
 * Express routes for extraction config management endpoints
 */

const express = require('express');
const extractionController = require('../controllers/extractionController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const extractionValidator = require('../validators/extractionValidator');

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
 * Create a new extraction config
 * POST /api/v1/extraction/configs
 */
router.post('/configs',
  extractionValidator.validateCreateExtractionConfig,
  extractionController.createExtractionConfig
);

/**
 * Get user's extraction configs
 * GET /api/v1/extraction/configs
 */
router.get('/configs',
  extractionValidator.validateQueryParams,
  extractionController.getExtractionConfigs
);

/**
 * Get specific extraction config
 * GET /api/v1/extraction/configs/:configId
 */
router.get('/configs/:configId',
  extractionController.getExtractionConfig
);

/**
 * Update extraction config
 * PUT /api/v1/extraction/configs/:configId
 */
router.put('/configs/:configId',
  extractionValidator.validateUpdateExtractionConfig,
  extractionController.updateExtractionConfig
);

/**
 * Delete extraction config
 * DELETE /api/v1/extraction/configs/:configId
 */
router.delete('/configs/:configId',
  extractionController.deleteExtractionConfig
);

/**
 * Duplicate an extraction config
 * POST /api/v1/extraction/configs/:configId/duplicate
 */
router.post('/configs/:configId/duplicate',
  extractionValidator.validateDuplicateConfig,
  extractionController.duplicateExtractionConfig
);

/**
 * Attach extraction config to chatbot
 * POST /api/v1/extraction/configs/:configId/attach
 */
router.post('/configs/:configId/attach',
  extractionValidator.validateAttachConfig,
  extractionController.attachConfig
);

/**
 * Detach extraction config from chatbot
 * DELETE /api/v1/extraction/configs/:configId/detach
 */
router.delete('/configs/:configId/detach',
  extractionValidator.validateDetachConfig,
  extractionController.detachConfig
);

/**
 * Get analysis for a conversation
 * GET /api/v1/extraction/analysis/:conversationId
 */
router.get('/analysis/:conversationId',
  extractionController.getConversationAnalysis
);

/**
 * Rerun analysis for a conversation
 * POST /api/v1/extraction/analysis/:conversationId/rerun
 */
router.post('/analysis/:conversationId/rerun',
  extractionController.rerunAnalysis
);

module.exports = router;
