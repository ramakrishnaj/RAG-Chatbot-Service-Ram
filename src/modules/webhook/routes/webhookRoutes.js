/**
 * Webhook Routes
 * API routes for webhook configuration management
 */

const express = require('express');
const webhookController = require('../controllers/webhookController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const { generalRateLimiter } = require('../../../gateway/middleware/rateLimiter');

const router = express.Router();

// Apply authentication and rate limiting to all webhook routes
router.use(validateApiKey);
router.use(generalRateLimiter);

/**
 * @swagger
 * tags:
 *   name: Webhooks
 *   description: Webhook configuration and delivery management
 */

/**
 * @swagger
 * /api/v1/webhooks/config:
 *   post:
 *     summary: Create webhook configuration
 *     description: Create a new webhook configuration for a chatbot
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [chatbotId, url]
 *             properties:
 *               chatbotId:
 *                 type: string
 *                 description: The chatbot ID
 *               enabled:
 *                 type: boolean
 *                 default: true
 *               url:
 *                 type: string
 *                 format: uri
 *                 description: Webhook URL
 *               method:
 *                 type: string
 *                 enum: [GET, POST, PUT, PATCH]
 *                 default: GET
 *               events:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [conversation.ended, conversation.abandoned, conversation.started, message.received]
 *                 default: [conversation.ended]
 *               headers:
 *                 type: object
 *                 description: Custom HTTP headers
 *               retryConfig:
 *                 type: object
 *                 properties:
 *                   enabled:
 *                     type: boolean
 *                     default: true
 *                   maxRetries:
 *                     type: integer
 *                     default: 3
 *                   backoffMs:
 *                     type: integer
 *                     default: 1000
 *     responses:
 *       201:
 *         description: Webhook configuration created successfully
 *       400:
 *         description: Validation error or webhook already exists
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Chatbot not found
 */
router.post('/config', webhookController.createConfig.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/config/{chatbotId}:
 *   get:
 *     summary: Get webhook configuration
 *     description: Retrieve webhook configuration for a chatbot
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *     responses:
 *       200:
 *         description: Webhook configuration retrieved successfully
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.get('/config/:chatbotId', webhookController.getConfig.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/config/{chatbotId}:
 *   put:
 *     summary: Update webhook configuration
 *     description: Update existing webhook configuration
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               enabled:
 *                 type: boolean
 *               url:
 *                 type: string
 *                 format: uri
 *               method:
 *                 type: string
 *                 enum: [GET, POST, PUT, PATCH]
 *               events:
 *                 type: array
 *                 items:
 *                   type: string
 *               headers:
 *                 type: object
 *               retryConfig:
 *                 type: object
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Webhook configuration updated successfully
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.put('/config/:chatbotId', webhookController.updateConfig.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/config/{chatbotId}/toggle:
 *   patch:
 *     summary: Toggle webhook enabled status
 *     description: Enable or disable webhook for a chatbot
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [enabled]
 *             properties:
 *               enabled:
 *                 type: boolean
 *                 description: Whether to enable or disable the webhook
 *     responses:
 *       200:
 *         description: Webhook toggled successfully
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.patch('/config/:chatbotId/toggle', webhookController.toggleConfig.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/config/{chatbotId}:
 *   delete:
 *     summary: Delete webhook configuration
 *     description: Delete webhook configuration for a chatbot
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *     responses:
 *       200:
 *         description: Webhook configuration deleted successfully
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.delete('/config/:chatbotId', webhookController.deleteConfig.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/test/{chatbotId}:
 *   post:
 *     summary: Test webhook delivery
 *     description: Send a test webhook to verify configuration
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               testPayload:
 *                 type: object
 *                 description: Optional custom test payload
 *     responses:
 *       200:
 *         description: Test webhook sent
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.post('/test/:chatbotId', webhookController.testWebhook.bind(webhookController));

/**
 * @swagger
 * /api/v1/webhooks/deliveries/{chatbotId}:
 *   get:
 *     summary: Get webhook delivery history
 *     description: Retrieve webhook delivery logs for a chatbot
 *     tags: [Webhooks]
 *     security:
 *       - ApiKeyAuth: []
 *       - UserIdAuth: []
 *     parameters:
 *       - in: path
 *         name: chatbotId
 *         required: true
 *         schema:
 *           type: string
 *         description: Chatbot ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Items per page
 *       - in: query
 *         name: event
 *         schema:
 *           type: string
 *         description: Filter by event type
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, SUCCESS, FAILED, RETRYING]
 *         description: Filter by delivery status
 *     responses:
 *       200:
 *         description: Delivery history retrieved successfully
 *       404:
 *         description: Webhook configuration not found
 *       401:
 *         description: Unauthorized
 */
router.get('/deliveries/:chatbotId', webhookController.getDeliveryHistory.bind(webhookController));

module.exports = router;
