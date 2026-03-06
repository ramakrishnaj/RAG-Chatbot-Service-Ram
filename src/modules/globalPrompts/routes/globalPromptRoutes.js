/**
 * Global Prompt Routes
 * Express routes for global prompt management endpoints
 */

const express = require('express');
const globalPromptController = require('../controllers/globalPromptController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const {
  validateCreateGlobalPrompt,
  validateUpdateGlobalPrompt,
  validateListGlobalPrompts,
} = require('../../../gateway/validators/globalPromptValidator');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: GlobalPrompts
 *   description: Reusable system prompts attachable to one or more chatbots
 */

/**
 * @swagger
 * /api/v1/global-prompts:
 *   post:
 *     summary: Create a global prompt
 *     tags: [GlobalPrompts]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GlobalPromptCreateRequest'
 *     responses:
 *       201:
 *         description: Global prompt created successfully
 */
router.post('/', validateCreateGlobalPrompt, globalPromptController.createGlobalPrompt);

/**
 * @swagger
 * /api/v1/global-prompts:
 *   get:
 *     summary: List global prompts
 *     tags: [GlobalPrompts]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 50 }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *       - in: query
 *         name: isActive
 *         schema: { type: boolean }
 *     responses:
 *       200:
 *         description: Global prompts retrieved successfully
 */
router.get('/', validateListGlobalPrompts, globalPromptController.listGlobalPrompts);

/**
 * @swagger
 * /api/v1/global-prompts/{id}:
 *   get:
 *     summary: Get a global prompt by ID
 *     tags: [GlobalPrompts]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Global prompt retrieved successfully
 *       404:
 *         description: Global prompt not found
 */
router.get('/:id', globalPromptController.getGlobalPrompt);

/**
 * @swagger
 * /api/v1/global-prompts/{id}:
 *   put:
 *     summary: Update a global prompt
 *     tags: [GlobalPrompts]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GlobalPromptUpdateRequest'
 *     responses:
 *       200:
 *         description: Global prompt updated successfully
 *       404:
 *         description: Global prompt not found
 */
router.put('/:id', validateUpdateGlobalPrompt, globalPromptController.updateGlobalPrompt);

/**
 * @swagger
 * /api/v1/global-prompts/{id}:
 *   delete:
 *     summary: Delete a global prompt
 *     tags: [GlobalPrompts]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Global prompt deleted successfully
 *       404:
 *         description: Global prompt not found
 */
router.delete('/:id', globalPromptController.deleteGlobalPrompt);

module.exports = router;

