/**
 * Utility Helper Functions
 * Common utility functions used across the microservice
 */

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { VALIDATION_PATTERNS, ERROR_CODES } = require('./constants');

/**
 * Generate a random UUID
 * @returns {string} UUID v4
 */
const generateUUID = () => {
  return uuidv4();
};

/**
 * Generate a random string
 * @param {number} length - Length of the string
 * @param {string} charset - Character set to use
 * @returns {string} Random string
 */
const generateRandomString = (length = 32, charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') => {
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset.charAt(Math.floor(Math.random() * charset.length));
  }
  return result;
};

/**
 * Generate a secure API key
 * @param {string} prefix - Prefix for the API key
 * @returns {string} API key
 */
const generateApiKey = (prefix = 'cb') => {
  const randomPart = crypto.randomBytes(32).toString('hex');
  return `${prefix}_${randomPart}`;
};

/**
 * Hash a string using SHA-256
 * @param {string} input - Input string
 * @returns {string} Hashed string
 */
const hashString = (input) => {
  return crypto.createHash('sha256').update(input).digest('hex');
};

/**
 * Create HMAC signature
 * @param {string} data - Data to sign
 * @param {string} secret - Secret key
 * @returns {string} HMAC signature
 */
const createHmacSignature = (data, secret) => {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
};

/**
 * Verify HMAC signature
 * @param {string} data - Original data
 * @param {string} signature - Signature to verify
 * @param {string} secret - Secret key
 * @returns {boolean} Verification result
 */
const verifyHmacSignature = (data, signature, secret) => {
  const expectedSignature = createHmacSignature(data, secret);
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
};

/**
 * Sanitize HTML content
 * @param {string} html - HTML content
 * @returns {string} Sanitized HTML
 */
const sanitizeHtml = (html) => {
  if (!html) return '';
  
  return html
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
};

/**
 * Validate email format
 * @param {string} email - Email address
 * @returns {boolean} Validation result
 */
const isValidEmail = (email) => {
  return VALIDATION_PATTERNS.EMAIL.test(email);
};

/**
 * Validate UUID format
 * @param {string} uuid - UUID string
 * @returns {boolean} Validation result
 */
const isValidUUID = (uuid) => {
  return VALIDATION_PATTERNS.UUID.test(uuid);
};

/**
 * Validate hex color format
 * @param {string} color - Hex color string
 * @returns {boolean} Validation result
 */
const isValidHexColor = (color) => {
  return VALIDATION_PATTERNS.HEX_COLOR.test(color);
};

/**
 * Validate URL format
 * @param {string} url - URL string
 * @returns {boolean} Validation result
 */
const isValidUrl = (url) => {
  return VALIDATION_PATTERNS.URL.test(url);
};

/**
 * Validate domain format
 * @param {string} domain - Domain string
 * @returns {boolean} Validation result
 */
const isValidDomain = (domain) => {
  return VALIDATION_PATTERNS.DOMAIN.test(domain);
};

/**
 * Truncate string to specified length
 * @param {string} str - Input string
 * @param {number} maxLength - Maximum length
 * @param {string} suffix - Suffix to add if truncated
 * @returns {string} Truncated string
 */
const truncateString = (str, maxLength, suffix = '...') => {
  if (!str || str.length <= maxLength) return str;
  return str.substring(0, maxLength - suffix.length) + suffix;
};

/**
 * Convert string to slug format
 * @param {string} str - Input string
 * @returns {string} Slug string
 */
const slugify = (str) => {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

/**
 * Deep clone an object
 * @param {Object} obj - Object to clone
 * @returns {Object} Cloned object
 */
const deepClone = (obj) => {
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return new Date(obj.getTime());
  if (obj instanceof Array) return obj.map(item => deepClone(item));
  if (typeof obj === 'object') {
    const clonedObj = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        clonedObj[key] = deepClone(obj[key]);
      }
    }
    return clonedObj;
  }
};

/**
 * Merge objects deeply
 * @param {Object} target - Target object
 * @param {Object} source - Source object
 * @returns {Object} Merged object
 */
const deepMerge = (target, source) => {
  const result = { ...target };
  
  for (const key in source) {
    if (source.hasOwnProperty(key)) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = deepMerge(result[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
  }
  
  return result;
};

/**
 * Get nested object property safely
 * @param {Object} obj - Object to search
 * @param {string} path - Dot-separated path
 * @param {*} defaultValue - Default value if not found
 * @returns {*} Property value or default
 */
const getNestedProperty = (obj, path, defaultValue = undefined) => {
  return path.split('.').reduce((current, key) => {
    return current && current[key] !== undefined ? current[key] : defaultValue;
  }, obj);
};

/**
 * Set nested object property
 * @param {Object} obj - Object to modify
 * @param {string} path - Dot-separated path
 * @param {*} value - Value to set
 */
const setNestedProperty = (obj, path, value) => {
  const keys = path.split('.');
  const lastKey = keys.pop();
  const target = keys.reduce((current, key) => {
    if (!current[key] || typeof current[key] !== 'object') {
      current[key] = {};
    }
    return current[key];
  }, obj);
  target[lastKey] = value;
};

/**
 * Format file size in human readable format
 * @param {number} bytes - Size in bytes
 * @returns {string} Formatted size
 */
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

/**
 * Format duration in human readable format
 * @param {number} milliseconds - Duration in milliseconds
 * @returns {string} Formatted duration
 */
const formatDuration = (milliseconds) => {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}d ${hours % 24}h`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
};

/**
 * Retry function with exponential backoff
 * @param {Function} fn - Function to retry
 * @param {number} maxRetries - Maximum number of retries
 * @param {number} baseDelay - Base delay in milliseconds
 * @returns {Promise} Promise that resolves with function result
 */
const retryWithBackoff = async (fn, maxRetries = 3, baseDelay = 1000) => {
  let lastError;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      
      if (attempt === maxRetries) {
        throw lastError;
      }
      
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
};

/**
 * Debounce function
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @returns {Function} Debounced function
 */
const debounce = (func, wait) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Throttle function
 * @param {Function} func - Function to throttle
 * @param {number} limit - Limit in milliseconds
 * @returns {Function} Throttled function
 */
const throttle = (func, limit) => {
  let inThrottle;
  return function executedFunction(...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
};

/**
 * Create standardized API response
 * @param {boolean} success - Success status
 * @param {string} message - Response message
 * @param {*} data - Response data
 * @param {string} code - Error code (optional)
 * @returns {Object} Standardized response
 */
const createApiResponse = (success, message, data = null, code = null) => {
  const response = {
    success,
    message,
    timestamp: new Date().toISOString(),
  };
  
  if (data !== null) {
    response.data = data;
  }
  
  if (code) {
    response.code = code;
  }
  
  return response;
};

/**
 * Create error response
 * @param {string} message - Error message
 * @param {string} code - Error code
 * @param {*} details - Error details
 * @returns {Object} Error response
 */
const createErrorResponse = (message, code = ERROR_CODES.INTERNAL_ERROR, details = null) => {
  const response = createApiResponse(false, message, null, code);
  
  if (details) {
    response.details = details;
  }
  
  return response;
};

module.exports = {
  generateUUID,
  generateRandomString,
  generateApiKey,
  hashString,
  createHmacSignature,
  verifyHmacSignature,
  sanitizeHtml,
  isValidEmail,
  isValidUUID,
  isValidHexColor,
  isValidUrl,
  isValidDomain,
  truncateString,
  slugify,
  deepClone,
  deepMerge,
  getNestedProperty,
  setNestedProperty,
  formatFileSize,
  formatDuration,
  retryWithBackoff,
  debounce,
  throttle,
  createApiResponse,
  createErrorResponse,
};
