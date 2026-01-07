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

    // Validate API key against configured API keys (user or admin)
    const keyValidation = validateApiKeyType(apiKey);
    if (!keyValidation.isValid) {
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

    // Check if user is admin: must have admin API key AND be in admin user list
    const hasAdminKey = keyValidation.isAdminKey;
    const isInAdminList = checkAdminUser(userId);
    const isAdminUser = hasAdminKey && isInAdminList;

    // Add user info to request for use in controllers
    req.user = {
      id: userId,
      apiKey: apiKey,
      isAdmin: isAdminUser,
    };

    // Log successful authentication
    logger.info('API key validated successfully', {
      userId,
      isAdmin: isAdminUser,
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
 * Validate API key against configured secret keys (user or admin)
 * Uses constant-time comparison to prevent timing attacks
 * @param {string} apiKey - API key to validate
 * @returns {object} - { isValid: boolean, isAdminKey: boolean }
 */
const validateApiKeyType = (apiKey) => {
  // Basic validation - check format and length
  if (!apiKey || typeof apiKey !== 'string') {
    return { isValid: false, isAdminKey: false };
  }

  // Get the configured API secret keys
  const userApiKey = config.security.apiSecretKey;
  const adminApiKey = config.security.adminApiSecretKey;
  
  if (!userApiKey && !adminApiKey) {
    logger.error('Neither API_SECRET_KEY nor ADMIN_API_SECRET_KEY is configured');
    return { isValid: false, isAdminKey: false };
  }

  // Check admin key first (if configured)
  if (adminApiKey && constantTimeCompare(apiKey, adminApiKey)) {
    return { isValid: true, isAdminKey: true };
  }

  // Check user key
  if (userApiKey && constantTimeCompare(apiKey, userApiKey)) {
    return { isValid: true, isAdminKey: false };
  }

  return { isValid: false, isAdminKey: false };
};

/**
 * Check if user ID is in admin list
 * @param {string} userId - User ID to check
 * @returns {boolean} - True if user is admin
 */
const checkAdminUser = (userId) => {
  if (!userId || typeof userId !== 'string') {
    return false;
  }

  const adminUserIds = config.security.adminUserIds || [];
  return adminUserIds.includes(userId);
};

/**
 * Legacy function for backward compatibility
 * @deprecated Use validateApiKeyType instead
 */
const isValidApiKey = (apiKey) => {
  return validateApiKeyType(apiKey).isValid;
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
