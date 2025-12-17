/**
 * Centralized Logging Utility
 * Winston-based logger with multiple transports and structured logging
 */

const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const config = require('../config/app');

// Custom log format
const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss.SSS',
  }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let logMessage = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    
    // Add metadata if present
    if (Object.keys(meta).length > 0) {
      logMessage += ` | ${JSON.stringify(meta)}`;
    }
    
    return logMessage;
  })
);

// Console format for development
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({
    format: 'HH:mm:ss',
  }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let logMessage = `${timestamp} ${level}: ${message}`;
    
    // Add metadata if present (formatted for readability)
    if (Object.keys(meta).length > 0) {
      logMessage += `\n${JSON.stringify(meta, null, 2)}`;
    }
    
    return logMessage;
  })
);

// Create logs directory if it doesn't exist
const logDir = path.dirname(config.logging.filePath);
require('fs').mkdirSync(logDir, { recursive: true });

// Configure transports
const transports = [];

// Console transport (always enabled in development)
if (config.isDevelopment()) {
  transports.push(
    new winston.transports.Console({
      format: consoleFormat,
      level: config.logging.level,
    })
  );
}

// File transport with rotation
transports.push(
  new DailyRotateFile({
    filename: config.logging.filePath.replace('.log', '-%DATE%.log'),
    datePattern: 'YYYY-MM-DD',
    maxSize: config.logging.maxSize,
    maxFiles: config.logging.maxFiles,
    format: logFormat,
    level: config.logging.level,
  })
);

// Error file transport (errors only)
transports.push(
  new DailyRotateFile({
    filename: config.logging.filePath.replace('.log', '-error-%DATE%.log'),
    datePattern: 'YYYY-MM-DD',
    maxSize: config.logging.maxSize,
    maxFiles: config.logging.maxFiles,
    format: logFormat,
    level: 'error',
  })
);

// Create logger instance
const logger = winston.createLogger({
  level: config.logging.level,
  format: logFormat,
  transports,
  // Don't exit on handled exceptions
  exitOnError: false,
});

// Handle uncaught exceptions and unhandled rejections
logger.exceptions.handle(
  new winston.transports.File({
    filename: path.join(logDir, 'exceptions.log'),
    format: logFormat,
  })
);

logger.rejections.handle(
  new winston.transports.File({
    filename: path.join(logDir, 'rejections.log'),
    format: logFormat,
  })
);

// Add custom methods for structured logging
logger.logRequest = (req, res, responseTime) => {
  const logData = {
    method: req.method,
    url: req.originalUrl,
    statusCode: res.statusCode,
    responseTime: `${responseTime}ms`,
    userAgent: req.get('User-Agent'),
    ip: req.ip || req.connection.remoteAddress,
  };

  if (res.statusCode >= 400) {
    logger.warn('HTTP Request', logData);
  } else {
    logger.info('HTTP Request', logData);
  }
};

logger.logError = (error, context = {}) => {
  logger.error('Application Error', {
    message: error.message,
    stack: error.stack,
    ...context,
  });
};

logger.logDatabase = (query, duration, error = null) => {
  const logData = {
    query: query.substring(0, 200), // Truncate long queries
    duration: `${duration}ms`,
  };

  if (error) {
    logger.error('Database Query Error', { ...logData, error: error.message });
  } else if (duration > 1000) {
    logger.warn('Slow Database Query', logData);
  } else {
    logger.debug('Database Query', logData);
  }
};

logger.logChat = (chatbotId, sessionId, message, metadata = {}) => {
  logger.info('Chat Message', {
    chatbotId,
    sessionId,
    messageLength: message.length,
    ...metadata,
  });
};

logger.logAnalytics = (event, data = {}) => {
  logger.info('Analytics Event', {
    event,
    timestamp: new Date().toISOString(),
    ...data,
  });
};

// Performance logging
logger.startTimer = (label) => {
  const start = process.hrtime.bigint();
  return {
    end: (metadata = {}) => {
      const end = process.hrtime.bigint();
      const duration = Number(end - start) / 1000000; // Convert to milliseconds
      
      logger.info(`Performance: ${label}`, {
        duration: `${duration.toFixed(2)}ms`,
        ...metadata,
      });
      
      return duration;
    },
  };
};

// Health check logging
logger.logHealth = (service, status, details = {}) => {
  const logData = {
    service,
    status,
    timestamp: new Date().toISOString(),
    ...details,
  };

  if (status === 'healthy') {
    logger.info('Health Check', logData);
  } else {
    logger.error('Health Check Failed', logData);
  }
};

// Security logging
logger.logSecurity = (event, details = {}) => {
  logger.warn('Security Event', {
    event,
    timestamp: new Date().toISOString(),
    ...details,
  });
};

// Export logger with custom methods
module.exports = logger;
