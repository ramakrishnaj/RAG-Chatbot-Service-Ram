/**
 * Webhook Controller
 * Handles HTTP requests for webhook configuration management
 */

const webhookService = require('../services/webhookService');
const webhookDeliveryService = require('../services/webhookDeliveryService');
const {
  createWebhookConfigSchema,
  updateWebhookConfigSchema,
  toggleWebhookSchema,
  testWebhookSchema,
} = require('../validators/webhookValidator');
const logger = require('../../../utils/logger');
const { ApiError } = require('../../../utils/errors');

class WebhookController {
  /**
   * Create webhook configuration
   * POST /api/v1/webhooks/config
   */
  async createConfig(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      
      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      // Validate request body
      const { error, value } = createWebhookConfigSchema.validate(req.body);
      if (error) {
        throw new ApiError(error.details[0].message, 400, 'VALIDATION_ERROR');
      }

      const { chatbotId, ...configData } = value;

      const webhookConfig = await webhookService.createWebhookConfig(
        chatbotId,
        userId,
        configData,
        isAdmin
      );

      res.status(201).json({
        success: true,
        message: 'Webhook configuration created successfully',
        data: { webhookConfig },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in createConfig:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to create webhook configuration',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get webhook configuration by chatbot ID
   * GET /api/v1/webhooks/config/:chatbotId
   */
  async getConfig(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      const webhookConfig = await webhookService.getWebhookConfig(chatbotId, userId, isAdmin);

      if (!webhookConfig) {
        return res.status(404).json({
          success: false,
          message: 'Webhook configuration not found',
          code: 'WEBHOOK_CONFIG_NOT_FOUND',
          timestamp: new Date().toISOString(),
        });
      }

      res.status(200).json({
        success: true,
        message: 'Webhook configuration retrieved successfully',
        data: { webhookConfig },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in getConfig:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to retrieve webhook configuration',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Update webhook configuration
   * PUT /api/v1/webhooks/config/:chatbotId
   */
  async updateConfig(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      // Validate request body
      const { error, value } = updateWebhookConfigSchema.validate(req.body);
      if (error) {
        throw new ApiError(error.details[0].message, 400, 'VALIDATION_ERROR');
      }

      const webhookConfig = await webhookService.updateWebhookConfig(
        chatbotId,
        userId,
        value,
        isAdmin
      );

      res.status(200).json({
        success: true,
        message: 'Webhook configuration updated successfully',
        data: { webhookConfig },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in updateConfig:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to update webhook configuration',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Toggle webhook enabled status
   * PATCH /api/v1/webhooks/config/:chatbotId/toggle
   */
  async toggleConfig(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      // Validate request body
      const { error, value } = toggleWebhookSchema.validate(req.body);
      if (error) {
        throw new ApiError(error.details[0].message, 400, 'VALIDATION_ERROR');
      }

      const webhookConfig = await webhookService.toggleWebhook(
        chatbotId,
        userId,
        value.enabled,
        isAdmin
      );

      res.status(200).json({
        success: true,
        message: `Webhook ${value.enabled ? 'enabled' : 'disabled'} successfully`,
        data: { webhookConfig },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in toggleConfig:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to toggle webhook',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Delete webhook configuration
   * DELETE /api/v1/webhooks/config/:chatbotId
   */
  async deleteConfig(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      const result = await webhookService.deleteWebhookConfig(chatbotId, userId, isAdmin);

      res.status(200).json({
        success: true,
        message: result.message,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in deleteConfig:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to delete webhook configuration',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Test webhook delivery
   * POST /api/v1/webhooks/test/:chatbotId
   */
  async testWebhook(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      // Validate request body
      const { error, value } = testWebhookSchema.validate(req.body);
      if (error) {
        throw new ApiError(error.details[0].message, 400, 'VALIDATION_ERROR');
      }

      const result = await webhookDeliveryService.testWebhook(
        chatbotId,
        userId,
        value.testPayload,
        isAdmin
      );

      res.status(200).json({
        success: result.success,
        message: result.message,
        data: result.details,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in testWebhook:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to test webhook',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get webhook delivery history
   * GET /api/v1/webhooks/deliveries/:chatbotId
   */
  async getDeliveryHistory(req, res) {
    try {
      const userId = req.user?.id || req.headers['x-user-id'];
      const isAdmin = req.user?.isAdmin || false;
      const { chatbotId } = req.params;

      if (!userId) {
        throw new ApiError('User ID is required', 401, 'UNAUTHORIZED');
      }

      const options = {
        page: req.query.page,
        limit: req.query.limit,
        event: req.query.event,
        status: req.query.status,
      };

      const result = await webhookDeliveryService.getDeliveryHistory(
        chatbotId,
        userId,
        options,
        isAdmin
      );

      res.status(200).json({
        success: true,
        message: 'Webhook delivery history retrieved successfully',
        data: result,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Error in getDeliveryHistory:', error);
      
      const statusCode = error.statusCode || 500;
      res.status(statusCode).json({
        success: false,
        message: error.message || 'Failed to retrieve delivery history',
        code: error.code || 'INTERNAL_SERVER_ERROR',
        timestamp: new Date().toISOString(),
      });
    }
  }
}

module.exports = new WebhookController();
