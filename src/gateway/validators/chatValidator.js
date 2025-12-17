/**
 * Chat Validation Middleware
 * Validates chat-related requests using Joi
 */

const Joi = require('joi');
const logger = require('../../utils/logger');
const { HTTP_STATUS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');

/**
 * Validation schemas
 */
const schemas = {
  chatInit: Joi.object({
    chatbotId: Joi.string()
      .required()
      .trim()
      .min(1)
      .max(50)
      .messages({
        'string.empty': 'Chatbot ID cannot be empty',
        'string.min': 'Chatbot ID must be at least 1 character',
        'string.max': 'Chatbot ID cannot exceed 50 characters',
        'any.required': 'Chatbot ID is required',
      }),
    sessionId: Joi.string()
      .optional()
      .trim()
      .min(1)
      .max(100)
      .messages({
        'string.empty': 'Session ID cannot be empty',
        'string.min': 'Session ID must be at least 1 character',
        'string.max': 'Session ID cannot exceed 100 characters',
      }),
  }),

  sendMessage: Joi.object({
    conversationId: Joi.string()
      .required()
      .trim()
      .min(1)
      .max(100)
      .messages({
        'string.empty': 'Conversation ID cannot be empty',
        'string.min': 'Conversation ID must be at least 1 character',
        'string.max': 'Conversation ID cannot exceed 100 characters',
        'any.required': 'Conversation ID is required',
      }),
    message: Joi.string()
      .required()
      .trim()
      .min(1)
      .max(1000)
      .messages({
        'string.empty': 'Message cannot be empty',
        'string.min': 'Message must be at least 1 character',
        'string.max': 'Message cannot exceed 1000 characters',
        'any.required': 'Message is required',
      }),
  }),

  conversationId: Joi.object({
    conversationId: Joi.string()
      .required()
      .trim()
      .min(1)
      .max(100)
      .messages({
        'string.empty': 'Conversation ID cannot be empty',
        'string.min': 'Conversation ID must be at least 1 character',
        'string.max': 'Conversation ID cannot exceed 100 characters',
        'any.required': 'Conversation ID is required',
      }),
  }),

  chatbotId: Joi.object({
    chatbotId: Joi.string()
      .required()
      .trim()
      .min(1)
      .max(50)
      .messages({
        'string.empty': 'Chatbot ID cannot be empty',
        'string.min': 'Chatbot ID must be at least 1 character',
        'string.max': 'Chatbot ID cannot exceed 50 characters',
        'any.required': 'Chatbot ID is required',
      }),
  }),


};

/**
 * Generic validation middleware factory
 */
function createValidator(schema, source = 'body') {
  return (req, res, next) => {
    try {
      let dataToValidate;
      
      switch (source) {
        case 'params':
          dataToValidate = req.params;
          break;
        case 'query':
          dataToValidate = req.query;
          break;
        case 'body':
        default:
          dataToValidate = req.body;
          break;
      }

      const { error, value } = schema.validate(dataToValidate, {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
      });

      if (error) {
        const errorMessages = error.details.map(detail => ({
          field: detail.path.join('.'),
          message: detail.message,
          value: detail.context?.value,
        }));

        logger.warn('Validation failed:', {
          endpoint: `${req.method} ${req.path}`,
          errors: errorMessages,
          data: dataToValidate,
        });

        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Validation failed', HTTP_STATUS.BAD_REQUEST, {
            errors: errorMessages,
          })
        );
      }

      // Replace the original data with validated data
      switch (source) {
        case 'params':
          req.params = value;
          break;
        case 'query':
          req.query = value;
          break;
        case 'body':
        default:
          req.body = value;
          break;
      }

      next();

    } catch (validationError) {
      logger.error('Validation middleware error:', validationError);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse('Internal validation error', HTTP_STATUS.INTERNAL_SERVER_ERROR)
      );
    }
  };
}

/**
 * Specific validation middleware
 */
const chatValidator = {
  validateChatInit: createValidator(schemas.chatInit, 'body'),
  validateSendMessage: createValidator(schemas.sendMessage, 'body'),
  validateConversationId: createValidator(schemas.conversationId, 'params'),
  validateChatbotId: createValidator(schemas.chatbotId, 'params'),
};

module.exports = chatValidator;
