/**
 * Application Constants
 * Centralized constants and enums for the microservice
 */

// HTTP Status Codes
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};

// API Response Messages
const MESSAGES = {
  // Success messages
  SUCCESS: 'Operation completed successfully',
  CREATED: 'Resource created successfully',
  UPDATED: 'Resource updated successfully',
  DELETED: 'Resource deleted successfully',
  
  // Error messages
  VALIDATION_ERROR: 'Validation error',
  UNAUTHORIZED: 'Unauthorized access',
  FORBIDDEN: 'Access forbidden',
  NOT_FOUND: 'Resource not found',
  CONFLICT: 'Resource already exists',
  RATE_LIMIT_EXCEEDED: 'Rate limit exceeded',
  INTERNAL_ERROR: 'Internal server error',
  SERVICE_UNAVAILABLE: 'Service temporarily unavailable',
  
  // Chatbot specific
  CHATBOT_CREATED: 'Chatbot created successfully',
  CHATBOT_UPDATED: 'Chatbot updated successfully',
  CHATBOT_DELETED: 'Chatbot deleted successfully',
  CHATBOT_PUBLISHED: 'Chatbot published successfully',
  CHATBOT_UNPUBLISHED: 'Chatbot unpublished successfully',
  CHATBOT_NOT_FOUND: 'Chatbot not found',
  EMBED_CODE_GENERATED: 'Embed code generated successfully',
  
  // Chat specific
  MESSAGE_SENT: 'Message sent successfully',
  CONVERSATION_STARTED: 'Conversation started',
  CONVERSATION_ENDED: 'Conversation ended',
  INVALID_MESSAGE: 'Invalid message format',
  
  // Widget specific
  WIDGET_CONFIG_LOADED: 'Widget configuration loaded',
  EMBED_CODE_GENERATED: 'Embed code generated successfully',
};

// Chatbot Configuration Limits
const CHATBOT_LIMITS = {
  TITLE_MIN_LENGTH: 1,
  TITLE_MAX_LENGTH: 100,
  AGENT_NAME_MIN_LENGTH: 1,
  AGENT_NAME_MAX_LENGTH: 50,
  WELCOME_MESSAGE_MIN_LENGTH: 1,
  WELCOME_MESSAGE_MAX_LENGTH: 500,
  PLACEHOLDER_MAX_LENGTH: 100,
  SYSTEM_PROMPT_MAX_LENGTH: 50000,
  CUSTOM_PROMPT_RESPONSE_MAX_LENGTH: 1000,
  MAX_CUSTOM_PROMPTS: 50,
  MAX_MESSAGES_PER_SESSION: 200,
  MIN_INACTIVITY_TIMEOUT: 5, // minutes
  MAX_INACTIVITY_TIMEOUT: 180, // minutes
};

// AI Model Configuration
const AI_MODELS = {
  GPT_4O_MINI: 'gpt-4o-mini',
  GPT_4: 'gpt-4',
  GPT_4_MINI: 'gpt-4-mini',
};

const AI_LIMITS = {
  MIN_TEMPERATURE: 0,
  MAX_TEMPERATURE: 2,
  MIN_MAX_TOKENS: 50,
  MAX_MAX_TOKENS: 1000,
  DEFAULT_TEMPERATURE: 0.7,
  DEFAULT_MAX_TOKENS: 150,
};

// Widget Configuration
const WIDGET_CONFIG = {
  POSITIONS: ['bottom-right', 'bottom-left', 'top-right', 'top-left'],
  SIZES: ['small', 'medium', 'large'],
  DEFAULT_POSITION: 'bottom-right',
  DEFAULT_SIZE: 'medium',
  DEFAULT_PRIMARY_COLOR: '#007bff',
  DEFAULT_PRIMARY_COLOR_HOVER: '#0056b3',
  MIN_BORDER_RADIUS: 0,
  MAX_BORDER_RADIUS: 50,
  DEFAULT_BORDER_RADIUS: 8,
};

// Conversation Status
const CONVERSATION_STATUS = {
  ACTIVE: 'active',
  ENDED: 'ended',
  ABANDONED: 'abandoned',
};

// Message Sender Types
const MESSAGE_SENDER = {
  USER: 'user',
  BOT: 'bot',
};

// Analytics Events
const ANALYTICS_EVENTS = {
  CONVERSATION_STARTED: 'conversation_started',
  CONVERSATION_ENDED: 'conversation_ended',
  MESSAGE_SENT: 'message_sent',
  MESSAGE_RECEIVED: 'message_received',
  WIDGET_LOADED: 'widget_loaded',
  WIDGET_OPENED: 'widget_opened',
  WIDGET_CLOSED: 'widget_closed',
  ERROR_OCCURRED: 'error_occurred',
};

// Rate Limiting
const RATE_LIMITS = {
  GENERAL_API: {
    WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    MAX_REQUESTS: 1000,
  },
  CHAT_API: {
    WINDOW_MS: 1 * 60 * 1000, // 1 minute
    MAX_REQUESTS: 300,
  },
  WIDGET_API: {
    WINDOW_MS: 1 * 60 * 1000, // 1 minute
    MAX_REQUESTS: 200, // Increased for widget endpoints (public, multiple users per IP)
  },
};

// Cache Keys and TTL
const CACHE_KEYS = {
  CHATBOT_CONFIG: (id) => `chatbot:config:${id}`,
  WIDGET_CONFIG: (id) => `widget:config:${id}`,
  CONVERSATION: (id) => `conversation:${id}`,
  USER_SESSION: (sessionId) => `session:${sessionId}`,
  RATE_LIMIT: (key) => `rate_limit:${key}`,
  ANALYTICS: (key) => `analytics:${key}`,
};

const CACHE_TTL = {
  CHATBOT_CONFIG: 3600, // 1 hour
  WIDGET_CONFIG: 3600, // 1 hour
  CONVERSATION: 1800, // 30 minutes
  USER_SESSION: 3600, // 1 hour
  RATE_LIMIT: 900, // 15 minutes
  ANALYTICS: 300, // 5 minutes
};

// WebSocket Events
const SOCKET_EVENTS = {
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  SEND_MESSAGE: 'send_message',
  RECEIVE_MESSAGE: 'receive_message',
  TYPING_START: 'typing_start',
  TYPING_STOP: 'typing_stop',
  ERROR: 'error',
};

// File Upload Limits
const UPLOAD_LIMITS = {
  MAX_FILE_SIZE: 5 * 1024 * 1024, // 5MB
  ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/gif', 'text/plain'],
};

// Validation Patterns
const VALIDATION_PATTERNS = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  UUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  HEX_COLOR: /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/,
  URL: /^https?:\/\/.+/,
  DOMAIN: /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
};

// Error Codes
const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  RESOURCE_CONFLICT: 'RESOURCE_CONFLICT',
  RATE_LIMIT_ERROR: 'RATE_LIMIT_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  EXTERNAL_API_ERROR: 'EXTERNAL_API_ERROR',
  CONFIGURATION_ERROR: 'CONFIGURATION_ERROR',
  CHAT_ERROR: 'CHAT_ERROR',
  WIDGET_ERROR: 'WIDGET_ERROR',
};

// Environment Types
const ENVIRONMENTS = {
  DEVELOPMENT: 'development',
  TESTING: 'test',
  STAGING: 'staging',
  PRODUCTION: 'production',
};

// File Types
const SUPPORTED_FILE_TYPES = {
  PDF: {
    mimeType: 'application/pdf',
    extension: '.pdf',
    description: 'PDF Document'
  },
  TXT: {
    mimeType: 'text/plain',
    extension: '.txt',
    description: 'Text File'
  },
  DOC: {
    mimeType: 'application/msword',
    extension: '.doc',
    description: 'Microsoft Word Document (Legacy)'
  },
  DOCX: {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extension: '.docx',
    description: 'Microsoft Word Document'
  }
};

const ALLOWED_MIME_TYPES = [
  SUPPORTED_FILE_TYPES.PDF.mimeType,
  SUPPORTED_FILE_TYPES.TXT.mimeType,
  SUPPORTED_FILE_TYPES.DOC.mimeType,
  SUPPORTED_FILE_TYPES.DOCX.mimeType,
];

const ALLOWED_FILE_EXTENSIONS = [
  SUPPORTED_FILE_TYPES.PDF.extension,
  SUPPORTED_FILE_TYPES.TXT.extension,
  SUPPORTED_FILE_TYPES.DOC.extension,
  SUPPORTED_FILE_TYPES.DOCX.extension,
];

module.exports = {
  HTTP_STATUS,
  MESSAGES,
  CHATBOT_LIMITS,
  AI_MODELS,
  AI_LIMITS,
  WIDGET_CONFIG,
  CONVERSATION_STATUS,
  MESSAGE_SENDER,
  ANALYTICS_EVENTS,
  RATE_LIMITS,
  CACHE_KEYS,
  CACHE_TTL,
  SOCKET_EVENTS,
  UPLOAD_LIMITS,
  VALIDATION_PATTERNS,
  ERROR_CODES,
  ENVIRONMENTS,
  SUPPORTED_FILE_TYPES,
  ALLOWED_MIME_TYPES,
  ALLOWED_FILE_EXTENSIONS,
};
