/**
 * Swagger/OpenAPI Configuration
 * API documentation setup for the chatbot microservice
 */

const swaggerJsdoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');
const config = require('./app');

// Basic API information
const swaggerDefinition = {
  openapi: '3.0.0',
  info: {
    title: 'Chatbot Microservice API',
    version: '1.0.0',
    description: `
# Chatbot Microservice API

A comprehensive AI-powered chatbot platform with LangChain integration, designed for seamless integration with existing PHP dashboard systems.

## Features
- 🤖 **AI-Powered Conversations** - LangChain integration with OpenAI GPT models
- 📚 **Shared Document Library** - Centralized PDF document management with RAG
- 🔗 **Knowledge Base Linking** - Link documents from library to multiple chatbots
- 🧠 **Vector Search** - Pinecone-powered semantic search and embeddings
- 📄 **PDF Processing** - Background workers for document parsing and chunking
- 🔧 **Easy Integration** - RESTful APIs for PHP dashboard integration
- 🛡️ **Security** - Rate limiting, CORS, and API key authentication
- 📊 **Background Jobs** - Bull queue system for async processing

## Authentication

This API uses API key authentication. Include your API key in the request headers:

**Regular Users:**
\`\`\`
X-API-Key: your_api_key_here
X-User-ID: user_id_from_php_system
\`\`\`

**Admin Users:**
\`\`\`
X-API-Key: your_admin_api_key_here
X-User-ID: admin_user_id_from_admin_list
\`\`\`

**Note:** Admin access requires:
1. Admin API key (ADMIN_API_SECRET_KEY)
2. User ID must be in ADMIN_USER_IDS list
3. Admins can access all resources across all users via the same endpoints

## Rate Limiting

API requests are rate limited:
- **General API**: 100 requests per 15 minutes
- **Chat API**: 30 requests per minute  
- **Widget API**: 60 requests per minute

## Error Handling

All API responses follow a consistent format:

**Success Response:**
\`\`\`json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": { ... },
  "timestamp": "2025-12-12T16:00:00.000Z"
}
\`\`\`

**Error Response:**
\`\`\`json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE",
  "timestamp": "2025-12-12T16:00:00.000Z"
}
\`\`\`

## Status Codes

- **200** - Success
- **201** - Created
- **400** - Bad Request (validation error)
- **401** - Unauthorized (invalid API key)
- **403** - Forbidden (rate limit exceeded)
- **404** - Not Found
- **429** - Too Many Requests
- **500** - Internal Server Error
    `,
    contact: {
      name: 'API Support',
      email: 'support@example.com',
      url: 'https://example.com/support'
    },
    license: {
      name: 'MIT',
      url: 'https://opensource.org/licenses/MIT'
    }
  },
  servers: [
    // Default server - will be dynamically updated based on request
    {
      url: process.env.SWAGGER_SERVER_URL || 
           process.env.RENDER_EXTERNAL_URL || 
           `http://localhost:${config.server.port}`,
      description: 'API Server'
    }
  ],
  components: {
    securitySchemes: {
      ApiKeyAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-API-Key',
        description: 'API key for authentication'
      },
      UserIdAuth: {
        type: 'apiKey',
        in: 'header',
        name: 'X-User-ID',
        description: 'User ID from PHP system'
      }
    },
    schemas: {
      // Common response schemas
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Operation completed successfully' },
          timestamp: { type: 'string', format: 'date-time' },
          data: { type: 'object' }
        }
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Error description' },
          code: { type: 'string', example: 'ERROR_CODE' },
          timestamp: { type: 'string', format: 'date-time' },
          details: { type: 'object' }
        }
      },
      
      // Chatbot schemas
      Chatbot: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'clp1234567890abcdef' },
          userId: { type: 'string', example: 'user_123' },
          title: { type: 'string', example: 'Customer Support Bot' },
          agentName: { type: 'string', example: 'Sarah' },
          welcomeMessage: { type: 'string', example: 'Hello! How can I help you today?' },
          placeholderText: { type: 'string', example: 'Type your message...' },
          appearance: {
            type: 'object',
            properties: {
              primaryColor: { type: 'string', example: '#007bff' },
              primaryColorHover: { type: 'string', example: '#0056b3' },
              fontFamily: { type: 'string', example: 'Arial, sans-serif' },
              borderRadius: { type: 'number', example: 8 }
            }
          },
          settings: {
            type: 'object',
            properties: {
              timezone: { type: 'string', example: 'UTC' },
              inactivityTimeout: { type: 'number', example: 30 },
              enableTypingIndicator: { type: 'boolean', example: true },
              enableSoundNotifications: { type: 'boolean', example: false }
            }
          },
          aiConfig: {
            type: 'object',
            properties: {
              model: { type: 'string', enum: ['gpt-4o-mini', 'gpt-4', 'gpt-4-turbo'] },
              temperature: { type: 'number', minimum: 0, maximum: 2, example: 0.7 },
              maxTokens: { type: 'number', minimum: 50, maximum: 1000, example: 150 },
              systemPrompt: { type: 'string', example: 'You are a helpful customer support assistant.' }
            }
          },
          prompts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                trigger: { type: 'string', example: 'pricing' },
                response: { type: 'string', example: 'Our pricing starts at $9.99/month.' },
                isActive: { type: 'boolean', example: true }
              }
            }
          },
          isActive: { type: 'boolean', example: true },
          isPublished: { type: 'boolean', example: false },
          embedCode: { type: 'string', example: '<script src="..."></script>' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' }
        }
      },
      
      ChatbotCreateRequest: {
        type: 'object',
        required: ['title', 'agentName', 'welcomeMessage'],
        properties: {
          title: { type: 'string', minLength: 1, maxLength: 100, example: 'Customer Support Bot' },
          agentName: { type: 'string', minLength: 1, maxLength: 50, example: 'Sarah' },
          welcomeMessage: { type: 'string', minLength: 1, maxLength: 500, example: 'Hello! How can I help you today?' },
          placeholderText: { type: 'string', maxLength: 100, example: 'Type your message...' },
          primaryColor: { type: 'string', pattern: '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$', example: '#007bff', description: 'Primary Color (hex format)' },
          primaryColorHover: { type: 'string', pattern: '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$', example: '#0056b3', description: 'Primary Color Hover (hex format)' },
          inactivityTimeout: { type: 'number', minimum: 5, maximum: 180, example: 30, description: 'Inactivity Timeout in minutes' },
          timezone: { type: 'string', example: 'UTC', description: 'Time Zone (IANA timezone identifier)' },
          systemPrompt: { type: 'string', maxLength: 50000, example: 'You are a helpful AI assistant. Be friendly, concise, and helpful.', description: 'The AI system prompt (must be at top level, NOT nested in aiConfig). Maximum 50000 characters.' }
        }
      },
      
      // Conversation schemas
      Conversation: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'clp1234567890abcdef' },
          chatbotId: { type: 'string', example: 'clp1234567890abcdef' },
          sessionId: { type: 'string', example: 'sess_1234567890' },
          visitorInfo: {
            type: 'object',
            properties: {
              ip: { type: 'string', example: '192.168.1.1' },
              userAgent: { type: 'string' },
              country: { type: 'string', example: 'US' },
              device: { type: 'string', enum: ['desktop', 'mobile', 'tablet'] }
            }
          },
          status: { type: 'string', enum: ['ACTIVE', 'ENDED', 'ABANDONED'] },
          startedAt: { type: 'string', format: 'date-time' },
          endedAt: { type: 'string', format: 'date-time' },
          duration: { type: 'number', example: 300 }
        }
      },
      
      Message: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'clp1234567890abcdef' },
          conversationId: { type: 'string', example: 'clp1234567890abcdef' },
          sender: { type: 'string', enum: ['USER', 'BOT'] },
          content: { type: 'string', example: 'Hello, I need help with my order.' },
          createdAt: { type: 'string', format: 'date-time' },
          metadata: {
            type: 'object',
            properties: {
              tokens: { type: 'number', example: 15 },
              processingTime: { type: 'number', example: 1200 },
              confidence: { type: 'number', example: 0.95 }
            }
          }
        }
      },

      // Global Prompt schemas
      GlobalPrompt: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'clp1234567890abcdef' },
          userId: { type: 'string', example: 'user_123' },
          name: { type: 'string', example: 'Compliance rules' },
          content: { type: 'string', example: 'Always follow GDPR. Do not request passwords.' },
          isActive: { type: 'boolean', example: true },
          applyToAllChatbots: { type: 'boolean', example: false },
          chatbotIds: { type: 'array', items: { type: 'string' }, example: ['clp_chatbot_1', 'clp_chatbot_2'] },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },

      GlobalPromptCreateRequest: {
        type: 'object',
        required: ['name', 'content'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120, example: 'Company tone' },
          content: { type: 'string', minLength: 1, maxLength: 50000, example: 'You are concise, polite, and professional.' },
          isActive: { type: 'boolean', default: true },
          applyToAllChatbots: { type: 'boolean', default: false },
          chatbotIds: { type: 'array', items: { type: 'string' }, default: [], description: 'Optional: attach prompt to these chatbots' },
        },
      },

      GlobalPromptUpdateRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 120 },
          content: { type: 'string', minLength: 1, maxLength: 50000 },
          isActive: { type: 'boolean' },
          applyToAllChatbots: { type: 'boolean' },
          chatbotIds: { type: 'array', items: { type: 'string' }, description: 'If provided, replaces all attachments' },
        },
      },
      
    }
  },
  security: [
    {
      ApiKeyAuth: [],
      UserIdAuth: []
    }
  ]
};

// Options for swagger-jsdoc
const swaggerOptions = {
  definition: swaggerDefinition,
  apis: [
    './src/app.js',
    './src/modules/*/routes/*.js',
    './src/modules/liveChat/controllers/*.js',
    './src/routes/*.js',
    './docs/api/*.yaml'
  ]
};

// Generate swagger specification
const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Swagger UI options
const swaggerUiOptions = {
  explorer: true,
  swaggerOptions: {
    docExpansion: 'list',
    filter: true,
    showRequestDuration: true,
    tryItOutEnabled: true,
    requestInterceptor: (req) => {
      // Add default headers for testing
      req.headers['X-API-Key'] = req.headers['X-API-Key'] || 'your_api_key_here';
      req.headers['X-User-ID'] = req.headers['X-User-ID'] || 'user_123';
      return req;
    }
  },
  customCss: `
    .swagger-ui .topbar { display: none; }
    .swagger-ui .info { margin: 20px 0; }
    .swagger-ui .info .title { color: #007bff; }
    .swagger-ui .scheme-container { background: #f8f9fa; padding: 15px; border-radius: 5px; }
  `,
  customSiteTitle: 'Chatbot Microservice API Documentation'
};

module.exports = {
  swaggerSpec,
  swaggerUi,
  swaggerUiOptions
};
