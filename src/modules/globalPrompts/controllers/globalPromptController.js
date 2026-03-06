/**
 * Global Prompt Controller
 * HTTP request handlers for global prompt management
 */

const globalPromptService = require('../services/globalPromptService');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const logger = require('../../../utils/logger');

class GlobalPromptController {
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
   *         description: Global prompt created
   *       400:
   *         description: Validation error
   */
  async createGlobalPrompt(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;

      const prompt = await globalPromptService.createGlobalPrompt(userId, req.body, isAdmin);
      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(true, 'Global prompt created successfully', { globalPrompt: prompt })
      );
    } catch (error) {
      logger.error('Error in createGlobalPrompt:', error);
      const status = error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return res.status(status).json(
        createErrorResponse(error.message || MESSAGES.INTERNAL_ERROR, 'GLOBAL_PROMPT_CREATE_ERROR')
      );
    }
  }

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
   *         schema:
   *           type: integer
   *           default: 1
   *       - in: query
   *         name: limit
   *         schema:
   *           type: integer
   *           default: 50
   *       - in: query
   *         name: search
   *         schema:
   *           type: string
   *       - in: query
   *         name: isActive
   *         schema:
   *           type: boolean
   *     responses:
   *       200:
   *         description: Global prompts retrieved
   */
  async listGlobalPrompts(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const result = await globalPromptService.listGlobalPrompts(userId, req.query, isAdmin);
      return res.json(createApiResponse(true, 'Global prompts retrieved successfully', result));
    } catch (error) {
      logger.error('Error in listGlobalPrompts:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'GLOBAL_PROMPT_LIST_ERROR')
      );
    }
  }

  /**
   * @swagger
   * /api/v1/global-prompts/{id}:
   *   get:
   *     summary: Get a global prompt
   *     tags: [GlobalPrompts]
   *     security:
   *       - ApiKeyAuth: []
   *       - UserIdAuth: []
   *     parameters:
   *       - in: path
   *         name: id
   *         required: true
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Global prompt retrieved
   *       404:
   *         description: Not found
   */
  async getGlobalPrompt(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const promptId = req.params.id;

      const prompt = await globalPromptService.getGlobalPromptById(promptId, userId, isAdmin);
      if (!prompt) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Global prompt not found', 'GLOBAL_PROMPT_NOT_FOUND')
        );
      }

      return res.json(createApiResponse(true, 'Global prompt retrieved successfully', { globalPrompt: prompt }));
    } catch (error) {
      logger.error('Error in getGlobalPrompt:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'GLOBAL_PROMPT_GET_ERROR')
      );
    }
  }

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
   *         schema:
   *           type: string
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             $ref: '#/components/schemas/GlobalPromptUpdateRequest'
   *     responses:
   *       200:
   *         description: Global prompt updated
   *       404:
   *         description: Not found
   */
  async updateGlobalPrompt(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const promptId = req.params.id;

      const updated = await globalPromptService.updateGlobalPrompt(promptId, userId, req.body, isAdmin);
      if (!updated) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Global prompt not found', 'GLOBAL_PROMPT_NOT_FOUND')
        );
      }

      return res.json(createApiResponse(true, 'Global prompt updated successfully', { globalPrompt: updated }));
    } catch (error) {
      logger.error('Error in updateGlobalPrompt:', error);
      const status = error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return res.status(status).json(
        createErrorResponse(error.message || MESSAGES.INTERNAL_ERROR, 'GLOBAL_PROMPT_UPDATE_ERROR')
      );
    }
  }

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
   *         schema:
   *           type: string
   *     responses:
   *       200:
   *         description: Deleted
   *       404:
   *         description: Not found
   */
  async deleteGlobalPrompt(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const promptId = req.params.id;

      const deleted = await globalPromptService.deleteGlobalPrompt(promptId, userId, isAdmin);
      if (!deleted) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Global prompt not found', 'GLOBAL_PROMPT_NOT_FOUND')
        );
      }

      return res.json(createApiResponse(true, 'Global prompt deleted successfully'));
    } catch (error) {
      logger.error('Error in deleteGlobalPrompt:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_ERROR, 'GLOBAL_PROMPT_DELETE_ERROR')
      );
    }
  }
}

module.exports = new GlobalPromptController();

