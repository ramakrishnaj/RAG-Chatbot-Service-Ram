/**
 * Request Logging Middleware
 * Custom request/response logging with performance tracking
 */

const logger = require('../../utils/logger');

/**
 * Request logging middleware
 */
const requestLogger = (req, res, next) => {
  const startTime = process.hrtime.bigint();
  
  // Log request start
  logger.info('Request started', {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip || req.connection.remoteAddress,
    userAgent: req.get('User-Agent'),
    contentLength: req.get('Content-Length'),
    timestamp: new Date().toISOString(),
  });

  // Override res.end to capture response details
  const originalEnd = res.end;
  
  res.end = function(chunk, encoding) {
    // Calculate response time
    const endTime = process.hrtime.bigint();
    const responseTime = Number(endTime - startTime) / 1000000; // Convert to milliseconds

    // Log response
    logger.logRequest(req, res, responseTime);

    // Call original end method
    originalEnd.call(this, chunk, encoding);
  };

  next();
};

module.exports = { requestLogger };
