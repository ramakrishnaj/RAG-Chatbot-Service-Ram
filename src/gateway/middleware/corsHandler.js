/**
 * CORS Handler Middleware
 * Custom CORS configuration for widget embedding and API access
 */

const cors = require('cors');
const config = require('../../config/app');
const logger = require('../../utils/logger');

/**
 * Dynamic CORS configuration
 */
const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) {
      return callback(null, true);
    }

    const allowedOrigins = config.security.allowedOrigins;
    
    // Allow all origins if wildcard is set
    if (allowedOrigins.includes('*')) {
      return callback(null, true);
    }

    // Check if origin is in allowed list
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // For widget embedding, we might want to be more permissive
    // Log the attempt for security monitoring
    logger.logSecurity('CORS_BLOCKED', {
      origin,
      allowedOrigins,
      userAgent: 'N/A', // Will be filled by request context
    });

    // Allow for now but log - in production you might want to block
    return callback(null, true);
  },
  
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'X-API-Key',
    'X-User-ID',
    'X-Chatbot-ID',
    'X-Session-ID',
  ],
  
  exposedHeaders: [
    'X-Total-Count',
    'X-Page-Count',
    'X-Current-Page',
    'X-Rate-Limit-Remaining',
    'X-Rate-Limit-Reset',
  ],
  
  credentials: true,
  
  // Preflight cache duration
  maxAge: 86400, // 24 hours
};

/**
 * CORS middleware with custom logic
 */
const corsHandler = cors(corsOptions);

module.exports = { corsHandler };
