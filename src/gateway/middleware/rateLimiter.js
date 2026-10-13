/**
 * Rate Limiting Middleware
 * Advanced rate limiting with Redis support and different limits per endpoint
 */

const { rateLimit } = require('express-rate-limit');
const slowDown = require('express-slow-down');
const config = require('../../config/app');
const redisManager = require('../../config/redis');
const logger = require('../../utils/logger');
const { HTTP_STATUS, RATE_LIMITS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');

/**
 * Redis store for rate limiting (if Redis is available)
 */
class RedisStore {
  constructor() {
    this.client = redisManager.getClients()?.client;
    this.prefix = 'rate_limit:';
  }

  async increment(key) {
    if (!this.client || !redisManager.isHealthy()) {
      // Fallback to memory store behavior
      return { totalHits: 1, resetTime: new Date(Date.now() + RATE_LIMITS.GENERAL_API.WINDOW_MS) };
    }

    try {
      const fullKey = this.prefix + key;
      const current = await this.client.incr(fullKey);
      
      if (current === 1) {
        await this.client.expire(fullKey, Math.ceil(RATE_LIMITS.GENERAL_API.WINDOW_MS / 1000));
      }
      
      const ttl = await this.client.ttl(fullKey);
      const resetTime = new Date(Date.now() + (ttl * 1000));
      
      return { totalHits: current, resetTime };
    } catch (error) {
      logger.error('Redis rate limit error:', error);
      // Fallback to allowing the request
      return { totalHits: 1, resetTime: new Date(Date.now() + RATE_LIMITS.GENERAL_API.WINDOW_MS) };
    }
  }

  async decrement(key) {
    if (!this.client || !redisManager.isHealthy()) return;
    
    try {
      const fullKey = this.prefix + key;
      await this.client.decr(fullKey);
    } catch (error) {
      logger.error('Redis rate limit decrement error:', error);
    }
  }

  async resetKey(key) {
    if (!this.client || !redisManager.isHealthy()) return;
    
    try {
      const fullKey = this.prefix + key;
      await this.client.del(fullKey);
    } catch (error) {
      logger.error('Redis rate limit reset error:', error);
    }
  }
}

/**
 * Create rate limiter with custom configuration
 */
const createRateLimiter = (options = {}) => {
  const defaultOptions = {
    windowMs: RATE_LIMITS.GENERAL_API.WINDOW_MS,
    max: RATE_LIMITS.GENERAL_API.MAX_REQUESTS,
    message: createErrorResponse(
      'Too many requests from this IP, please try again later.',
      'RATE_LIMIT_EXCEEDED'
    ),
    standardHeaders: true,
    legacyHeaders: false,
    
    // Custom key generator
    keyGenerator: (req) => {
      // Use API key if available, otherwise IP
      const apiKey = req.headers['x-api-key'];
      const userId = req.headers['x-user-id'];
      
      if (apiKey) {
        return `api_key:${apiKey}`;
      }
      
      if (userId) {
        return `user:${userId}`;
      }
      
      return `ip:${req.ip}`;
    },
    
    // Custom handler for rate limit exceeded
    handler: (req, res) => {
      const key = options.keyGenerator ? options.keyGenerator(req) : req.ip;
      
      logger.logSecurity('RATE_LIMIT_EXCEEDED', {
        key,
        ip: req.ip,
        method: req.method,
        url: req.originalUrl,
        userAgent: req.get('User-Agent'),
      });
      
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json(options.message);
    },
    
    // Skip successful requests in some cases
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
    
    // Skip health checks and system endpoints
    skip: (req) => {
      // Skip health checks
      if (req.path === '/health' || req.path === '/version') {
        return true;
      }
      // Skip if it's a health check user agent (Render, monitoring tools)
      const userAgent = req.get('User-Agent') || '';
      if (userAgent.includes('Render') || userAgent.includes('healthcheck') || userAgent === '') {
        // Only skip if it's a health check endpoint
        return req.path === '/health' || req.path === '/version';
      }
      return false;
    },
    
    // Use Redis store if available
    store: redisManager.isHealthy() ? new RedisStore() : undefined,
  };

  return rateLimit({ ...defaultOptions, ...options });
};

/**
 * General API rate limiter
 */
const generalRateLimiter = createRateLimiter({
  windowMs: RATE_LIMITS.GENERAL_API.WINDOW_MS,
  max: RATE_LIMITS.GENERAL_API.MAX_REQUESTS,
});

/**
 * Chat API rate limiter (more restrictive)
 */
const chatRateLimiter = createRateLimiter({
  windowMs: RATE_LIMITS.CHAT_API.WINDOW_MS,
  max: RATE_LIMITS.CHAT_API.MAX_REQUESTS,
  message: createErrorResponse(
    'Too many chat messages, please slow down.',
    'CHAT_RATE_LIMIT_EXCEEDED'
  ),
});

/**
 * Widget API rate limiter (more permissive)
 * Uses sessionId when available for better tracking of individual users
 */
const widgetRateLimiter = createRateLimiter({
  windowMs: RATE_LIMITS.WIDGET_API.WINDOW_MS,
  max: RATE_LIMITS.WIDGET_API.MAX_REQUESTS,
  message: createErrorResponse(
    'Too many widget requests, please try again later.',
    'WIDGET_RATE_LIMIT_EXCEEDED'
  ),
  // Use sessionId for widget endpoints when available (better than IP for shared IPs)
  keyGenerator: (req) => {
    // Try to use sessionId from body or query for widget endpoints
    const sessionId = req.body?.sessionId || req.query?.sessionId;
    if (sessionId) {
      return `widget_session:${sessionId}`;
    }
    // Fallback to IP
    return `widget_ip:${req.ip}`;
  },
});

/**
 * Live chat polling requests (staff dashboard and widget updates)
 */
const isLiveChatPolling = (req) => {
  const url = req.originalUrl || '';
  return url.startsWith('/api/v1/live-chat/') ||
    (url.startsWith('/api/v1/widget/') && url.split('?')[0].endsWith('/updates'));
};

/**
 * Slow down middleware for gradual response delays
 */
const slowDownMiddleware = slowDown({
  windowMs: 15 * 60 * 1000, // 15 minutes
  delayAfter: 50, // Allow 50 requests per windowMs without delay
  delayMs: () => 500, // Add 500ms delay per request after delayAfter (updated for v2)
  maxDelayMs: 20000, // Maximum delay of 20 seconds
  
  keyGenerator: (req) => {
    const apiKey = req.headers['x-api-key'];
    return apiKey || req.ip;
  },

  // Live chat polls every few seconds (staff dashboard and widget); the
  // per-endpoint rate limiters still apply to it
  skip: (req) => isLiveChatPolling(req),

  // Removed deprecated onLimitReached - use handler instead if needed
  handler: (req, res, next, options) => {
    logger.logSecurity('SLOW_DOWN_TRIGGERED', {
      key: options.keyGenerator(req),
      ip: req.ip,
      method: req.method,
      url: req.originalUrl,
    });
    next();
  },
  
  validate: {
    delayMs: false, // Disable deprecation warning
  },
});

/**
 * Adaptive rate limiter based on endpoint
 */
const adaptiveRateLimiter = (req, res, next) => {
  const path = req.path;
  const originalUrl = req.originalUrl || '';
  
  // Apply different rate limits based on endpoint
  // Check both path and originalUrl to handle route mounting
  if (path.startsWith('/v1/chat') || originalUrl.includes('/api/v1/chat') || originalUrl.startsWith('/api/v1/live-chat')) {
    return chatRateLimiter(req, res, next);
  }
  
  if (path.startsWith('/v1/widget') || originalUrl.includes('/api/v1/widget')) {
    return widgetRateLimiter(req, res, next);
  }
  
  // Default rate limiter
  return generalRateLimiter(req, res, next);
};

/**
 * Main rate limiter middleware
 */
const rateLimiter = [slowDownMiddleware, adaptiveRateLimiter];

module.exports = {
  rateLimiter,
  generalRateLimiter,
  chatRateLimiter,
  widgetRateLimiter,
  createRateLimiter,
};
