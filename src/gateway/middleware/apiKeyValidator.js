/**
 * API Key Validation Middleware
 * Validates API keys and user IDs from PHP dashboard integration
 */

const { HTTP_STATUS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');
const logger = require('../../utils/logger');
const config = require('../../config/app');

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

    // Validate API key against configured API_SECRET_KEY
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
 * Validate API key against configured secret key
 * Uses constant-time comparison to prevent timing attacks
 */
const isValidApiKey = (apiKey) => {
  // Basic validation - check format and length
  if (!apiKey || typeof apiKey !== 'string') {
    return false;
  }

  // Get the configured API secret key
  const configuredKey = config.security.apiSecretKey;
  
  if (!configuredKey) {
    logger.error('API_SECRET_KEY is not configured in environment variables');
    return false;
  }

  // Use constant-time comparison to prevent timing attacks
  return constantTimeCompare(apiKey, configuredKey);
};

/**
 * Constant-time string comparison to prevent timing attacks
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {boolean} - True if strings match
 */
const constantTimeCompare = (a, b) => {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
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
