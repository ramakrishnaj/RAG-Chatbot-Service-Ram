/**
 * Webhook Service
 * Business logic for webhook configuration management
 */

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');
const { ApiError } = require('../../../utils/errors');

class WebhookService {
  constructor() {
    this.prisma = null;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    this.prisma = prismaManager.getClient();
  }

  /**
   * Create webhook configuration for a chatbot
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {Object} configData - Webhook configuration data
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Object} - Created webhook configuration
   */
  async createWebhookConfig(chatbotId, userId, configData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can configure webhooks for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
        select: { id: true, userId: true },
      });

      if (!chatbot) {
        throw new ApiError('Chatbot not found', 404, 'CHATBOT_NOT_FOUND');
      }

      // Check if webhook config already exists
      const existingConfig = await this.prisma.webhookConfig.findUnique({
        where: { chatbotId },
      });

      if (existingConfig) {
        throw new ApiError('Webhook configuration already exists for this chatbot', 400, 'WEBHOOK_CONFIG_EXISTS');
      }

      // Internal retry configuration (not exposed to users)
      const retryConfig = {
        enabled: true,
        maxRetries: 3,
        backoffMs: 1000,
      };

      // Create webhook configuration
      const webhookConfig = await this.prisma.webhookConfig.create({
        data: {
          chatbotId,
          enabled: configData.enabled ?? true,
          url: configData.url,
          method: 'POST', // Always POST (industry standard)
          events: JSON.stringify(configData.events || ['conversation.ended']),
          headers: JSON.stringify(configData.headers || {}),
          retryConfig: JSON.stringify(retryConfig),
          isActive: true,
        },
      });

      logger.info('Webhook configuration created', {
        webhookConfigId: webhookConfig.id,
        chatbotId,
        userId,
      });

      return this._formatWebhookConfig(webhookConfig);
    } catch (error) {
      logger.error('Error creating webhook configuration:', error);
      throw error;
    }
  }

  /**
   * Get webhook configuration for a chatbot
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Object|null} - Webhook configuration or null
   */
  async getWebhookConfig(chatbotId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can access webhooks for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
        select: { id: true, userId: true },
      });

      if (!chatbot) {
        throw new ApiError('Chatbot not found', 404, 'CHATBOT_NOT_FOUND');
      }

      const webhookConfig = await this.prisma.webhookConfig.findUnique({
        where: { chatbotId },
      });

      return webhookConfig ? this._formatWebhookConfig(webhookConfig) : null;
    } catch (error) {
      logger.error('Error getting webhook configuration:', error);
      throw error;
    }
  }

  /**
   * Update webhook configuration
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {Object} updateData - Updated webhook configuration data
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Object} - Updated webhook configuration
   */
  async updateWebhookConfig(chatbotId, userId, updateData, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can update webhooks for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
        select: { id: true, userId: true },
      });

      if (!chatbot) {
        throw new ApiError('Chatbot not found', 404, 'CHATBOT_NOT_FOUND');
      }

      // Check if config exists
      const existingConfig = await this.prisma.webhookConfig.findUnique({
        where: { chatbotId },
      });

      if (!existingConfig) {
        throw new ApiError('Webhook configuration not found', 404, 'WEBHOOK_CONFIG_NOT_FOUND');
      }

      // Prepare update data (simplified)
      const updatePayload = {};
      if (updateData.enabled !== undefined) updatePayload.enabled = updateData.enabled;
      if (updateData.url) updatePayload.url = updateData.url;
      if (updateData.events) updatePayload.events = JSON.stringify(updateData.events);
      if (updateData.headers !== undefined) updatePayload.headers = JSON.stringify(updateData.headers);

      // Update webhook configuration
      const webhookConfig = await this.prisma.webhookConfig.update({
        where: { chatbotId },
        data: updatePayload,
      });

      logger.info('Webhook configuration updated', {
        webhookConfigId: webhookConfig.id,
        chatbotId,
        userId,
      });

      return this._formatWebhookConfig(webhookConfig);
    } catch (error) {
      logger.error('Error updating webhook configuration:', error);
      throw error;
    }
  }

  /**
   * Delete webhook configuration
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Object} - Deletion result
   */
  async deleteWebhookConfig(chatbotId, userId, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Build chatbot where clause - admins can delete webhooks for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await this.prisma.chatbot.findFirst({
        where: chatbotWhere,
        select: { id: true, userId: true },
      });

      if (!chatbot) {
        throw new ApiError('Chatbot not found', 404, 'CHATBOT_NOT_FOUND');
      }

      // Check if config exists
      const existingConfig = await this.prisma.webhookConfig.findUnique({
        where: { chatbotId },
      });

      if (!existingConfig) {
        throw new ApiError('Webhook configuration not found', 404, 'WEBHOOK_CONFIG_NOT_FOUND');
      }

      // Delete webhook configuration
      await this.prisma.webhookConfig.delete({
        where: { chatbotId },
      });

      logger.info('Webhook configuration deleted', {
        webhookConfigId: existingConfig.id,
        chatbotId,
        userId,
      });

      return {
        success: true,
        message: 'Webhook configuration deleted successfully',
      };
    } catch (error) {
      logger.error('Error deleting webhook configuration:', error);
      throw error;
    }
  }

  /**
   * Toggle webhook enabled status
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {boolean} enabled - Whether to enable or disable
   * @returns {Object} - Updated webhook configuration
   */
  async toggleWebhook(chatbotId, userId, enabled, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();
      return await this.updateWebhookConfig(chatbotId, userId, { enabled }, isAdmin);

      return await this.updateWebhookConfig(chatbotId, userId, { enabled });
    } catch (error) {
      logger.error('Error toggling webhook:', error);
      throw error;
    }
  }

  /**
   * Get webhook configuration by chatbot ID (internal use, no auth check)
   * @param {string} chatbotId - The chatbot ID
   * @returns {Object|null} - Webhook configuration or null
   */
  async getWebhookConfigInternal(chatbotId) {
    try {
      if (!this.prisma) await this.initialize();

      const webhookConfig = await this.prisma.webhookConfig.findUnique({
        where: { chatbotId },
      });

      return webhookConfig ? this._formatWebhookConfig(webhookConfig) : null;
    } catch (error) {
      logger.error('Error getting webhook configuration (internal):', error);
      throw error;
    }
  }

  /**
   * Format webhook configuration (parse JSON fields)
   * Simplified - only expose what users need to see
   * @private
   */
  _formatWebhookConfig(config) {
    return {
      id: config.id,
      chatbotId: config.chatbotId,
      enabled: config.enabled,
      url: config.url,
      events: typeof config.events === 'string' ? JSON.parse(config.events) : config.events,
      headers: typeof config.headers === 'string' ? JSON.parse(config.headers) : config.headers,
      lastUsedAt: config.lastUsedAt,
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  }
}

module.exports = new WebhookService();
