/**
 * Chatbot Validation Schemas
 * Joi validation schemas for chatbot-related requests
 */

const Joi = require('joi');
const { VALIDATION_PATTERNS } = require('../../utils/constants');

/**
 * Schema for creating a new chatbot
 */
const createChatbotSchema = Joi.object({
  // Required fields
  title: Joi.string()
    .min(1)
    .max(100)
    .trim()
    .required()
    .messages({
      'string.empty': 'Chatbot Widget Title is required',
      'string.max': 'Chatbot Widget Title must not exceed 100 characters',
    }),

  agentName: Joi.string()
    .min(1)
    .max(50)
    .trim()
    .required()
    .messages({
      'string.empty': 'Chatbot Agent Name is required',
      'string.max': 'Chatbot Agent Name must not exceed 50 characters',
    }),

  welcomeMessage: Joi.string()
    .min(1)
    .max(500)
    .trim()
    .required()
    .messages({
      'string.empty': 'Chatbot Initial Welcome Message is required',
      'string.max': 'Welcome Message must not exceed 500 characters',
    }),

  // Optional fields with defaults
  placeholderText: Joi.string()
    .max(100)
    .trim()
    .default('Type your message...')
    .messages({
      'string.max': 'Visitor\'s Field Placeholder must not exceed 100 characters',
    }),

  primaryColor: Joi.string()
    .pattern(VALIDATION_PATTERNS.HEX_COLOR)
    .default('#007bff')
    .messages({
      'string.pattern.base': 'Primary Color must be a valid hex color (e.g., #007bff)',
    }),

  primaryColorHover: Joi.string()
    .pattern(VALIDATION_PATTERNS.HEX_COLOR)
    .default('#0056b3')
    .messages({
      'string.pattern.base': 'Primary Color Hover must be a valid hex color (e.g., #0056b3)',
    }),

  inactivityTimeout: Joi.number()
    .integer()
    .min(5)
    .max(180)
    .default(30)
    .messages({
      'number.min': 'Inactivity Timeout must be at least 5 minutes',
      'number.max': 'Inactivity Timeout must not exceed 180 minutes',
      'number.integer': 'Inactivity Timeout must be a whole number',
    }),

  timezone: Joi.string()
    .default('UTC')
    .messages({
      'string.base': 'Time Zone must be a valid timezone string',
    }),

  systemPrompt: Joi.string()
    .max(50000)
    .trim()
    .default('You are a helpful AI assistant. Be friendly, concise, and helpful.')
    .messages({
      'string.max': 'System prompt must not exceed 50000 characters',
    }),

  phoneAgentUrl: Joi.string()
    .allow(null, '')
    .custom((value, helpers) => {
      // If value is null or empty string, allow it
      if (!value || value === '') {
        return null;
      }
      // If value is provided, validate it's a valid URI
      try {
        new URL(value);
        return value;
      } catch (error) {
        return helpers.error('string.uri', { value });
      }
    })
    .default(null)
    .optional()
    .messages({
      'string.uri': 'Phone Agent URL must be a valid URL',
    }),
});

/**
 * Schema for updating a chatbot (all fields optional)
 */
const updateChatbotSchema = Joi.object({
  title: Joi.string()
    .min(1)
    .max(100)
    .trim()
    .messages({
      'string.empty': 'Chatbot Widget Title cannot be empty',
      'string.max': 'Chatbot Widget Title must not exceed 100 characters',
    }),

  agentName: Joi.string()
    .min(1)
    .max(50)
    .trim()
    .messages({
      'string.empty': 'Chatbot Agent Name cannot be empty',
      'string.max': 'Chatbot Agent Name must not exceed 50 characters',
    }),

  welcomeMessage: Joi.string()
    .min(1)
    .max(500)
    .trim()
    .messages({
      'string.empty': 'Welcome Message cannot be empty',
      'string.max': 'Welcome Message must not exceed 500 characters',
    }),

  placeholderText: Joi.string()
    .max(100)
    .trim()
    .messages({
      'string.max': 'Visitor\'s Field Placeholder must not exceed 100 characters',
    }),

  primaryColor: Joi.string()
    .pattern(VALIDATION_PATTERNS.HEX_COLOR)
    .messages({
      'string.pattern.base': 'Primary Color must be a valid hex color (e.g., #007bff)',
    }),

  primaryColorHover: Joi.string()
    .pattern(VALIDATION_PATTERNS.HEX_COLOR)
    .messages({
      'string.pattern.base': 'Primary Color Hover must be a valid hex color (e.g., #0056b3)',
    }),

  inactivityTimeout: Joi.number()
    .integer()
    .min(5)
    .max(180)
    .messages({
      'number.min': 'Inactivity Timeout must be at least 5 minutes',
      'number.max': 'Inactivity Timeout must not exceed 180 minutes',
      'number.integer': 'Inactivity Timeout must be a whole number',
    }),

  timezone: Joi.string()
    .messages({
      'string.base': 'Time Zone must be a valid timezone string',
    }),

  systemPrompt: Joi.string()
    .max(50000)
    .trim()
    .messages({
      'string.max': 'System prompt must not exceed 50000 characters',
    }),

  phoneAgentUrl: Joi.string()
    .allow(null, '')
    .custom((value, helpers) => {
      // If value is null or empty string, allow it
      if (!value || value === '') {
        return null;
      }
      // If value is provided, validate it's a valid URI
      try {
        new URL(value);
        return value;
      } catch (error) {
        return helpers.error('string.uri', { value });
      }
    })
    .default(null)
    .optional()
    .messages({
      'string.uri': 'Phone Agent URL must be a valid URL',
    }),
}).min(1).messages({
  'object.min': 'At least one field must be provided for update',
});

/**
 * Schema for publish/unpublish request
 */
const publishChatbotSchema = Joi.object({
  isPublished: Joi.boolean()
    .required()
    .messages({
      'boolean.base': 'isPublished must be true or false',
      'any.required': 'isPublished field is required',
    }),
});

/**
 * Schema for listing chatbots query parameters
 */
const listChatbotsSchema = Joi.object({
  page: Joi.number()
    .integer()
    .min(1)
    .default(1)
    .messages({
      'number.min': 'Page must be at least 1',
      'number.integer': 'Page must be a whole number',
    }),

  limit: Joi.number()
    .integer()
    .min(1)
    .max(100)
    .default(10)
    .messages({
      'number.min': 'Limit must be at least 1',
      'number.max': 'Limit must not exceed 100',
      'number.integer': 'Limit must be a whole number',
    }),

  search: Joi.string()
    .max(100)
    .trim()
    .messages({
      'string.max': 'Search term must not exceed 100 characters',
    }),

  status: Joi.string()
    .valid('active', 'inactive', 'published', 'draft')
    .messages({
      'any.only': 'Status must be one of: active, inactive, published, draft',
    }),
});

/**
 * Validation middleware factory
 */
const validateRequest = (schema, source = 'body') => {
  return (req, res, next) => {
    const data = source === 'query' ? req.query : req.body;
    
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value,
      }));

      return res.status(400).json({
        success: false,
        message: 'Validation error',
        code: 'VALIDATION_ERROR',
        details,
        timestamp: new Date().toISOString(),
      });
    }

    // Replace the original data with validated and sanitized data
    if (source === 'query') {
      req.query = value;
    } else {
      req.body = value;
    }

    next();
  };
};

module.exports = {
  createChatbotSchema,
  updateChatbotSchema,
  publishChatbotSchema,
  listChatbotsSchema,
  validateRequest,
  
  // Middleware functions
  validateCreateChatbot: validateRequest(createChatbotSchema),
  validateUpdateChatbot: validateRequest(updateChatbotSchema),
  validatePublishChatbot: validateRequest(publishChatbotSchema),
  validateListChatbots: validateRequest(listChatbotsSchema, 'query'),
};
