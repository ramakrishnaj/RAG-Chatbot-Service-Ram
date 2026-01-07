# Complete API Endpoints Documentation

## 📋 Table of Contents
1. [What We've Accomplished](#what-weve-accomplished)
2. [Authentication](#authentication)
3. [System Endpoints](#system-endpoints)
4. [Chatbot Management](#chatbot-management)
5. [Chat API](#chat-api)
6. [Widget API (Public)](#widget-api-public)
7. [Document Library](#document-library)
8. [Knowledge Base](#knowledge-base)
9. [Tool Management](#tool-management)
10. [Chatbot-Tool Integration](#chatbot-tool-integration)

---

## What We've Accomplished

### ✅ Recent Achievements
1. **Tool Execution Enhancement**
   - Implemented support for multiple body formats: JSON, form data, multipart/form-data, raw text, XML
   - Fixed FormData handling for Node.js native `fetch` compatibility
   - Added comprehensive error logging for tool execution

2. **RAG Retrieval Audit Trail**
   - Created `RAGRetrieval` model to track all knowledge base retrievals
   - Tracks query, retrieved chunks, documents searched, similarity scores, duration, and status
   - Integrated with conversation history for complete audit trail

3. **System Prompt Enhancement**
   - Increased character limit from 2,000 to 50,000 characters
   - Updated validation, Swagger docs, and error messages

4. **Chatbot Creation Fixes**
   - Fixed `systemPrompt` handling (top-level vs nested)
   - Corrected `appearance` and `settings` object structure
   - Updated Swagger documentation to match implementation

5. **Database Management**
   - Created scripts for clearing Render database
   - Documented database connection methods

---

## Authentication

### API Key Validation
- **Middleware**: `validateApiKey` from `src/gateway/middleware/apiKeyValidator.js`
- **Required Headers**:
  - `X-API-Key`: Must match `API_SECRET_KEY` environment variable
  - `X-User-Id`: User identifier (required for most endpoints)
- **Security**: Constant-time comparison to prevent timing attacks
- **Protected Routes**: All routes except Widget API and system endpoints

---

## System Endpoints

### `GET /health`
- **Purpose**: Comprehensive service health check
- **Auth**: None (public)
- **Response**: 
  - Service status, uptime
  - Database connection status
  - Redis connection status
  - LangChain initialization status
  - Supabase Storage status
  - Queue and Worker status
- **Use Case**: Monitoring, load balancer health checks

### `GET /version`
- **Purpose**: Service version and environment info
- **Auth**: None (public)
- **Response**: Version, environment, Node.js version, API version

### `GET /`
- **Purpose**: Service status and documentation links
- **Auth**: None (public)
- **Response**: Basic service info with links to Swagger docs

### `GET /api/docs`
- **Purpose**: Interactive Swagger API documentation
- **Auth**: None (public)
- **Features**: Dynamic server URL detection for Render deployment

### `GET /api/docs.json`
- **Purpose**: Swagger specification in JSON format
- **Auth**: None (public)

---

## Chatbot Management

**Base Path**: `/api/v1/chatbots`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/chatbot/routes/chatbotRoutes.js`

### `POST /api/v1/chatbots`
- **Purpose**: Create a new chatbot
- **Auth**: ✅ Required
- **Request Body**:
  - `title` (string, required): Chatbot title
  - `agentName` (string, required, max 50 chars): Agent name
  - `welcomeMessage` (string, required): Welcome message
  - `placeholderText` (string, optional): Input placeholder
  - `systemPrompt` (string, optional, max 50000 chars): AI system prompt (top-level)
  - `appearance` (object, optional): Appearance settings
    - `primaryColor` (string): Hex color
    - `primaryColorHover` (string): Hex color
  - `settings` (object, optional): Settings
    - `inactivityTimeout` (number): Minutes
    - `timezone` (string): Timezone
  - `aiConfig` (object, optional): AI configuration
    - `model` (string): Model name
    - `temperature` (number): Temperature (0-1)
- **Response**: Created chatbot object

### `GET /api/v1/chatbots`
- **Purpose**: List user's chatbots (paginated)
- **Auth**: ✅ Required
- **Query Parameters**:
  - `page` (number, default: 1): Page number
  - `limit` (number, default: 10): Items per page
  - `search` (string, optional): Search term
  - `isActive` (boolean, optional): Filter by active status
  - `isPublished` (boolean, optional): Filter by published status
- **Response**: Paginated list of chatbots

### `GET /api/v1/chatbots/:id`
- **Purpose**: Get chatbot details
- **Auth**: ✅ Required
- **Response**: Complete chatbot object with relations

### `PUT /api/v1/chatbots/:id`
- **Purpose**: Update chatbot configuration (full update)
- **Auth**: ✅ Required
- **Request Body**: Same as POST (all fields)
- **Response**: Updated chatbot object

### `PATCH /api/v1/chatbots/:id`
- **Purpose**: Partially update chatbot (partial update)
- **Auth**: ✅ Required
- **Request Body**: Any subset of chatbot fields
- **Response**: Updated chatbot object

### `DELETE /api/v1/chatbots/:id`
- **Purpose**: Delete chatbot
- **Auth**: ✅ Required
- **Response**: Success message
- **Cascade**: Deletes related conversations, messages, tool calls, RAG retrievals, chatbot tools, chatbot documents

### `POST /api/v1/chatbots/:id/publish`
- **Purpose**: Publish/unpublish chatbot
- **Auth**: ✅ Required
- **Request Body**:
  - `isPublished` (boolean): Publish status
- **Response**: Updated chatbot with embed code

### `GET /api/v1/chatbots/:id/embed-code`
- **Purpose**: Generate embed code for chatbot
- **Auth**: ✅ Required
- **Response**: Embed code HTML snippet

### `GET /api/v1/chatbots/:id/conversations`
- **Purpose**: Get chatbot's conversations
- **Auth**: ✅ Required
- **Query Parameters**:
  - `page` (number, default: 1)
  - `limit` (number, default: 10)
  - `status` (string, optional): Filter by status (ACTIVE, ENDED, ABANDONED)
- **Response**: Paginated list of conversations

---

## Chat API

**Base Path**: `/api/v1/chat`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/chat/routes/chatRoutes.js`

### `POST /api/v1/chat/init`
- **Purpose**: Initialize chat session
- **Auth**: ✅ Required
- **Request Body**:
  - `chatbotId` (string, required): Chatbot ID
  - `sessionId` (string, optional): Existing session ID
  - `visitorInfo` (object, optional): Visitor information
- **Response**: 
  - `conversationId`: New conversation ID
  - `sessionId`: Session ID
  - `chatbot`: Chatbot configuration
  - `welcomeMessage`: Welcome message

### `POST /api/v1/chat/message`
- **Purpose**: Send chat message with AI response
- **Auth**: ✅ Required
- **Request Body**:
  - `conversationId` (string, required): Conversation ID
  - `message` (string, required): User message
  - `metadata` (object, optional): Additional metadata
- **Response**:
  - `messageId`: Created message ID
  - `response`: AI response message
  - `toolCalls`: Array of tool calls executed (if any)
  - `ragRetrievals`: Array of RAG retrievals (if any)
- **Features**:
  - LangChain integration with tools
  - RAG retrieval from knowledge base
  - Tool execution tracking
  - RAG retrieval tracking

### `GET /api/v1/chat/conversation/:conversationId`
- **Purpose**: Get conversation history
- **Auth**: ✅ Required
- **Response**:
  - `conversation`: Conversation details
  - `messages`: Array of messages with:
    - `toolCalls`: Tool calls for each message
    - `ragRetrievals`: RAG retrievals for each message
  - `stats`:
    - `totalMessages`: Total message count
    - `totalToolCalls`: Total tool calls
    - `totalRAGRetrievals`: Total RAG retrievals

### `POST /api/v1/chat/conversation/:conversationId/end`
- **Purpose**: End conversation
- **Auth**: ✅ Required
- **Response**: Updated conversation with end timestamp

---

## Widget API (Public)

**Base Path**: `/api/v1/widget`  
**Auth**: ❌ No API key required (public)  
**Rate Limiting**: ✅ Applied (widget-specific rate limiter)  
**Route File**: `src/modules/widget/routes/widgetRoutes.js`

### `GET /api/v1/widget/:chatbotId/config`
- **Purpose**: Get chatbot configuration for widget
- **Auth**: ❌ Public
- **Response**: Chatbot configuration (appearance, settings, etc.)

### `POST /api/v1/widget/:chatbotId/chat/init`
- **Purpose**: Initialize widget chat session
- **Auth**: ❌ Public
- **Request Body**:
  - `sessionId` (string, optional): Existing session ID
  - `visitorInfo` (object, optional): Visitor information
- **Response**: Conversation ID and chatbot config

### `POST /api/v1/widget/:chatbotId/chat/message`
- **Purpose**: Process chat message from widget
- **Auth**: ❌ Public
- **Request Body**:
  - `conversationId` (string, required): Conversation ID
  - `message` (string, required): User message
- **Response**: AI response message

### `GET /api/v1/widget/:chatbotId/chat/:conversationId/history`
- **Purpose**: Get conversation history (optional)
- **Auth**: ❌ Public
- **Response**: Conversation messages

### `POST /api/v1/widget/:chatbotId/chat/:conversationId/end`
- **Purpose**: End conversation
- **Auth**: ❌ Public
- **Response**: Success message

---

## Document Library

**Base Path**: `/api/v1/library`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/library/routes/libraryRoutes.js`

### `POST /api/v1/library/documents/upload`
- **Purpose**: Upload documents to library (PDF, DOC, DOCX, TXT)
- **Auth**: ✅ Required
- **Content-Type**: `multipart/form-data`
- **Request**:
  - `documents` (file[], required): Up to 10 files
  - `title` (string, optional): Document title
  - `description` (string, optional): Document description
  - `tags` (string[], optional): Document tags
- **Response**: Array of uploaded documents
- **Processing**: Documents are automatically processed (text extraction, chunking, embedding)

### `GET /api/v1/library/documents`
- **Purpose**: Get user's document library
- **Auth**: ✅ Required
- **Query Parameters**:
  - `page` (number, default: 1)
  - `limit` (number, default: 10)
  - `search` (string, optional): Search term
  - `status` (string, optional): Filter by status (PENDING, PROCESSING, COMPLETED, FAILED)
- **Response**: Paginated list of documents

### `GET /api/v1/library/documents/public`
- **Purpose**: Browse public documents from all users
- **Auth**: ✅ Required
- **Query Parameters**: Same as above
- **Response**: Paginated list of public documents

### `GET /api/v1/library/documents/:documentId`
- **Purpose**: Get specific document details
- **Auth**: ✅ Required
- **Response**: Complete document object with processing status

### `PUT /api/v1/library/documents/:documentId`
- **Purpose**: Update document details
- **Auth**: ✅ Required
- **Request Body**:
  - `title` (string, optional)
  - `description` (string, optional)
  - `tags` (string[], optional)
- **Response**: Updated document

### `DELETE /api/v1/library/documents/:documentId`
- **Purpose**: Delete document from library
- **Auth**: ✅ Required
- **Response**: Success message
- **Cascade**: Removes from storage and unlinks from chatbots

### `POST /api/v1/library/documents/:documentId/reprocess`
- **Purpose**: Reprocess document (regenerate embeddings)
- **Auth**: ✅ Required
- **Response**: Processing status
- **Use Case**: Regenerate embeddings after document update

---

## Knowledge Base

**Base Path**: `/api/v1/chatbots/:chatbotId/knowledge-base`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/library/routes/knowledgeBaseRoutes.js`

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/link`
- **Purpose**: Link documents to chatbot's knowledge base
- **Auth**: ✅ Required
- **Request Body**:
  - `documentIds` (string[], required): Array of document IDs
  - `priority` (number, optional, 1-10): Priority level (default: 5)
  - `config` (object, optional): Link-specific configuration
- **Response**: Array of created links

### `GET /api/v1/chatbots/:chatbotId/knowledge-base`
- **Purpose**: Get chatbot's linked documents
- **Auth**: ✅ Required
- **Query Parameters**:
  - `isActive` (boolean, optional): Filter by active status
- **Response**: Array of linked documents with metadata

### `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId`
- **Purpose**: Update document link settings
- **Auth**: ✅ Required
- **Request Body**:
  - `isActive` (boolean, optional)
  - `priority` (number, optional, 1-10)
  - `config` (object, optional)
- **Response**: Updated link

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink`
- **Purpose**: Unlink documents from chatbot (bulk)
- **Auth**: ✅ Required
- **Request Body**:
  - `documentIds` (string[], required): Array of document IDs to unlink
- **Response**: Success message

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId`
- **Purpose**: Unlink single document from chatbot
- **Auth**: ✅ Required
- **Response**: Success message

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/search`
- **Purpose**: Search within chatbot's knowledge base
- **Auth**: ✅ Required
- **Request Body**:
  - `query` (string, required): Search query
  - `limit` (number, optional, default: 5): Number of results
  - `minScore` (number, optional): Minimum similarity score
- **Response**: Array of relevant chunks with similarity scores

---

## Tool Management

**Base Path**: `/api/v1/tools`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/tools/routes/toolRoutes.js`

### `POST /api/v1/tools`
- **Purpose**: Create a new tool
- **Auth**: ✅ Required
- **Request Body**:
  - `name` (string, required): Tool name (unique per user)
  - `displayName` (string, required): Display name
  - `description` (string, required): Tool description
  - `category` (string, required): `CUSTOM` or `EXTERNAL`
  - `schema` (object, required): JSON Schema for parameters
    - Properties with `x-parameter-location`: `query`, `path`, `header`, `body`
  - `config` (object, required): Tool configuration
    - `endpoint` (string, required for EXTERNAL): API endpoint URL
    - `method` (string, optional): HTTP method (default: POST)
    - `headers` (object, optional): HTTP headers
    - `timeout` (number, optional): Timeout in seconds (1-300, default: 30)
    - `bodyFormat` (string, optional): `json`, `form`, `multipart`, `raw`, `xml`
    - `contentType` (string, optional): Content-Type header
    - `rawBodyKey` (string, optional): Key for raw body format
  - `isActive` (boolean, optional): Active status (default: true)
  - `isPublic` (boolean, optional): Public sharing (default: false)
- **Response**: Created tool object

### `GET /api/v1/tools`
- **Purpose**: Get user's tools
- **Auth**: ✅ Required
- **Query Parameters**:
  - `page` (number, default: 1)
  - `limit` (number, default: 10)
  - `category` (string, optional): Filter by category
  - `isActive` (boolean, optional): Filter by active status
  - `isPublic` (boolean, optional): Filter by public status
  - `search` (string, optional): Search term
- **Response**: Paginated list of tools

### `GET /api/v1/tools/:toolId`
- **Purpose**: Get specific tool
- **Auth**: ✅ Required
- **Response**: Complete tool object

### `PUT /api/v1/tools/:toolId`
- **Purpose**: Update tool
- **Auth**: ✅ Required
- **Request Body**: Same as POST (all fields)
- **Response**: Updated tool object

### `DELETE /api/v1/tools/:toolId`
- **Purpose**: Delete tool
- **Auth**: ✅ Required
- **Response**: Success message
- **Cascade**: Removes from chatbot tools and tool calls

### `POST /api/v1/tools/:toolId/test`
- **Purpose**: Test tool execution
- **Auth**: ✅ Required
- **Request Body**:
  - `parameters` (object, required): Test parameters
- **Response**:
  - `success`: Execution status
  - `result`: Tool execution result
  - `duration`: Execution time in ms
  - `error`: Error message (if failed)

---

## Chatbot-Tool Integration

**Base Path**: `/api/v1/chatbots/:chatbotId/tools`  
**Auth**: ✅ API Key + User ID required  
**Route File**: `src/modules/tools/routes/chatbotToolRoutes.js`

### `POST /api/v1/chatbots/:chatbotId/tools/attach`
- **Purpose**: Attach tool to chatbot
- **Auth**: ✅ Required
- **Request Body**:
  - `toolId` (string, required): Tool ID to attach
  - `isEnabled` (boolean, optional): Enable status (default: true)
  - `priority` (number, optional, 1-10): Priority level (default: 5)
  - `config` (object, optional): Chatbot-specific tool config
- **Response**: Created chatbot-tool link

### `GET /api/v1/chatbots/:chatbotId/tools`
- **Purpose**: Get chatbot's attached tools
- **Auth**: ✅ Required
- **Query Parameters**:
  - `isEnabled` (boolean, optional): Filter by enabled status
- **Response**: Array of attached tools with configuration

### `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId`
- **Purpose**: Detach tool from chatbot
- **Auth**: ✅ Required
- **Response**: Success message

---

## Key Features

### 🔧 Tool Execution
- **Multiple Body Formats**: JSON, form data, multipart/form-data, raw text, XML
- **Parameter Handling**: Query params, path params, headers, body
- **URL Template Substitution**: Dynamic URL building
- **Timeout Management**: Configurable timeouts (1-300 seconds)
- **Error Handling**: Comprehensive error logging and responses
- **Execution Tracking**: All tool calls are logged with `ToolCall` records

### 📚 RAG (Retrieval-Augmented Generation)
- **Document Processing**: Automatic text extraction, chunking, embedding
- **Vector Search**: Pinecone integration for semantic search
- **Context Retrieval**: Retrieves relevant chunks based on user query
- **Retrieval Tracking**: All RAG retrievals are logged with `RAGRetrieval` records
- **Knowledge Base Linking**: Link multiple documents to chatbots

### 💬 Chat Features
- **LangChain Integration**: LLM-based responses with tool selection
- **Real-time Communication**: Socket.IO support (configured)
- **Conversation History**: Complete message history with tool calls and RAG retrievals
- **Session Management**: Session-based conversation tracking

### 🔐 Security
- **API Key Validation**: Constant-time comparison
- **Rate Limiting**: Configurable rate limits per endpoint
- **CORS**: Configurable CORS policies
- **Input Validation**: Joi validation schemas for all endpoints

---

## Response Format

### Success Response
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... },
  "timestamp": "2025-01-01T12:00:00.000Z"
}
```

### Error Response
```json
{
  "success": false,
  "message": "Error message",
  "code": "ERROR_CODE",
  "details": { ... },
  "timestamp": "2025-01-01T12:00:00.000Z"
}
```

---

## Rate Limiting

- **Default**: 100 requests per 15 minutes per IP
- **Widget Endpoints**: Separate rate limiter (more lenient)
- **Configurable**: Via environment variables

---

## Database Models

### Core Models
- `Chatbot`: Chatbot configuration
- `Conversation`: Chat sessions
- `Message`: Chat messages
- `Document`: Document library
- `Tool`: External tools
- `ChatbotTool`: Tool-chatbot links
- `ChatbotDocument`: Document-chatbot links

### Tracking Models
- `ToolCall`: Tool execution tracking
- `RAGRetrieval`: RAG retrieval tracking
- `DailyAnalytics`: Analytics aggregation

---

## Environment Variables

See `.env.example` for complete list. Key variables:
- `DATABASE_URL`: PostgreSQL connection string
- `API_SECRET_KEY`: API authentication key
- `OPENAI_API_KEY`: OpenAI API key for LLM
- `PINECONE_API_KEY`: Pinecone API key
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Supabase Storage
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`: Redis (optional)

---

## Next Steps / TODO

- [ ] Complete Bunny.net Storage migration (replacing Supabase)
- [ ] Add analytics endpoints
- [ ] Implement WebSocket real-time chat
- [ ] Add webhook support
- [ ] Implement conversation export
- [ ] Add bulk operations

