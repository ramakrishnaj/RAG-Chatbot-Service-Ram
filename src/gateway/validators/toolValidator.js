/**
 * Tool Validation Schemas
 * Joi validation schemas for tool-related requests
 */

const Joi = require('joi');
const { HTTP_STATUS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');

// Tool schema validation
const toolSchemaValidation = Joi.object({
  type: Joi.string().valid('object').required(),
  properties: Joi.object().required(),
  required: Joi.array().items(Joi.string()).optional(),
}).unknown(true);

// Create tool validation
const createToolSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(100)
    .pattern(/^[a-zA-Z][a-zA-Z0-9_]*$/)
    .required()
    .messages({
      'string.pattern.base': 'Tool name must start with a letter and contain only letters, numbers, and underscores',
    }),
  displayName: Joi.string()
    .min(1)
    .max(200)
    .required(),
  description: Joi.string()
    .min(1)
    .max(1000)
    .required(),
  category: Joi.string()
    .valid('EXTERNAL')
    .required(),
  schema: toolSchemaValidation.required(),
  config: Joi.object({
    bodyFormat: Joi.string().valid('json', 'form', 'multipart', 'raw', 'xml').default('json'),
    contentType: Joi.string().optional(),
    rawBodyKey: Joi.string().optional(),
  }).default({}),
  endpoint: Joi.string()
    .uri()
    .required(),
  method: Joi.string()
    .valid('GET', 'POST', 'PUT', 'PATCH', 'DELETE')
    .default('POST')
    .required(),
  headers: Joi.object().default({}),
  timeout: Joi.number()
    .integer()
    .min(1)
    .max(300)
    .default(30),
  isPublic: Joi.boolean().default(false),
});

// Update tool validation
const updateToolSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(100)
    .pattern(/^[a-zA-Z][a-zA-Z0-9_]*$/)
    .optional()
    .messages({
      'string.pattern.base': 'Tool name must start with a letter and contain only letters, numbers, and underscores',
    }),
  displayName: Joi.string()
    .min(1)
    .max(200)
    .optional(),
  description: Joi.string()
    .min(1)
    .max(1000)
    .optional(),
  schema: toolSchemaValidation.optional(),
  config: Joi.object({
    bodyFormat: Joi.string().valid('json', 'form', 'multipart', 'raw', 'xml').optional(),
    contentType: Joi.string().optional(),
    rawBodyKey: Joi.string().optional(),
  }).optional(),
  endpoint: Joi.string()
    .uri()
    .optional(),
  method: Joi.string()
    .valid('GET', 'POST', 'PUT', 'PATCH', 'DELETE')
    .optional(),
  headers: Joi.object().optional(),
  timeout: Joi.number()
    .integer()
    .min(1)
    .max(300)
    .optional(),
  isActive: Joi.boolean().optional(),
  isPublic: Joi.boolean().optional(),
});

// Get tools validation
const getToolsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  category: Joi.string().valid('EXTERNAL').optional(),
  search: Joi.string().max(100).optional(),
  includePublic: Joi.string().valid('true', 'false').default('true'),
});

// Test tool validation
const testToolSchema = Joi.object().unknown(true); // Allow any parameters for testing

// Attach tool validation
const attachToolSchema = Joi.object({
  toolId: Joi.string().required(),
  config: Joi.object().default({}),
});

// Tool ID validation
const toolIdSchema = Joi.object({
  toolId: Joi.string().required(),
});

// Chatbot ID validation
const chatbotIdSchema = Joi.object({
  chatbotId: Joi.string().required(),
});

/**
 * Create validation middleware
 */
function createValidator(schema, source = 'body') {
  return (req, res, next) => {
    const data = source === 'params' ? req.params : 
                 source === 'query' ? req.query : req.body;
    
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const details = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value,
      }));

      return res.status(HTTP_STATUS.BAD_REQUEST).json(
        createErrorResponse('Validation error', 'VALIDATION_ERROR', { details })
      );
    }

    // Update request with validated data
    if (source === 'params') {
      req.params = { ...req.params, ...value };
    } else if (source === 'query') {
      req.query = { ...req.query, ...value };
    } else {
      req.body = value;
    }

    next();
  };
}

// Export validation middleware
module.exports = {
  validateCreateTool: createValidator(createToolSchema),
  validateUpdateTool: createValidator(updateToolSchema),
  validateGetTools: createValidator(getToolsSchema, 'query'),
  validateTestTool: createValidator(testToolSchema),
  validateAttachTool: createValidator(attachToolSchema),
  validateToolId: createValidator(toolIdSchema, 'params'),
  validateChatbotId: createValidator(chatbotIdSchema, 'params'),
};
