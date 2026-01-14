/**
 * Webhook Validation Schemas
 * Joi validation schemas for webhook-related requests
 */

const Joi = require('joi');

/**
 * Schema for webhook configuration
 * Simplified to match industry standards (Stripe, Retell, etc.)
 */
const webhookConfigSchema = Joi.object({
  url: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .max(2048)
    .required()
    .messages({
      'string.empty': 'Webhook URL is required',
      'string.uri': 'Webhook URL must be a valid HTTP/HTTPS URL',
      'string.max': 'Webhook URL must not exceed 2048 characters',
    }),

  enabled: Joi.boolean()
    .default(true)
    .messages({
      'boolean.base': 'Enabled must be a boolean value',
    }),

  events: Joi.array()
    .items(
      Joi.string().valid(
        'conversation.ended',
        'conversation.abandoned',
        'conversation.started',
        'message.received'
      )
    )
    .min(1)
    .default(['conversation.ended'])
    .messages({
      'array.min': 'At least one event must be specified',
      'any.only': 'Invalid event type. Allowed events: conversation.ended, conversation.abandoned, conversation.started, message.received',
    }),

  headers: Joi.object()
    .pattern(
      Joi.string(),
      Joi.string()
    )
    .default({})
    .messages({
      'object.base': 'Headers must be an object with string keys and values',
    }),
});

/**
 * Schema for creating webhook configuration
 */
const createWebhookConfigSchema = Joi.object({
  chatbotId: Joi.string()
    .required()
    .messages({
      'string.empty': 'Chatbot ID is required',
    }),
}).concat(webhookConfigSchema);

/**
 * Schema for updating webhook configuration
 * All fields optional for partial updates
 */
const updateWebhookConfigSchema = Joi.object({
  url: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .max(2048)
    .messages({
      'string.uri': 'Webhook URL must be a valid HTTP/HTTPS URL',
      'string.max': 'Webhook URL must not exceed 2048 characters',
    }),

  enabled: Joi.boolean()
    .messages({
      'boolean.base': 'Enabled must be a boolean value',
    }),

  events: Joi.array()
    .items(
      Joi.string().valid(
        'conversation.ended',
        'conversation.abandoned',
        'conversation.started',
        'message.received'
      )
    )
    .min(1)
    .messages({
      'array.min': 'At least one event must be specified',
      'any.only': 'Invalid event type',
    }),

  headers: Joi.object()
    .pattern(
      Joi.string(),
      Joi.string()
    )
    .messages({
      'object.base': 'Headers must be an object with string keys and values',
    }),
}).min(1);

/**
 * Schema for toggling webhook
 */
const toggleWebhookSchema = Joi.object({
  enabled: Joi.boolean()
    .required()
    .messages({
      'boolean.base': 'Enabled must be a boolean value',
      'any.required': 'Enabled field is required',
    }),
});

/**
 * Schema for testing webhook
 */
const testWebhookSchema = Joi.object({
  testPayload: Joi.object()
    .optional()
    .messages({
      'object.base': 'Test payload must be an object',
    }),
});

module.exports = {
  webhookConfigSchema,
  createWebhookConfigSchema,
  updateWebhookConfigSchema,
  toggleWebhookSchema,
  testWebhookSchema,
};
