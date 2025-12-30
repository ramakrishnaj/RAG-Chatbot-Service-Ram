# Complete API Endpoints Overview

This document provides a comprehensive overview of all API endpoints in the RAG Chatbot Service, their functionality, request/response patterns, and how they work together.

## Table of Contents
1. [Authentication & Security](#authentication--security)
2. [System Endpoints](#system-endpoints)
3. [Chatbot Management](#chatbot-management)
4. [Document Library](#document-library)
5. [Knowledge Base](#knowledge-base)
6. [Chat API](#chat-api)
7. [Widget API](#widget-api)
8. [Tool Management](#tool-management)
9. [Chatbot-Tool Integration](#chatbot-tool-integration)

---

## Authentication & Security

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
- **Response**: Service status, uptime, database/Redis/LangChain/Supabase/Queue/Worker status
- **Use Case**: Monitoring, load balancer health checks

### `GET /version`
- **Purpose**: Service version and environment info
- **Auth**: None (public)
- **Response**: Version, environment, build info

### `GET /`
- **Purpose**: Service status and documentation links
- **Auth**: None (public)
- **Response**: Basic service info with links to Swagger docs

### `GET /api/docs`
- **Purpose**: Interactive Swagger API documentation
- **Auth**: None (public)
- **Features**: Dynamic server URL detection for Render deployment

---

## Chatbot Management

**Base Path**: `/api/v1/chatbots`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/chatbot/routes/chatbotRoutes.js`

### `POST /api/v1/chatbots`
- **Purpose**: Create a new chatbot
- **Validation**: `validateCreateChatbot` (Joi schema)
- **Required Fields**: `title`, `agentName`, `welcomeMessage`
- **Optional Fields**: `placeholderText`, `primaryColor`, `primaryColorHover`, `inactivityTimeout`, `timezone`, `systemPrompt`
- **Response**: Created chatbot object with ID
- **Flow**: Creates chatbot record in database with default settings

### `GET /api/v1/chatbots`
- **Purpose**: List user's chatbots (paginated)
- **Validation**: `validateListChatbots`
- **Query Params**: `page`, `limit`, `search`, `status`, `sortBy`, `sortOrder`
- **Response**: Paginated list of chatbots with metadata
- **Access Control**: Only returns chatbots owned by the user

### `GET /api/v1/chatbots/:id`
- **Purpose**: Get specific chatbot details
- **Response**: Full chatbot object with all configuration
- **Access Control**: Only returns chatbot if owned by user

### `PUT /api/v1/chatbots/:id`
- **Purpose**: Update chatbot configuration (full update)
- **Validation**: `validateUpdateChatbot`
- **Response**: Updated chatbot object
- **Access Control**: Only owner can update

### `PATCH /api/v1/chatbots/:id`
- **Purpose**: Partial update of chatbot
- **Response**: Updated chatbot object
- **Access Control**: Only owner can update

### `DELETE /api/v1/chatbots/:id`
- **Purpose**: Delete chatbot
- **Response**: Success message
- **Access Control**: Only owner can delete
- **Cascade**: May delete related conversations, links, etc.

### `POST /api/v1/chatbots/:id/publish`
- **Purpose**: Publish/unpublish chatbot
- **Validation**: `validatePublishChatbot`
- **Body**: `{ isPublished: boolean }`
- **Response**: Updated chatbot with publish status
- **Use Case**: Control chatbot visibility for widget embedding

### `GET /api/v1/chatbots/:id/embed-code`
- **Purpose**: Generate embed code for chatbot widget
- **Response**: HTML/JavaScript embed code snippet
- **Use Case**: Embed chatbot on external websites

### `GET /api/v1/chatbots/:id/conversations`
- **Purpose**: Get all conversations for a chatbot
- **Query Params**: `page`, `limit`
- **Response**: Paginated list of conversations
- **Access Control**: Only owner can view conversations

---

## Document Library

**Base Path**: `/api/v1/library`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/library/routes/libraryRoutes.js`

### `POST /api/v1/library/documents/upload`
- **Purpose**: Upload documents to user's library
- **Content-Type**: `multipart/form-data`
- **Field Name**: `documents` (supports multiple files)
  - **Standard Format**: `documents=@file1.txt`, `documents=@file2.txt`
  - **PHP Array Format**: `documents[0]=@file1.txt`, `documents[1]=@file2.txt`
- **Form Fields**:
  - `documents`: File(s) to upload (max 10 files, 10MB each)
  - `title`: Optional user-friendly title
  - `description`: Optional description
  - `tags`: Optional JSON array of tags (string format)
  - `isPublic`: Boolean (default: false) - Make document publicly accessible
- **Allowed Types**: PDF, TXT, DOC, DOCX
- **Flow**:
  1. Files uploaded to Supabase Storage
  2. Document records created in database with status `UPLOADED`
  3. Documents queued for processing (embeddings generation)
  4. Background worker processes documents (extract text, chunk, generate embeddings, store in Pinecone)
  5. Document status updated to `COMPLETED` when done
- **Response**: Array of uploaded documents with IDs, status, storage URLs
- **Access Control**: Documents belong to the user who uploaded them

### `GET /api/v1/library/documents`
- **Purpose**: Get user's document library (with optional public documents)
- **Query Params**:
  - `page`: Page number (default: 1)
  - `limit`: Items per page (default: 20)
  - `search`: Search in title, filename, description
  - `status`: Filter by status (`UPLOADED`, `PROCESSING`, `COMPLETED`, `FAILED`)
  - `tags`: Filter by tags
  - `includePublic`: Include public documents from other users (default: true)
  - `sortBy`: Sort field (default: `createdAt`)
  - `sortOrder`: `asc` or `desc` (default: `desc`)
- **Response**: Paginated list of documents
- **Access Control**:
  - Returns user's own documents (public or private)
  - If `includePublic=true`, also returns public documents from other users
  - Each document includes `isOwner` and `ownerId` fields

### `GET /api/v1/library/documents/public`
- **Purpose**: Browse only public documents from all users
- **Query Params**: Same as `GET /documents` (except `includePublic` is ignored)
- **Response**: Paginated list of public documents
- **Access Control**: Only returns documents where `isPublic=true` and `status=COMPLETED`

### `GET /api/v1/library/documents/:documentId`
- **Purpose**: Get specific document details
- **Response**: Full document object with metadata
- **Access Control**:
  - User can access their own documents
  - User can access public documents from others
  - `downloadUrl` only included if user owns the document
  - Includes `isOwner` and `ownerId` fields

### `PUT /api/v1/library/documents/:documentId`
- **Purpose**: Update document details
- **Body**: `title`, `description`, `tags`, `isPublic`
- **Response**: Updated document object
- **Access Control**: Only owner can update

### `DELETE /api/v1/library/documents/:documentId`
- **Purpose**: Delete document from library
- **Response**: Success message
- **Access Control**: Only owner can delete
- **Cascade**: Deletes from Supabase Storage, Pinecone vectors, and database

### `POST /api/v1/library/documents/:documentId/reprocess`
- **Purpose**: Reprocess document (regenerate embeddings)
- **Response**: Success message with new processing status
- **Access Control**: Only owner can reprocess
- **Flow**: Re-queues document for processing

---

## Knowledge Base

**Base Path**: `/api/v1/chatbots/:chatbotId/knowledge-base`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/library/routes/knowledgeBaseRoutes.js`

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/link`
- **Purpose**: Link documents to chatbot's knowledge base
- **Body**:
  - `documentIds`: Array of document IDs to link
  - `priority`: Optional priority (default: 1)
  - `config`: Optional configuration object
- **Response**: Array of linked documents with link IDs
- **Access Control**:
  - User must own the chatbot
  - Documents must be: owned by user OR public and completed
  - Skips documents already linked
- **Flow**: Creates `ChatbotDocument` records linking chatbot to documents

### `GET /api/v1/chatbots/:chatbotId/knowledge-base`
- **Purpose**: Get chatbot's linked documents
- **Query Params**: `includeInactive` (default: false)
- **Response**: List of linked documents with metadata
- **Access Control**: User must own the chatbot
- **Response Includes**: Document details, link priority, `isPublic`, `isOwner` flags

### `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId`
- **Purpose**: Update document link settings (priority, config, active status)
- **Body**: `priority`, `config`, `isActive`
- **Response**: Updated link object
- **Access Control**: User must own the chatbot

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink`
- **Purpose**: Unlink multiple documents from chatbot (bulk)
- **Body**: 
  - `documentIds`: Array of document IDs, OR
  - `linkIds`: Array of link IDs
- **Response**: Count of unlinked documents and list of unlinked document details
- **Access Control**: User must own the chatbot
- **Note**: Can unlink any document (own or public) from own chatbot

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId`
- **Purpose**: Unlink single document from chatbot
- **Response**: Unlinked document details
- **Access Control**: User must own the chatbot
- **Note**: Can unlink any document (own or public) from own chatbot

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/search`
- **Purpose**: Search within chatbot's knowledge base
- **Body**: `query` (search text), `limit` (optional, default: 5)
- **Response**: Array of relevant document chunks with similarity scores
- **Access Control**: User must own the chatbot
- **Flow**: 
  1. Generates embedding for query
  2. Searches Pinecone for similar vectors
  3. Returns top matching chunks with metadata

---

## Chat API

**Base Path**: `/api/v1/chat`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/chat/routes/chatRoutes.js`

### `POST /api/v1/chat/init`
- **Purpose**: Initialize a new chat session
- **Validation**: `validateChatInit`
- **Body**: 
  - `chatbotId`: Required
  - `sessionId`: Optional (for resuming sessions)
- **Response**: `conversationId`, `sessionId`, chatbot info
- **Flow**: Creates new conversation record in database

### `POST /api/v1/chat/message`
- **Purpose**: Send message in conversation and get AI response
- **Validation**: `validateSendMessage`
- **Body**:
  - `conversationId`: Required
  - `message`: Required (max 1000 characters)
- **Response**: AI response, conversation ID, message history
- **Flow**:
  1. Validates conversation exists and is active
  2. Saves user message to database
  3. Retrieves relevant context from knowledge base (RAG)
  4. Calls OpenAI API with context and conversation history
  5. Saves AI response to database
  6. Returns response to user
- **RAG Integration**: Uses linked documents from chatbot's knowledge base

### `GET /api/v1/chat/conversation/:conversationId`
- **Purpose**: Get conversation history
- **Validation**: `validateConversationId`
- **Response**: Full conversation with all messages
- **Access Control**: User must own the conversation

### `POST /api/v1/chat/conversation/:conversationId/end`
- **Purpose**: End conversation
- **Validation**: `validateConversationId`
- **Response**: Success message
- **Flow**: Marks conversation as ended in database

---

## Widget API

**Base Path**: `/api/v1/widget`  
**Auth**: None (public endpoints, rate-limited)  
**Route File**: `src/modules/widget/routes/widgetRoutes.js`

### `GET /api/v1/widget/:chatbotId/config`
- **Purpose**: Get chatbot configuration for widget
- **Auth**: None (public)
- **Response**: Widget-specific config (title, agent name, welcome message, appearance, settings)
- **Access Control**: Only returns if chatbot is published and active

### `POST /api/v1/widget/:chatbotId/chat/init`
- **Purpose**: Initialize chat session for widget
- **Auth**: None (public)
- **Body**: `sessionId`, `metadata` (optional)
- **Response**: Conversation ID, session ID, chatbot info
- **Access Control**: Only works if chatbot is published and active

### `POST /api/v1/widget/:chatbotId/chat/message`
- **Purpose**: Process chat message from widget
- **Auth**: None (public)
- **Body**: `conversationId`, `message`
- **Response**: AI response
- **Access Control**: Only works if chatbot is published and active
- **Rate Limiting**: Applied via `widgetRateLimiter` middleware

### `GET /api/v1/widget/:chatbotId/chat/:conversationId/history`
- **Purpose**: Get conversation history for widget
- **Auth**: None (public)
- **Response**: Conversation messages
- **Access Control**: Only works if chatbot is published and active

### `POST /api/v1/widget/:chatbotId/chat/:conversationId/end`
- **Purpose**: End conversation from widget
- **Auth**: None (public)
- **Response**: Success message
- **Access Control**: Only works if chatbot is published and active

---

## Tool Management

**Base Path**: `/api/v1/tools`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/tools/routes/toolRoutes.js`

### `POST /api/v1/tools`
- **Purpose**: Create a new tool
- **Validation**: `validateCreateTool`
- **Required Fields**: `name`, `description`, `endpoint`, `method`, `headers`, `body`
- **Response**: Created tool object
- **Use Case**: Create custom API tools for chatbots to use

### `GET /api/v1/tools`
- **Purpose**: Get user's tools
- **Validation**: `validateGetTools`
- **Query Params**: `page`, `limit`, `category`, `search`, `includePublic`
- **Response**: Paginated list of tools
- **Access Control**: Returns user's tools + public tools (if `includePublic=true`)

### `GET /api/v1/tools/:toolId`
- **Purpose**: Get specific tool details
- **Validation**: `validateToolId`
- **Response**: Full tool object
- **Access Control**: Returns tool if owned by user or public

### `PUT /api/v1/tools/:toolId`
- **Purpose**: Update tool
- **Validation**: `validateToolId`, `validateUpdateTool`
- **Response**: Updated tool object
- **Access Control**: Only owner can update

### `DELETE /api/v1/tools/:toolId`
- **Purpose**: Delete tool
- **Validation**: `validateToolId`
- **Response**: Success message
- **Access Control**: Only owner can delete

### `POST /api/v1/tools/:toolId/test`
- **Purpose**: Test tool execution
- **Validation**: `validateToolId`, `validateTestTool`
- **Body**: Test parameters
- **Response**: Tool execution result
- **Use Case**: Verify tool works before attaching to chatbot

---

## Chatbot-Tool Integration

**Base Path**: `/api/v1/chatbots/:chatbotId/tools`  
**Auth**: API Key + User ID required  
**Route File**: `src/modules/tools/routes/chatbotToolRoutes.js`

### `POST /api/v1/chatbots/:chatbotId/tools/attach`
- **Purpose**: Attach tool to chatbot
- **Validation**: `validateChatbotId`, `validateAttachTool`
- **Body**: `toolId`, `config` (optional)
- **Response**: Attached tool with configuration
- **Access Control**: User must own the chatbot
- **Use Case**: Enable chatbot to use external APIs/tools

### `GET /api/v1/chatbots/:chatbotId/tools`
- **Purpose**: Get chatbot's attached tools
- **Validation**: `validateChatbotId`
- **Response**: List of attached tools
- **Access Control**: User must own the chatbot

### `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId`
- **Purpose**: Detach tool from chatbot
- **Validation**: `validateChatbotId`, `validateToolId`
- **Response**: Success message
- **Access Control**: User must own the chatbot

---

## Data Flow Summary

### Document Upload & Processing Flow
1. **Upload** → `POST /api/v1/library/documents/upload`
2. **Storage** → Files uploaded to Supabase Storage
3. **Database** → Document records created with status `UPLOADED`
4. **Queue** → Documents queued for processing (Bull Queue)
5. **Worker** → Background worker processes documents:
   - Extract text (LangChain)
   - Chunk text into smaller pieces
   - Generate embeddings (OpenAI)
   - Store vectors in Pinecone
6. **Update** → Document status updated to `COMPLETED`

### Chat with RAG Flow
1. **Initialize** → `POST /api/v1/chat/init` (creates conversation)
2. **Message** → `POST /api/v1/chat/message`
3. **RAG Retrieval**:
   - Get chatbot's linked documents
   - Generate embedding for user query
   - Search Pinecone for relevant chunks
   - Retrieve top matching document chunks
4. **LLM Call** → OpenAI API with:
   - System prompt
   - Retrieved context from knowledge base
   - Conversation history
   - User message
5. **Response** → AI-generated response returned to user

### Knowledge Base Linking Flow
1. **Upload Documents** → User uploads documents (public or private)
2. **Process Documents** → Documents processed and embeddings stored
3. **Link to Chatbot** → `POST /api/v1/chatbots/:id/knowledge-base/link`
4. **Use in Chat** → Linked documents used for RAG retrieval during chat

---

## Access Control Summary

### Document Access
- **Own Documents**: Users can always access their own documents (public or private)
- **Public Documents**: Users can access public documents from others (`isPublic=true`)
- **Private Documents**: Users cannot access other users' private documents

### Chatbot Access
- **Own Chatbots**: Users can fully manage their own chatbots
- **Other Users' Chatbots**: Users cannot access or modify other users' chatbots

### Knowledge Base Access
- **Link Documents**: Users can link their own documents OR public documents to their chatbots
- **Unlink Documents**: Users can unlink any document (own or public) from their own chatbots
- **Cannot Unlink**: Users cannot unlink documents from other users' chatbots

### Tool Access
- **Own Tools**: Users can fully manage their own tools
- **Public Tools**: Users can view and use public tools from others
- **Chatbot Tools**: Users can attach their own tools OR public tools to their chatbots

---

## Error Handling

All endpoints follow consistent error response format:
```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE",
  "timestamp": "2025-01-01T00:00:00.000Z"
}
```

Common error codes:
- `UNAUTHORIZED`: Missing or invalid API key
- `BAD_REQUEST`: Invalid request data
- `NOT_FOUND`: Resource not found
- `FORBIDDEN`: Access denied
- `INTERNAL_SERVER_ERROR`: Server error

---

## Rate Limiting

- **Widget Endpoints**: Rate limited via `widgetRateLimiter` middleware
- **Other Endpoints**: Rate limited via global rate limiter
- **Configuration**: Set via environment variables

---

## Notes

1. **Document Upload Format**: Currently supports standard multipart format (`documents=@file`). PHP array notation (`documents[0]=@file`) may need additional handling.

2. **Public Documents**: New feature allowing users to share documents globally. Documents marked `isPublic=true` can be linked by any user to their chatbots.

3. **Background Processing**: Document processing happens asynchronously. Documents start with status `UPLOADED` and move to `COMPLETED` after processing.

4. **RAG Integration**: Chatbots use linked documents from their knowledge base to provide context-aware responses via RAG (Retrieval-Augmented Generation).

5. **Widget API**: Public endpoints for embedding chatbots on external websites. No authentication required, but rate-limited.

