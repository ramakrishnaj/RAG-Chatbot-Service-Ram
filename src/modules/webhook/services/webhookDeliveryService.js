/**
 * Webhook Delivery Service
 * Handles sending webhooks and managing delivery logs
 */

const prismaManager = require('../../../config/prisma');
const logger = require('../../../utils/logger');
const { ApiError } = require('../../../utils/errors');
const webhookService = require('./webhookService');

class WebhookDeliveryService {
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
   * Send webhook for an event
   * @param {string} chatbotId - The chatbot ID
   * @param {string} event - The event type (e.g., 'conversation.ended')
   * @param {Object} payload - The event payload
   * @returns {Promise<Object>} - Delivery result
   */
  async sendWebhook(chatbotId, event, payload) {
    try {
      if (!this.prisma) await this.initialize();

      // Get webhook configuration
      const webhookConfig = await webhookService.getWebhookConfigInternal(chatbotId);

      if (!webhookConfig) {
        logger.debug('No webhook configuration found for chatbot', { chatbotId });
        return {
          success: false,
          reason: 'NO_WEBHOOK_CONFIG',
        };
      }

      if (!webhookConfig.enabled) {
        logger.debug('Webhook is disabled', { chatbotId, webhookConfigId: webhookConfig.id });
        return {
          success: false,
          reason: 'WEBHOOK_DISABLED',
        };
      }

      // Check if this event is subscribed
      if (!webhookConfig.events.includes(event)) {
        logger.debug('Event not subscribed in webhook configuration', {
          chatbotId,
          event,
          subscribedEvents: webhookConfig.events,
        });
        return {
          success: false,
          reason: 'EVENT_NOT_SUBSCRIBED',
        };
      }

      // Prepare webhook request (always POST with JSON body - industry standard)
      const { url, headers } = webhookConfig;
      const method = 'POST';
      const requestHeaders = { 
        ...headers, 
        'Content-Type': 'application/json',
        'User-Agent': 'RAG-Chatbot-Service/1.0' 
      };

      // Create delivery log
      const delivery = await this.prisma.webhookDelivery.create({
        data: {
          webhookConfigId: webhookConfig.id,
          chatbotId,
          conversationId: payload.conversationId || '',
          event,
          requestUrl: url,
          requestMethod: method,
          requestHeaders: JSON.stringify(requestHeaders),
          requestBody: JSON.stringify(payload),
          status: 'PENDING',
        },
      });

      // Internal retry config (not exposed to users)
      const retryConfig = {
        enabled: true,
        maxRetries: 3,
        backoffMs: 1000,
      };

      // Send webhook
      const deliveryResult = await this._executeWebhook(
        url,
        method,
        requestHeaders,
        payload,
        retryConfig
      );

      // Update delivery log
      await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          responseStatus: deliveryResult.status,
          responseBody: deliveryResult.body?.substring(0, 10000), // Limit to 10KB
          responseTime: deliveryResult.responseTime,
          status: deliveryResult.success ? 'SUCCESS' : 'FAILED',
          attempts: deliveryResult.attempts || 1,
          lastAttemptAt: new Date(),
          errorMessage: deliveryResult.error || null,
        },
      });

      // Update lastUsedAt in webhook config
      await this.prisma.webhookConfig.update({
        where: { id: webhookConfig.id },
        data: { lastUsedAt: new Date() },
      });

      logger.info('Webhook delivered', {
        deliveryId: delivery.id,
        chatbotId,
        event,
        status: deliveryResult.success ? 'SUCCESS' : 'FAILED',
        httpStatus: deliveryResult.status,
        responseTime: deliveryResult.responseTime,
      });

      return {
        success: deliveryResult.success,
        deliveryId: delivery.id,
        status: deliveryResult.status,
        responseTime: deliveryResult.responseTime,
      };
    } catch (error) {
      logger.error('Error sending webhook:', error);
      throw error;
    }
  }

  /**
   * Execute webhook HTTP request with retries
   * @private
   */
  async _executeWebhook(url, method, headers, body, retryConfig) {
    const startTime = Date.now();
    const maxRetries = retryConfig?.enabled ? (retryConfig.maxRetries || 3) : 0;
    const backoffMs = retryConfig?.backoffMs || 1000;

    let lastError = null;
    let attempts = 0;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      attempts++;
      
      try {
        const requestOptions = {
          method,
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000), // 10 second timeout
        };

        const response = await fetch(url, requestOptions);
        const responseTime = Date.now() - startTime;
        let responseBody = '';

        try {
          responseBody = await response.text();
        } catch (e) {
          // Ignore body read errors
        }

        if (response.ok) {
          return {
            success: true,
            status: response.status,
            body: responseBody,
            responseTime,
            attempts,
          };
        }

        // Non-2xx response
        lastError = `HTTP ${response.status}: ${response.statusText}`;
        
        // Don't retry on 4xx errors (client errors)
        if (response.status >= 400 && response.status < 500) {
          return {
            success: false,
            status: response.status,
            body: responseBody,
            responseTime,
            attempts,
            error: lastError,
          };
        }

        // Retry on 5xx errors
        if (attempt < maxRetries) {
          const delay = backoffMs * Math.pow(2, attempt); // Exponential backoff
          logger.warn('Webhook delivery failed, retrying...', {
            attempt: attempt + 1,
            maxRetries,
            delay,
            error: lastError,
          });
          await this._sleep(delay);
        }
      } catch (error) {
        lastError = error.message;
        
        if (attempt < maxRetries) {
          const delay = backoffMs * Math.pow(2, attempt);
          logger.warn('Webhook delivery error, retrying...', {
            attempt: attempt + 1,
            maxRetries,
            delay,
            error: lastError,
          });
          await this._sleep(delay);
        }
      }
    }

    // All attempts failed
    const responseTime = Date.now() - startTime;
    return {
      success: false,
      status: null,
      body: null,
      responseTime,
      attempts,
      error: lastError,
    };
  }

  /**
   * Test webhook delivery
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {Object} testPayload - Optional test payload
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<Object>} - Test result
   */
  async testWebhook(chatbotId, userId, testPayload = {}, isAdmin = false) {
    try {
      // Verify ownership through webhookService (admins can test any chatbot's webhook)
      const webhookConfig = await webhookService.getWebhookConfig(chatbotId, userId, isAdmin);

      if (!webhookConfig) {
        throw new ApiError('Webhook configuration not found', 404, 'WEBHOOK_CONFIG_NOT_FOUND');
      }

      const payload = {
        test: true,
        chatbotId,
        timestamp: new Date().toISOString(),
        ...testPayload,
      };

      // Send test webhook
      const result = await this.sendWebhook(chatbotId, 'conversation.ended', payload);

      return {
        success: result.success,
        message: result.success
          ? 'Test webhook delivered successfully'
          : 'Test webhook delivery failed',
        details: result,
      };
    } catch (error) {
      logger.error('Error testing webhook:', error);
      throw error;
    }
  }

  /**
   * Get delivery history for a chatbot
   * @param {string} chatbotId - The chatbot ID
   * @param {string} userId - The user ID (for ownership verification)
   * @param {Object} options - Pagination and filter options
   * @param {boolean} isAdmin - If true, bypass ownership check
   * @returns {Promise<Object>} - Delivery history
   */
  async getDeliveryHistory(chatbotId, userId, options = {}, isAdmin = false) {
    try {
      if (!this.prisma) await this.initialize();

      // Verify ownership (admins can view delivery history for any chatbot)
      const webhookConfig = await webhookService.getWebhookConfig(chatbotId, userId, isAdmin);

      if (!webhookConfig) {
        throw new ApiError('Webhook configuration not found', 404, 'WEBHOOK_CONFIG_NOT_FOUND');
      }

      const page = parseInt(options.page) || 1;
      const limit = Math.min(parseInt(options.limit) || 20, 100);
      const skip = (page - 1) * limit;

      const where = { chatbotId };
      if (options.event) where.event = options.event;
      if (options.status) where.status = options.status;

      const [deliveries, total] = await Promise.all([
        this.prisma.webhookDelivery.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
          select: {
            id: true,
            event: true,
            status: true,
            responseStatus: true,
            responseTime: true,
            attempts: true,
            lastAttemptAt: true,
            errorMessage: true,
            createdAt: true,
          },
        }),
        this.prisma.webhookDelivery.count({ where }),
      ]);

      return {
        deliveries,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error('Error getting delivery history:', error);
      throw error;
    }
  }

  /**
   * Sleep utility for retries
   * @private
   */
  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = new WebhookDeliveryService();
