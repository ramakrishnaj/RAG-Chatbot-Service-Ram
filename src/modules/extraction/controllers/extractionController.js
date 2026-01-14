/**
 * Extraction Controller
 * HTTP request handlers for extraction config management endpoints
 */

const extractionService = require('../services/extractionService');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');
const logger = require('../../../utils/logger');

class ExtractionController {
  /**
   * Create a new extraction config
   * POST /api/v1/extraction/configs
   */
  async createExtractionConfig(req, res) {
    try {
      const userId = req.user.id;
      const configData = req.body;

      logger.info('Creating extraction config', { userId, configName: configData.name });

      const config = await extractionService.createExtractionConfig(userId, configData);

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(config, 'Extraction config created successfully')
      );
    } catch (error) {
      logger.error('Error in createExtractionConfig controller:', error);

      if (error.message.includes('already exists')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_ALREADY_EXISTS')
        );
      }

      if (error.message.includes('must be')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'VALIDATION_ERROR')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIG_CREATE_ERROR')
      );
    }
  }

  /**
   * Get user's extraction configs
   * GET /api/v1/extraction/configs
   */
  async getExtractionConfigs(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const {
        page = 1,
        limit = 20,
        search,
        includePublic,
      } = req.query;

      logger.info('Listing extraction configs', {
        userId,
        isAdmin,
        includePublic,
      });

      // Validator already converts includePublic to boolean, use it directly
      // If validator didn't run or value is missing, default to true
      const includePublicBool = includePublic !== undefined ? includePublic : true;

      const options = {
        page: parseInt(page),
        limit: parseInt(limit),
        search,
        includePublic: includePublicBool,
      };

      const result = await extractionService.getUserExtractionConfigs(userId, options, isAdmin);

      return res.json(
        createApiResponse(result, 'Extraction configs retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getExtractionConfigs controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIGS_FETCH_ERROR')
      );
    }
  }

  /**
   * Get specific extraction config
   * GET /api/v1/extraction/configs/:configId
   */
  async getExtractionConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;

      logger.info('Getting extraction config', {
        userId,
        isAdmin,
        configId,
      });

      const config = await extractionService.getExtractionConfigById(configId, userId, isAdmin);

      return res.json(
        createApiResponse(config, 'Extraction config retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getExtractionConfig controller:', error);

      if (error.message.includes('not found') || error.message.includes('Access denied')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_NOT_FOUND')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIG_FETCH_ERROR')
      );
    }
  }

  /**
   * Update extraction config
   * PUT /api/v1/extraction/configs/:configId
   */
  async updateExtractionConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;
      const updateData = req.body;

      logger.info('Updating extraction config', {
        userId,
        isAdmin,
        configId,
      });

      const config = await extractionService.updateExtractionConfig(
        configId,
        userId,
        updateData,
        isAdmin
      );

      return res.json(
        createApiResponse(config, 'Extraction config updated successfully')
      );
    } catch (error) {
      logger.error('Error in updateExtractionConfig controller:', error);

      if (error.message.includes('not found') || error.message.includes('Access denied')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_NOT_FOUND')
        );
      }

      if (error.message.includes('already exists') || error.message.includes('must be')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'VALIDATION_ERROR')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIG_UPDATE_ERROR')
      );
    }
  }

  /**
   * Delete extraction config
   * DELETE /api/v1/extraction/configs/:configId
   */
  async deleteExtractionConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;

      logger.info('Deleting extraction config', {
        userId,
        isAdmin,
        configId,
      });

      const result = await extractionService.deleteExtractionConfig(configId, userId, isAdmin);

      return res.json(
        createApiResponse(result, 'Extraction config deleted successfully')
      );
    } catch (error) {
      logger.error('Error in deleteExtractionConfig controller:', error);

      if (error.message.includes('not found') || error.message.includes('Access denied')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_NOT_FOUND')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIG_DELETE_ERROR')
      );
    }
  }

  /**
   * Duplicate an extraction config
   * POST /api/v1/extraction/configs/:configId/duplicate
   */
  async duplicateExtractionConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;
      const { name, displayName, description } = req.body;

      logger.info('Duplicating extraction config', {
        userId,
        isAdmin,
        sourceConfigId: configId,
        newName: name,
      });

      const duplicatedConfig = await extractionService.duplicateExtractionConfig(
        configId,
        userId,
        { name, displayName, description },
        isAdmin
      );

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(duplicatedConfig, 'Extraction config duplicated successfully')
      );
    } catch (error) {
      logger.error('Error in duplicateExtractionConfig controller:', error);

      if (error.message.includes('not found') || error.message.includes('Access denied')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_NOT_FOUND')
        );
      }

      if (error.message.includes('already exists')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'EXTRACTION_CONFIG_ALREADY_EXISTS')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIG_DUPLICATE_ERROR')
      );
    }
  }

  /**
   * Attach extraction config to chatbot
   * POST /api/v1/extraction/configs/:configId/attach
   */
  async attachConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;
      const { chatbotId, isEnabled } = req.body;

      logger.info('Attaching extraction config to chatbot', {
        userId,
        isAdmin,
        configId,
        chatbotId,
      });

      const chatbotExtractionConfig = await extractionService.attachConfigToChatbot(
        chatbotId,
        configId,
        userId,
        { isEnabled },
        isAdmin
      );

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(chatbotExtractionConfig, 'Extraction config attached successfully')
      );
    } catch (error) {
      logger.error('Error in attachConfig controller:', error);

      if (error.message.includes('not found') || 
          error.message.includes('already attached') ||
          error.message.includes('already has an extraction config')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'ATTACHMENT_ERROR')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'ATTACHMENT_ERROR')
      );
    }
  }

  /**
   * Detach extraction config from chatbot
   * DELETE /api/v1/extraction/configs/:configId/detach
   */
  async detachConfig(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { configId } = req.params;
      const { chatbotId } = req.body;

      logger.info('Detaching extraction config from chatbot', {
        userId,
        isAdmin,
        configId,
        chatbotId,
      });

      const result = await extractionService.detachConfigFromChatbot(
        chatbotId,
        configId,
        userId,
        isAdmin
      );

      return res.json(
        createApiResponse(result, 'Extraction config detached successfully')
      );
    } catch (error) {
      logger.error('Error in detachConfig controller:', error);

      if (error.message.includes('not found') || error.message.includes('not attached')) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(error.message, 'DETACHMENT_ERROR')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'DETACHMENT_ERROR')
      );
    }
  }

  /**
   * Get extraction configs attached to a chatbot
   * GET /api/v1/chatbots/:chatbotId/extraction-configs
   */
  async getChatbotExtractionConfigs(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { chatbotId } = req.params;

      logger.info('Getting chatbot extraction configs', {
        userId,
        isAdmin,
        chatbotId,
      });

      const configs = await extractionService.getChatbotExtractionConfigs(
        chatbotId,
        userId,
        isAdmin
      );

      return res.json(
        createApiResponse(configs, 'Chatbot extraction configs retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getChatbotExtractionConfigs controller:', error);

      if (error.message.includes('not found')) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(error.message, 'CHATBOT_NOT_FOUND')
        );
      }

      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'EXTRACTION_CONFIGS_FETCH_ERROR')
      );
    }
  }

  /**
   * Get analysis for a conversation
   * GET /api/v1/extraction/analysis/:conversationId
   */
  async getConversationAnalysis(req, res) {
    try {
      const { conversationId } = req.params;

      logger.info('Getting conversation analysis', { conversationId });

      const analysis = await extractionService.getConversationAnalysis(conversationId);

      if (!analysis) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Analysis not found for this conversation', 'ANALYSIS_NOT_FOUND')
        );
      }

      return res.json(
        createApiResponse(analysis, 'Analysis retrieved successfully')
      );
    } catch (error) {
      logger.error('Error in getConversationAnalysis controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'ANALYSIS_FETCH_ERROR')
      );
    }
  }

  /**
   * Rerun analysis for a conversation
   * POST /api/v1/extraction/analysis/:conversationId/rerun
   */
  async rerunAnalysis(req, res) {
    try {
      const { conversationId } = req.params;

      logger.info('Rerunning conversation analysis', { conversationId });

      const analysis = await extractionService.rerunAnalysis(conversationId);

      if (!analysis) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Could not rerun analysis. Check if conversation has messages and extraction config is enabled.', 'ANALYSIS_RERUN_FAILED')
        );
      }

      return res.json(
        createApiResponse(analysis, 'Analysis rerun successfully')
      );
    } catch (error) {
      logger.error('Error in rerunAnalysis controller:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(error.message || MESSAGES.INTERNAL_SERVER_ERROR, 'ANALYSIS_RERUN_ERROR')
      );
    }
  }
}

module.exports = new ExtractionController();
