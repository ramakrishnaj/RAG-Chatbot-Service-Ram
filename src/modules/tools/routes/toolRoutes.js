/**
 * Tool Routes
 * Express routes for tool management endpoints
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
 *   name: Tools
 *   description: Tool management and execution
 */

/**
 * Create a new tool
 * POST /api/v1/tools
 */
router.post('/',
  toolValidator.validateCreateTool,
  toolController.createTool
);

/**
 * Get user's tools
 * GET /api/v1/tools
 */
router.get('/',
  toolValidator.validateGetTools,
  toolController.getTools
);


/**
 * Get specific tool
 * GET /api/v1/tools/:toolId
 */
router.get('/:toolId',
  toolValidator.validateToolId,
  toolController.getTool
);

/**
 * Update tool
 * PUT /api/v1/tools/:toolId
 */
router.put('/:toolId',
  toolValidator.validateToolId,
  toolValidator.validateUpdateTool,
  toolController.updateTool
);

/**
 * Delete tool
 * DELETE /api/v1/tools/:toolId
 */
router.delete('/:toolId',
  toolValidator.validateToolId,
  toolController.deleteTool
);

/**
 * Test tool execution
 * POST /api/v1/tools/:toolId/test
 */
router.post('/:toolId/test',
  toolValidator.validateToolId,
  toolValidator.validateTestTool,
  toolController.testTool
);

module.exports = router;
