/**
 * API Key Validation Middleware
 * Validates API keys and user IDs from PHP dashboard integration
 */

const { HTTP_STATUS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');
const logger = require('../../utils/logger');

/**
 * Validate API key and user ID from PHP system
 */
const validateApiKey = (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    const userId = req.headers['x-user-id'];

    // Check if API key is provided
    if (!apiKey) {
      logger.logSecurity('MISSING_API_KEY', {
        ip: req.ip,
        url: req.originalUrl,
        userAgent: req.get('User-Agent'),
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json(
        createErrorResponse('API key is required', 'MISSING_API_KEY')
      );
    }

    // Check if User ID is provided
    if (!userId) {
      logger.logSecurity('MISSING_USER_ID', {
        ip: req.ip,
        url: req.originalUrl,
        userAgent: req.get('User-Agent'),
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json(
        createErrorResponse('User ID is required', 'MISSING_USER_ID')
      );
    }

    // For now, we'll do basic validation
    // In production, you might want to validate against your PHP system's API keys
    if (!isValidApiKey(apiKey)) {
      logger.logSecurity('INVALID_API_KEY', {
        apiKey: apiKey.substring(0, 8) + '...', // Log partial key for security
        userId,
        ip: req.ip,
        url: req.originalUrl,
      });

      return res.status(HTTP_STATUS.UNAUTHORIZED).json(
        createErrorResponse('Invalid API key', 'INVALID_API_KEY')
      );
    }

    // Add user info to request for use in controllers
    req.user = {
      id: userId,
      apiKey: apiKey,
    };

    // Log successful authentication
    logger.info('API key validated successfully', {
      userId,
      ip: req.ip,
      url: req.originalUrl,
    });

    next();
  } catch (error) {
    logger.error('API key validation error:', error);
    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
      createErrorResponse('Authentication error', 'AUTH_ERROR')
    );
  }
};

/**
 * Basic API key validation
 * In production, this should validate against your PHP system
 */
const isValidApiKey = (apiKey) => {
  // Basic validation - check format and length
  if (!apiKey || typeof apiKey !== 'string') {
    return false;
  }

  // Check if it's a reasonable length (adjust based on your PHP system)
  if (apiKey.length < 16 || apiKey.length > 128) {
    return false;
  }

  // For development, accept any properly formatted key
  // In production, you would validate against your PHP database or API
  return true;
};

/**
 * Optional: Validate API key against PHP system
 * This function can be implemented to make a request to your PHP system
 */
const validateWithPhpSystem = async (apiKey, userId) => {
  // Example implementation:
  // const response = await fetch(`${PHP_DASHBOARD_URL}/api/validate-key`, {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify({ apiKey, userId })
  // });
  // return response.ok;
  
  // For now, return true for development
  return true;
};

module.exports = {
  validateApiKey,
  isValidApiKey,
  validateWithPhpSystem,
};
