# API Key Validation Implementation Summary

## Overview
API key validation is implemented using the `validateApiKey` middleware from `src/gateway/middleware/apiKeyValidator.js`. The middleware validates the `X-API-Key` header against the `API_SECRET_KEY` environment variable.

## Implementation Location

### Core Middleware
- **File**: `src/gateway/middleware/apiKeyValidator.js`
- **Function**: `validateApiKey(req, res, next)`
- **Validation**: Compares `X-API-Key` header with `API_SECRET_KEY` from environment variables
- **Security**: Uses constant-time comparison to prevent timing attacks

## Routes WITH API Key Validation ✅

### 1. Chatbot Routes
- **File**: `src/modules/chatbot/routes/chatbotRoutes.js`
- **Path**: `/api/v1/chatbots/*`
- **Line**: 19 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/chatbots` - Create chatbot
  - `GET /api/v1/chatbots` - List chatbots
  - `GET /api/v1/chatbots/:id` - Get chatbot
  - `PUT /api/v1/chatbots/:id` - Update chatbot
  - `PATCH /api/v1/chatbots/:id` - Patch chatbot
  - `DELETE /api/v1/chatbots/:id` - Delete chatbot
  - `POST /api/v1/chatbots/:id/publish` - Publish chatbot
  - `GET /api/v1/chatbots/:id/embed-code` - Get embed code
  - `GET /api/v1/chatbots/:id/conversations` - Get conversations

### 2. Chat Routes
- **File**: `src/modules/chat/routes/chatRoutes.js`
- **Path**: `/api/v1/chat/*`
- **Line**: 14 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/chat/init` - Initialize chat session
  - `POST /api/v1/chat/message` - Send message
  - `GET /api/v1/chat/conversation/:conversationId` - Get conversation history
  - `POST /api/v1/chat/conversation/:conversationId/end` - End conversation

### 3. Document Library Routes
- **File**: `src/modules/library/routes/libraryRoutes.js`
- **Path**: `/api/v1/library/*`
- **Line**: 14 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/library/documents/upload` - Upload documents
  - `GET /api/v1/library/documents` - Get documents
  - `GET /api/v1/library/documents/:documentId` - Get document
  - `PUT /api/v1/library/documents/:documentId` - Update document
  - `DELETE /api/v1/library/documents/:documentId` - Delete document
  - `POST /api/v1/library/documents/:documentId/reprocess` - Reprocess document

### 4. Knowledge Base Routes
- **File**: `src/modules/library/routes/knowledgeBaseRoutes.js`
- **Path**: `/api/v1/chatbots/:chatbotId/knowledge-base/*`
- **Line**: 13 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/chatbots/:chatbotId/knowledge-base/link` - Link documents
  - `GET /api/v1/chatbots/:chatbotId/knowledge-base` - Get knowledge base
  - `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId` - Update link
  - `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink` - Unlink documents
  - `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId` - Unlink single document
  - `POST /api/v1/chatbots/:chatbotId/knowledge-base/search` - Search knowledge base

### 5. Tool Management Routes
- **File**: `src/modules/tools/routes/toolRoutes.js`
- **Path**: `/api/v1/tools/*`
- **Line**: 14 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/tools` - Create tool
  - `GET /api/v1/tools` - Get tools
  - `GET /api/v1/tools/:toolId` - Get tool
  - `PUT /api/v1/tools/:toolId` - Update tool
  - `DELETE /api/v1/tools/:toolId` - Delete tool
  - `POST /api/v1/tools/:toolId/test` - Test tool

### 6. Chatbot-Tool Integration Routes
- **File**: `src/modules/tools/routes/chatbotToolRoutes.js`
- **Path**: `/api/v1/chatbots/:chatbotId/tools/*`
- **Line**: 14 - `router.use(validateApiKey);`
- **Endpoints**:
  - `POST /api/v1/chatbots/:chatbotId/tools/attach` - Attach tool
  - `GET /api/v1/chatbots/:chatbotId/tools` - Get chatbot tools
  - `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId` - Detach tool

## Routes WITHOUT API Key Validation ❌

### 1. Widget Routes (Public API)
- **File**: `src/modules/widget/routes/widgetRoutes.js`
- **Path**: `/api/v1/widget/*`
- **Reason**: Public endpoints for embedded chatbot widgets
- **Protection**: Only rate limiting applied
- **Endpoints**:
  - `GET /api/v1/widget/:chatbotId/config` - Get widget config
  - `POST /api/v1/widget/:chatbotId/chat/init` - Initialize chat
  - `POST /api/v1/widget/:chatbotId/chat/message` - Process message
  - `GET /api/v1/widget/:chatbotId/chat/:conversationId/history` - Get history
  - `POST /api/v1/widget/:chatbotId/chat/:conversationId/end` - End conversation

### 2. Swagger Documentation
- **Path**: `/api/docs`
- **Reason**: API documentation endpoint (public access)

### 3. Health Check
- **Path**: `/health`
- **Reason**: Health monitoring endpoint (public access)

## Required Headers

All protected routes require:
- `X-API-Key`: Must match `API_SECRET_KEY` environment variable
- `X-User-Id`: User identifier (required)

## Configuration

- **Environment Variable**: `API_SECRET_KEY`
- **Config Location**: `src/config/app.js` → `config.security.apiSecretKey`
- **Validation**: Required on application startup (throws error if missing)

## Security Features

1. **Constant-Time Comparison**: Prevents timing attacks
2. **Security Logging**: All authentication attempts are logged
3. **Error Handling**: Graceful error responses for missing/invalid keys
4. **Configuration Validation**: Application fails to start if `API_SECRET_KEY` is missing

## Summary

- **Total Route Files**: 7
- **Protected Routes**: 6 files (all except widget routes)
- **Public Routes**: 1 file (widget routes)
- **Implementation Pattern**: `router.use(validateApiKey)` at the router level

