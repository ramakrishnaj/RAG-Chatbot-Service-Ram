/**
 * Global Prompt Validation Schemas
 * Joi validation schemas for global system prompts
 */

const Joi = require('joi');

const createGlobalPromptSchema = Joi.object({
  name: Joi.string()
    .min(1)
    .max(120)
    .trim()
    .required()
    .messages({
      'any.required': 'Global prompt name is required',
      'string.empty': 'Global prompt name is required',
      'string.max': 'Global prompt name must not exceed 120 characters',
    }),

  content: Joi.string()
    .min(1)
    .max(50000)
    .trim()
    .required()
    .messages({
      'any.required': 'Global prompt content is required',
      'string.empty': 'Global prompt content is required',
      'string.max': 'Global prompt content must not exceed 50000 characters',
    }),

  isActive: Joi.boolean().default(true),

  applyToAllChatbots: Joi.boolean().default(false),

  chatbotIds: Joi.array()
    .items(Joi.string().min(1))
    .default([])
    .messages({
      'array.base': 'chatbotIds must be an array of chatbot IDs',
    }),
});

const updateGlobalPromptSchema = Joi.object({
  name: Joi.string().min(1).max(120).trim(),
  content: Joi.string().min(1).max(50000).trim(),
  isActive: Joi.boolean(),
  applyToAllChatbots: Joi.boolean(),
  chatbotIds: Joi.array().items(Joi.string().min(1)),
}).min(1).messages({
  'object.min': 'At least one field must be provided for update',
});

const listGlobalPromptsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(50),
  search: Joi.string().max(120).trim(),
  isActive: Joi.boolean(),
});

const validateRequest = (schema, source = 'body') => {
  return (req, res, next) => {
    const data = source === 'query' ? req.query : req.body;
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      const details = error.details.map((detail) => ({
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

    if (source === 'query') req.query = value;
    else req.body = value;

    next();
  };
};

module.exports = {
  createGlobalPromptSchema,
  updateGlobalPromptSchema,
  listGlobalPromptsSchema,
  validateRequest,

  validateCreateGlobalPrompt: validateRequest(createGlobalPromptSchema),
  validateUpdateGlobalPrompt: validateRequest(updateGlobalPromptSchema),
  validateListGlobalPrompts: validateRequest(listGlobalPromptsSchema, 'query'),
};

