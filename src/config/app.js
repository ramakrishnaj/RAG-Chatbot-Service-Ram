/**
 * Application Configuration
 * Centralized configuration management for the microservice
 */

require('dotenv').config();

const config = {
  // Server Configuration
  server: {
    port: parseInt(process.env.PORT, 10) || 3000,
    env: process.env.NODE_ENV || 'development',
    apiVersion: process.env.API_VERSION || 'v1',
  },

  // Database Configuration
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    name: process.env.DB_NAME || 'chatbot_microservice',
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
      max: parseInt(process.env.DB_POOL_MAX, 10) || 20,
      min: parseInt(process.env.DB_POOL_MIN, 10) || 5,
      acquire: parseInt(process.env.DB_POOL_ACQUIRE, 10) || 30000,
      idle: parseInt(process.env.DB_POOL_IDLE, 10) || 10000,
    },
  },

  // Redis Configuration
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB, 10) || 0,
    retryDelayOnFailover: 100,
    maxRetriesPerRequest: 3,
  },

  // Security Configuration
  security: {
    apiSecretKey: process.env.API_SECRET_KEY, // Regular user API key
    adminApiSecretKey: process.env.ADMIN_API_SECRET_KEY, // Admin API key (separate for security)
    adminUserIds: process.env.ADMIN_USER_IDS ? 
      process.env.ADMIN_USER_IDS.split(',').map(id => id.trim()) : [],
    rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000, // 15 minutes
    rateLimitMaxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    adminRateLimitMaxRequests: parseInt(process.env.ADMIN_RATE_LIMIT_MAX_REQUESTS, 10) || 50, // Lower limit for admin
    allowedOrigins: process.env.ALLOWED_ORIGINS ? 
      process.env.ALLOWED_ORIGINS.split(',') : ['*'],
  },

  // LangChain Configuration
  langchain: {
    openaiApiKey: process.env.OPENAI_API_KEY,
    tracingV2: process.env.LANGCHAIN_TRACING_V2 === 'true',
    langchainApiKey: process.env.LANGCHAIN_API_KEY,
    defaultModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    defaultTemperature: parseFloat(process.env.OPENAI_TEMPERATURE) || 0.7,
    defaultMaxTokens: parseInt(process.env.OPENAI_MAX_TOKENS, 10) || 150,
  },

  // Pinecone Configuration
  pinecone: {
    apiKey: process.env.PINECONE_API_KEY,
    indexName: process.env.PINECONE_INDEX_NAME || 'chatbot-knowledge',
    environment: process.env.PINECONE_ENVIRONMENT,
  },

  // Supabase Storage Configuration
  supabase: {
    url: process.env.SUPABASE_URL,
    anonKey: process.env.SUPABASE_ANON_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    storage: {
      bucketName: process.env.SUPABASE_STORAGE_BUCKET || 'chatbot-documents',
    },
  },

  // Job Queue Configuration
  queue: {
    redis: {
      host: process.env.REDIS_QUEUE_HOST || process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_QUEUE_PORT, 10) || parseInt(process.env.REDIS_PORT, 10) || 6379,
      password: process.env.REDIS_QUEUE_PASSWORD || process.env.REDIS_PASSWORD,
      db: parseInt(process.env.REDIS_QUEUE_DB, 10) || 1,
    },
  },

  // Widget Configuration
  widget: {
    cdnUrl: process.env.WIDGET_CDN_URL || 'http://localhost:3000',
    cacheTtl: parseInt(process.env.WIDGET_CACHE_TTL, 10) || 3600, // 1 hour
    allowedDomains: process.env.ALLOWED_ORIGINS ? 
      process.env.ALLOWED_ORIGINS.split(',') : ['*'],
  },

  // PHP Dashboard Integration
  phpIntegration: {
    dashboardUrl: process.env.PHP_DASHBOARD_URL || 'http://localhost:8000',
    apiSecret: process.env.PHP_API_SECRET || 'shared-secret',
    webhookSecret: process.env.WEBHOOK_SECRET || 'webhook-secret',
  },

  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    filePath: process.env.LOG_FILE_PATH || 'logs/app.log',
    maxSize: process.env.LOG_MAX_SIZE || '20m',
    maxFiles: process.env.LOG_MAX_FILES || '14d',
  },

  // Monitoring Configuration
  monitoring: {
    enableMetrics: process.env.ENABLE_METRICS === 'true',
    metricsPath: process.env.METRICS_PATH || '/metrics',
  },

  // Analytics Configuration
  analytics: {
    batchSize: parseInt(process.env.ANALYTICS_BATCH_SIZE, 10) || 100,
    flushInterval: parseInt(process.env.ANALYTICS_FLUSH_INTERVAL, 10) || 30000, // 30 seconds
  },

  // Validation helpers
  isDevelopment: () => config.server.env === 'development',
  isProduction: () => config.server.env === 'production',
  isTest: () => config.server.env === 'test',
};

// Validate required configuration
const validateConfig = () => {
  const required = [
    'database.name',
    'database.username',
    'security.apiSecretKey',
  ];

  const missing = required.filter(key => {
    const value = key.split('.').reduce((obj, prop) => obj?.[prop], config);
    return !value;
  });

  if (missing.length > 0) {
    throw new Error(`Missing required configuration: ${missing.join(', ')}`);
  }

  // Warn about missing optional but important configs
  if (!config.langchain.openaiApiKey) {
    console.warn('⚠️  OPENAI_API_KEY not set - AI features will not work');
  }
};

// Validate configuration on load
validateConfig();

module.exports = config;
