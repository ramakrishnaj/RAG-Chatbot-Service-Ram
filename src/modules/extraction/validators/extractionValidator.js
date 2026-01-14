/**
 * Extraction Validator
 * Joi validation schemas for extraction config endpoints
 */

const Joi = require('joi');

// Field definition schema (matches Retell format)
const fieldDefinitionSchema = Joi.object({
  name: Joi.string().required().max(100).messages({
    'string.empty': 'Field name is required',
    'string.max': 'Field name must not exceed 100 characters',
  }),
  description: Joi.string().required().max(1000).messages({
    'string.empty': 'Field description is required',
    'string.max': 'Field description must not exceed 1000 characters',
  }),
  type: Joi.string().valid('string', 'boolean', 'number').required().messages({
    'any.only': 'Field type must be one of: string, boolean, number',
  }),
  examples: Joi.array().items(Joi.string()).optional().default([]),
});

// Create extraction config schema
const createExtractionConfigSchema = Joi.object({
  name: Joi.string().required().max(100).pattern(/^[a-z0-9_]+$/).messages({
    'string.empty': 'Name is required',
    'string.max': 'Name must not exceed 100 characters',
    'string.pattern.base': 'Name must contain only lowercase letters, numbers, and underscores',
  }),
  displayName: Joi.string().required().max(200).messages({
    'string.empty': 'Display name is required',
    'string.max': 'Display name must not exceed 200 characters',
  }),
  description: Joi.string().optional().max(1000).allow(null, '').messages({
    'string.max': 'Description must not exceed 1000 characters',
  }),
  postCallAnalysisData: Joi.array().items(fieldDefinitionSchema).required().min(1).messages({
    'array.min': 'At least one field definition is required',
    'any.required': 'postCallAnalysisData is required',
  }),
  isPublic: Joi.boolean().optional().default(false),
});

// Update extraction config schema
const updateExtractionConfigSchema = Joi.object({
  name: Joi.string().optional().max(100).pattern(/^[a-z0-9_]+$/).messages({
    'string.max': 'Name must not exceed 100 characters',
    'string.pattern.base': 'Name must contain only lowercase letters, numbers, and underscores',
  }),
  displayName: Joi.string().optional().max(200).messages({
    'string.max': 'Display name must not exceed 200 characters',
  }),
  description: Joi.string().optional().max(1000).allow(null, '').messages({
    'string.max': 'Description must not exceed 1000 characters',
  }),
  postCallAnalysisData: Joi.array().items(fieldDefinitionSchema).optional().min(1).messages({
    'array.min': 'At least one field definition is required',
  }),
  isPublic: Joi.boolean().optional(),
  isActive: Joi.boolean().optional(),
});

// Attach config to chatbot schema
const attachConfigSchema = Joi.object({
  chatbotId: Joi.string().required().messages({
    'string.empty': 'Chatbot ID is required',
  }),
  isEnabled: Joi.boolean().optional().default(true),
  // Priority removed - not needed since one chatbot = one config
});

// Detach config from chatbot schema
const detachConfigSchema = Joi.object({
  chatbotId: Joi.string().required().messages({
    'string.empty': 'Chatbot ID is required',
  }),
});

// Duplicate config schema
const duplicateConfigSchema = Joi.object({
  name: Joi.string().optional().max(100).pattern(/^[a-z0-9_]+$/).messages({
    'string.max': 'Name must not exceed 100 characters',
    'string.pattern.base': 'Name must contain only lowercase letters, numbers, and underscores',
  }),
  displayName: Joi.string().optional().max(200).messages({
    'string.max': 'Display name must not exceed 200 characters',
  }),
  description: Joi.string().optional().max(1000).allow(null, '').messages({
    'string.max': 'Description must not exceed 1000 characters',
  }),
});

// Query parameters schema
const queryParamsSchema = Joi.object({
  page: Joi.number().integer().min(1).optional().default(1),
  limit: Joi.number().integer().min(1).max(100).optional().default(20),
  search: Joi.string().optional().allow(''),
  includePublic: Joi.boolean().optional().default(true),
});

// Helper function to create validator middleware
const createValidator = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const errors = error.details.map((detail) => ({
        field: detail.path.join('.'),
        message: detail.message,
      }));

      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors,
        timestamp: new Date().toISOString(),
      });
    }

    req.body = value;
    next();
  };
};

// Query params validator
const validateQueryParams = (req, res, next) => {
  const { error, value } = queryParamsSchema.validate(req.query, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = error.details.map((detail) => ({
      field: detail.path.join('.'),
      message: detail.message,
    }));

    return res.status(400).json({
      success: false,
      message: 'Invalid query parameters',
      errors,
      timestamp: new Date().toISOString(),
    });
  }

  req.query = value;
  next();
};

module.exports = {
  createExtractionConfigSchema,
  updateExtractionConfigSchema,
  attachConfigSchema,
  detachConfigSchema,
  duplicateConfigSchema,
  queryParamsSchema,
  validateCreateExtractionConfig: createValidator(createExtractionConfigSchema),
  validateUpdateExtractionConfig: createValidator(updateExtractionConfigSchema),
  validateAttachConfig: createValidator(attachConfigSchema),
  validateDetachConfig: createValidator(detachConfigSchema),
  validateDuplicateConfig: createValidator(duplicateConfigSchema),
  validateQueryParams,
};
