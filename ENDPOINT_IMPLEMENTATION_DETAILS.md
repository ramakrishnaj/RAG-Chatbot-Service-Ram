# Complete Endpoint Implementation Details

This document explains what each endpoint does, including the complete flow from HTTP request → Controller → Service → Database.

---

## 📋 Table of Contents
1. [System Endpoints](#system-endpoints)
2. [Chatbot Management](#chatbot-management-endpoints)
3. [Chat API](#chat-api-endpoints)
4. [Widget API](#widget-api-endpoints)
5. [Document Library](#document-library-endpoints)
6. [Knowledge Base](#knowledge-base-endpoints)
7. [Tool Management](#tool-management-endpoints)
8. [Chatbot-Tool Integration](#chatbot-tool-integration-endpoints)

---

## System Endpoints

### `GET /health`
**What it does**: Comprehensive health check for all services

**Flow**:
1. Checks database connection (Prisma)
2. Checks Redis connection (optional)
3. Checks LangChain initialization
4. Checks Supabase Storage status
5. Checks Queue system status
6. Checks Worker status
7. Returns detailed stats for each service

**Response**: Service status with uptime, version, and detailed service health

---

### `GET /version`
**What it does**: Returns service version information

**Flow**:
1. Returns static version info
2. Includes Node.js version
3. Includes environment (dev/prod)

**Response**: Version, API version, environment, Node.js version

---

### `GET /`
**What it does**: Basic service status

**Flow**:
1. Returns service name, version, environment
2. Includes link to Swagger docs

**Response**: Service info with documentation link

---

### `GET /api/docs`
**What it does**: Interactive Swagger UI

**Flow**:
1. Dynamically detects server URL (handles Render proxy)
2. Serves Swagger UI with current server URL
3. Includes all API endpoint documentation

**Response**: Swagger UI interface

---

## Chatbot Management Endpoints

**Base Path**: `/api/v1/chatbots`  
**Auth**: ✅ Required (API Key + User ID)

---

### `POST /api/v1/chatbots` - Create Chatbot

**What it does**: Creates a new chatbot with configuration

**Flow**:
1. **Controller** (`chatbotController.createChatbot`):
   - Extracts `userId` from headers
   - Validates request body
   - Calls service

2. **Service** (`chatbotService.createChatbot`):
   - Extracts fields: `title`, `agentName`, `welcomeMessage`, `placeholderText`, `systemPrompt`, `primaryColor`, `primaryColorHover`, `inactivityTimeout`, `timezone`
   - Builds `appearance` object (colors, font, border radius)
   - Builds `settings` object (timezone, timeout, typing indicator, sounds)
   - Builds `aiConfig` object (model, temperature, maxTokens, systemPrompt)
   - Creates `widgetConfig` (position, size, show/hide pages)
   - Creates chatbot in database with default stats
   - Generates embed code HTML snippet
   - Updates chatbot with embed code

3. **Database**: Creates `Chatbot` record

**Key Features**:
- System prompt can be up to 50,000 characters
- Generates embed code automatically
- Sets default values for appearance and settings
- Initializes stats (conversations: 0, messages: 0)

**Response**: Created chatbot object with embed code

---

### `GET /api/v1/chatbots` - List Chatbots

**What it does**: Gets paginated list of user's chatbots

**Flow**:
1. **Controller**: Extracts query params (page, limit, search, status)
2. **Service** (`chatbotService.listChatbots`):
   - Builds WHERE clause with userId
   - Adds search filter (title, agentName)
   - Adds status filter (active/inactive/published/draft)
   - Paginates results
   - Includes `_count` for relations

**Query Parameters**:
- `page` (default: 1)
- `limit` (default: 10, max: 100)
- `search` (searches title and agentName)
- `status` (active, inactive, published, draft)

**Response**: Paginated list with total count

---

### `GET /api/v1/chatbots/:id` - Get Chatbot

**What it does**: Gets single chatbot details

**Flow**:
1. **Controller**: Validates chatbot belongs to user
2. **Service** (`chatbotService.getChatbotById`):
   - Finds chatbot by ID and userId
   - Returns full chatbot object

**Response**: Complete chatbot object

---

### `PUT /api/v1/chatbots/:id` - Update Chatbot

**What it does**: Full update of chatbot (all fields)

**Flow**:
1. **Controller**: Validates request
2. **Service** (`chatbotService.updateChatbot`):
   - Validates chatbot belongs to user
   - Updates all provided fields
   - Handles nested objects (appearance, settings, aiConfig)
   - Regenerates embed code if needed

**Response**: Updated chatbot object

---

### `PATCH /api/v1/chatbots/:id` - Partial Update

**What it does**: Partial update (only provided fields)

**Flow**:
1. **Controller**: Accepts any subset of fields
2. **Service** (`chatbotService.patchChatbot`):
   - Updates only provided fields
   - Preserves existing values for omitted fields

**Response**: Updated chatbot object

---

### `DELETE /api/v1/chatbots/:id` - Delete Chatbot

**What it does**: Deletes chatbot and all related data

**Flow**:
1. **Controller**: Validates ownership
2. **Service** (`chatbotService.deleteChatbot`):
   - Deletes chatbot record
   - **Cascade deletes**:
     - Conversations → Messages → ToolCalls, RAGRetrievals
     - ChatbotTools
     - ChatbotDocuments

**Response**: Success message

---

### `POST /api/v1/chatbots/:id/publish` - Publish/Unpublish

**What it does**: Changes publication status

**Flow**:
1. **Controller**: Extracts `isPublished` boolean
2. **Service** (`chatbotService.togglePublishStatus`):
   - Updates `isPublished` field
   - Regenerates embed code
   - Only published chatbots are accessible via Widget API

**Response**: Updated chatbot with embed code

---

### `GET /api/v1/chatbots/:id/embed-code` - Get Embed Code

**What it does**: Generates HTML embed code for chatbot

**Flow**:
1. **Service** (`chatbotService.getEmbedCode`):
   - Generates HTML snippet with script tag
   - Includes chatbot ID
   - Includes widget configuration

**Response**: Embed code HTML snippet

---

### `GET /api/v1/chatbots/:id/conversations` - Get Conversations

**What it does**: Gets all conversations for a chatbot

**Flow**:
1. **Controller**: Extracts query params
2. **Service** (`chatbotService.getChatbotConversations`):
   - Finds conversations by chatbotId
   - Filters by status (ACTIVE, ENDED, ABANDONED)
   - Paginates results
   - Includes message counts

**Response**: Paginated list of conversations

---

## Chat API Endpoints

**Base Path**: `/api/v1/chat`  
**Auth**: ✅ Required

---

### `POST /api/v1/chat/init` - Initialize Chat

**What it does**: Creates a new chat session/conversation

**Flow**:
1. **Controller**: Validates chatbotId
2. **Service** (`chatService.initializeChat`):
   - Finds chatbot (must be active and published)
   - Generates conversationId (UUID)
   - Generates or uses provided sessionId
   - Creates `Conversation` record with status ACTIVE
   - Gets or creates LangChain chat chain
   - Returns conversation details and chatbot config

**Key Features**:
- Creates conversation record
- Initializes LangChain chain (with tools and RAG if configured)
- Caches chat chains for performance

**Response**: Conversation ID, session ID, chatbot config

---

### `POST /api/v1/chat/message` - Send Message

**What it does**: Processes user message and generates AI response

**Flow**:
1. **Controller**:
   - Validates conversationId and message
   - Validates message length (max 1000 chars)
   - Extracts metadata (userAgent, IP)

2. **Service** (`chatService.processMessage`):
   - Finds conversation and chatbot
   - Validates chatbot is active
   - **Saves user message** to database
   - Gets chat chain (with tools/RAG if configured)
   - **Generates AI response**:
     - If chatbot has tools: Uses LangChain function calling
     - If chatbot has documents: Uses RAG retrieval
     - Executes tools if LLM decides to call them
     - Tracks tool calls in `ToolCall` records
     - Tracks RAG retrievals in `RAGRetrieval` records
   - **Saves bot response** to database
   - Updates conversation stats

**Key Features**:
- **Tool Execution**: LLM can call attached tools, results tracked
- **RAG Retrieval**: Searches knowledge base, tracks retrievals
- **Context**: Uses last 8 messages for context
- **Audit Trail**: All tool calls and RAG retrievals logged per message

**Response**: Message ID, AI response, tool calls, RAG retrievals

---

### `GET /api/v1/chat/conversation/:conversationId` - Get History

**What it does**: Gets conversation history with messages

**Flow**:
1. **Controller**: Validates conversationId, extracts limit
2. **Service** (`chatService.getConversationHistory`):
   - Finds conversation
   - Gets messages (paginated)
   - **Includes tool calls** for each message
   - **Includes RAG retrievals** for each message
   - Calculates stats (total messages, tool calls, RAG retrievals)

**Key Features**:
- Returns complete audit trail
- Includes tool execution details
- Includes RAG retrieval details (query, chunks, similarity scores)

**Response**: Conversation with messages, tool calls, RAG retrievals, stats

---

### `POST /api/v1/chat/conversation/:conversationId/end` - End Conversation

**What it does**: Marks conversation as ended

**Flow**:
1. **Service** (`chatService.endConversation`):
   - Updates conversation status to ENDED
   - Sets `endedAt` timestamp
   - Calculates duration

**Response**: Updated conversation

---

## Widget API Endpoints

**Base Path**: `/api/v1/widget`  
**Auth**: ❌ Public (no API key required)  
**Rate Limiting**: ✅ Applied

---

### `GET /api/v1/widget/:chatbotId/config` - Get Widget Config

**What it does**: Gets chatbot configuration for widget embedding

**Flow**:
1. **Controller**: No authentication required
2. **Service** (`chatbotService.getPublicChatbotById`):
   - Finds chatbot (no user check)
   - Validates chatbot is active AND published
   - Returns widget-specific config (appearance, settings)

**Key Features**:
- Public endpoint (no auth)
- Only works for published chatbots
- Returns minimal config needed for widget

**Response**: Widget configuration (title, agentName, welcomeMessage, appearance, settings)

---

### `POST /api/v1/widget/:chatbotId/chat/init` - Initialize Widget Chat

**What it does**: Same as regular chat init, but public

**Flow**:
1. Validates chatbot is published
2. Calls `chatService.initializeChat`
3. Returns conversation details

**Response**: Conversation ID, session ID, chatbot info

---

### `POST /api/v1/widget/:chatbotId/chat/message` - Widget Message

**What it does**: Processes message from widget (public)

**Flow**:
1. Adds widget-specific metadata (source: 'widget')
2. Calls `chatService.processMessage`
3. Returns response

**Response**: Message ID, response, timestamp

---

### `GET /api/v1/widget/:chatbotId/chat/:conversationId/history` - Widget History

**What it does**: Gets conversation history (public)

**Flow**:
1. Calls `chatService.getConversationHistory`
2. Returns history

**Response**: Conversation history

---

### `POST /api/v1/widget/:chatbotId/chat/:conversationId/end` - End Widget Chat

**What it does**: Ends conversation (public)

**Flow**:
1. Calls `chatService.endConversation`
2. Returns result

**Response**: Success message

---

## Document Library Endpoints

**Base Path**: `/api/v1/library`  
**Auth**: ✅ Required

---

### `POST /api/v1/library/documents/upload` - Upload Documents

**What it does**: Uploads documents to user's library and queues for processing

**Flow**:
1. **Controller**:
   - Uses Multer middleware (via Supabase manager)
   - Accepts up to 10 files
   - Validates file types (PDF, DOC, DOCX, TXT)
   - Max file size: 10MB

2. **Service** (`libraryController.uploadDocuments`):
   - For each file:
     - **Uploads to Supabase Storage**
     - Creates `Document` record with status `UPLOADED`
     - **Queues document for processing** (background job)
   - Returns uploaded documents

3. **Background Processing** (via worker):
   - Extracts text from document
   - Chunks text
   - Generates embeddings
   - Stores vectors in Pinecone
   - Updates document status to `COMPLETED`

**Key Features**:
- Supports multiple files (up to 10)
- Automatic processing queue
- Status tracking (UPLOADED → PROCESSING → COMPLETED)
- Public/private flag

**Response**: Array of uploaded documents with status

---

### `GET /api/v1/library/documents` - Get Documents

**What it does**: Gets user's document library (with public documents option)

**Flow**:
1. **Controller**: Extracts query params
2. **Service**:
   - Builds WHERE clause:
     - User's own documents (public or private)
     - OR public documents from others (if `includePublic=true`)
   - Filters by status, search, tags
   - Includes linked chatbots info
   - Paginates results

**Query Parameters**:
- `page`, `limit`
- `search` (searches title, filename, description)
- `status` (PENDING, PROCESSING, COMPLETED, FAILED)
- `tags` (array)
- `includePublic` (default: true)

**Response**: Paginated list with linked chatbots info

---

### `GET /api/v1/library/documents/public` - Browse Public Documents

**What it does**: Gets only public documents from all users

**Flow**:
1. Filters: `isPublic=true` AND `status=COMPLETED`
2. Same search/filter options as regular list
3. Shows owner info

**Response**: Paginated list of public documents

---

### `GET /api/v1/library/documents/:documentId` - Get Document

**What it does**: Gets single document details

**Flow**:
1. Finds document (user's OR public)
2. Includes linked chatbots
3. Generates signed download URL (for owners only)
4. Returns complete document info

**Response**: Document details with download URL (if owner)

---

### `PUT /api/v1/library/documents/:documentId` - Update Document

**What it does**: Updates document metadata

**Flow**:
1. Validates user owns document
2. Updates: title, description, tags, isPublic
3. Returns updated document

**Response**: Updated document

---

### `DELETE /api/v1/library/documents/:documentId` - Delete Document

**What it does**: Deletes document and all related data

**Flow**:
1. Validates ownership
2. **Deletes from Supabase Storage**
3. **Deletes vectors from Pinecone** (namespace: `chatbot_doc_{documentId}`)
4. **Deletes from database** (cascade removes ChatbotDocument links)

**Key Features**:
- Cleans up storage
- Cleans up vectors
- Cascade deletes links

**Response**: Success message

---

### `POST /api/v1/library/documents/:documentId/reprocess` - Reprocess Document

**What it does**: Regenerates embeddings for document

**Flow**:
1. Validates ownership
2. Updates status to `PROCESSING`
3. Queues document for reprocessing
4. Worker will:
   - Delete old vectors
   - Re-extract text
   - Re-chunk
   - Re-generate embeddings
   - Update status to `COMPLETED`

**Response**: Processing status

---

## Knowledge Base Endpoints

**Base Path**: `/api/v1/chatbots/:chatbotId/knowledge-base`  
**Auth**: ✅ Required

---

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/link` - Link Documents

**What it does**: Links documents to chatbot's knowledge base

**Flow**:
1. **Controller**: Validates chatbot belongs to user
2. **Service** (`knowledgeBaseController.linkDocuments`):
   - Validates documents exist and are accessible:
     - User owns them OR they're public
     - Status must be `COMPLETED` (processed)
   - Checks for existing links (skips duplicates)
   - Creates `ChatbotDocument` records with:
     - Priority (1-10)
     - Config (link-specific settings)
     - `isActive` (default: true)

**Key Features**:
- Only allows linking processed documents
- Skips already-linked documents
- Sets priority for retrieval order

**Response**: Linked documents with skipped IDs

---

### `GET /api/v1/chatbots/:chatbotId/knowledge-base` - Get Knowledge Base

**What it does**: Gets all documents linked to chatbot

**Flow**:
1. Validates chatbot ownership
2. Gets `ChatbotDocument` records
3. Includes document details
4. Calculates statistics:
   - Total documents
   - Active documents
   - Total vectors
   - Total file size
   - Status breakdown

**Response**: Linked documents with statistics

---

### `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId` - Update Link

**What it does**: Updates document link settings

**Flow**:
1. Validates chatbot ownership
2. Updates link: priority, isActive, config
3. Returns updated link

**Response**: Updated link

---

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink` - Unlink (Bulk)

**What it does**: Unlinks multiple documents

**Flow**:
1. Accepts `documentIds` OR `linkIds` array
2. Deletes matching `ChatbotDocument` records
3. Returns count of unlinked documents

**Response**: Unlinked count and document list

---

### `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId` - Unlink Single

**What it does**: Unlinks single document

**Flow**:
1. Finds link by chatbotId and documentId
2. Deletes link record
3. Returns success

**Response**: Success message

---

### `POST /api/v1/chatbots/:chatbotId/knowledge-base/search` - Search Knowledge Base

**What it does**: Performs vector search within chatbot's knowledge base

**Flow**:
1. Validates chatbot ownership
2. Gets active linked documents
3. **Generates query embedding** using LangChain
4. **Searches each document's vector store**:
   - Uses Pinecone similarity search
   - Filters by similarity threshold
   - Returns top results
5. Combines results from all documents
6. Sorts by similarity score
7. Returns top N results

**Key Features**:
- Vector similarity search
- Searches across all linked documents
- Configurable threshold and limit
- Returns similarity scores

**Response**: Search results with similarity scores

---

## Tool Management Endpoints

**Base Path**: `/api/v1/tools`  
**Auth**: ✅ Required

---

### `POST /api/v1/tools` - Create Tool

**What it does**: Creates a new external tool definition

**Flow**:
1. **Controller**: Validates request
2. **Service** (`toolService.createTool`):
   - Validates tool name uniqueness (per user)
   - Validates schema format (JSON Schema)
   - Creates `Tool` record with:
     - Schema (parameter definitions)
     - Config (endpoint, method, headers, timeout, bodyFormat)
     - Category (CUSTOM or EXTERNAL)
     - Public/private flag

**Key Features**:
- Schema defines parameters with `x-parameter-location` (query, path, header, body)
- Supports multiple body formats (json, form, multipart, raw, xml)
- Configurable timeout (1-300 seconds)

**Response**: Created tool object

---

### `GET /api/v1/tools` - Get Tools

**What it does**: Gets user's tools (with public tools option)

**Flow**:
1. **Service** (`toolService.getUserTools`):
   - Builds WHERE clause:
     - User's own tools
     - OR public tools (if `includePublic=true`)
   - Filters by category, search
   - Includes usage counts

**Query Parameters**:
- `page`, `limit`
- `category` (CUSTOM, EXTERNAL)
- `search` (searches displayName, description)
- `includePublic` (default: true)

**Response**: Paginated list with usage counts

---

### `GET /api/v1/tools/:toolId` - Get Tool

**What it does**: Gets single tool details

**Flow**:
1. Finds tool (user's OR public)
2. Includes usage statistics
3. Returns complete tool object

**Response**: Tool object with stats

---

### `PUT /api/v1/tools/:toolId` - Update Tool

**What it does**: Updates tool definition

**Flow**:
1. Validates ownership
2. Updates all fields
3. Returns updated tool

**Response**: Updated tool

---

### `DELETE /api/v1/tools/:toolId` - Delete Tool

**What it does**: Deletes tool

**Flow**:
1. Validates ownership
2. Checks if tool is attached to chatbots
3. Deletes tool (cascade removes ChatbotTool links)

**Response**: Success message

---

### `POST /api/v1/tools/:toolId/test` - Test Tool

**What it does**: Tests tool execution with provided parameters

**Flow**:
1. Gets tool definition
2. **Executes tool** using `externalToolExecutor`:
   - Builds URL with path parameters
   - Adds query parameters
   - Adds headers
   - Serializes body (based on bodyFormat)
   - Makes HTTP request
   - Parses response
3. Tracks execution time
4. Returns result or error

**Key Features**:
- Tests tool without chatbot context
- Validates parameters
- Returns execution result and duration

**Response**: Execution result, duration, success/error

---

## Chatbot-Tool Integration Endpoints

**Base Path**: `/api/v1/chatbots/:chatbotId/tools`  
**Auth**: ✅ Required

---

### `POST /api/v1/chatbots/:chatbotId/tools/attach` - Attach Tool

**What it does**: Attaches tool to chatbot

**Flow**:
1. **Service** (`toolService.attachToolToChatbot`):
   - Validates chatbot belongs to user
   - Validates tool exists and is accessible
   - Checks if already attached (unique constraint)
   - Creates `ChatbotTool` record with:
     - Priority (1-10, default: 5)
     - isEnabled (default: true)
     - Config (chatbot-specific tool config)

**Key Features**:
- Each chatbot can have multiple tools
- Priority determines execution order
- Can disable tools per chatbot

**Response**: Created ChatbotTool link

---

### `GET /api/v1/chatbots/:chatbotId/tools` - Get Chatbot Tools

**What it does**: Gets all tools attached to chatbot

**Flow**:
1. Validates chatbot ownership
2. Gets `ChatbotTool` records
3. Includes tool details
4. Filters by `isEnabled` if requested

**Response**: Array of attached tools with configuration

---

### `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId` - Detach Tool

**What it does**: Removes tool from chatbot

**Flow**:
1. Validates chatbot ownership
2. Finds ChatbotTool link
3. Deletes link record
4. Tool remains in system (can be attached to other chatbots)

**Response**: Success message

---

## Key Implementation Details

### Tool Execution Flow (During Chat)

1. **User sends message** → `POST /api/v1/chat/message`
2. **Chat service** gets chatbot's attached tools
3. **LangChain** converts tools to function definitions (Zod schemas)
4. **LLM decides** which tools to call (if any)
5. **For each tool call**:
   - `externalToolExecutor.executeExternalTool()`:
     - Extracts parameters from LLM response
     - Maps parameters to locations (query, path, header, body)
     - Builds URL with template substitution
     - Serializes body (json/form/multipart/raw/xml)
     - Makes HTTP request with timeout
     - Parses response
   - Creates `ToolCall` record (status, duration, result, error)
6. **LLM generates final response** using tool results
7. **Response saved** with tool call references

### RAG Retrieval Flow (During Chat)

1. **User sends message** → `POST /api/v1/chat/message`
2. **Chat service** checks if chatbot has linked documents
3. **If documents exist**:
   - Creates RAG chain with vector stores
   - **Retrieves relevant context**:
     - Generates query embedding
     - Searches Pinecone across all linked documents
     - Gets top N chunks by similarity
   - Creates `RAGRetrieval` record:
     - Query text
     - Retrieved chunks (with metadata)
     - Documents searched
     - Similarity scores
     - Duration
   - Includes context in LLM prompt
4. **LLM generates response** using retrieved context
5. **Response saved** with RAG retrieval reference

### Document Processing Flow (Background)

1. **User uploads document** → `POST /api/v1/library/documents/upload`
2. **File uploaded** to Supabase Storage
3. **Document record created** with status `UPLOADED`
4. **Job queued** for processing
5. **Worker processes** (via `documentProcessor`):
   - Downloads file from storage
   - Extracts text (PDF/DOC/TXT)
   - Chunks text (overlapping chunks)
   - Generates embeddings (OpenAI)
   - Stores vectors in Pinecone (namespace: `chatbot_doc_{documentId}`)
   - Updates document status to `COMPLETED`
   - Updates chunk count and vector count

---

## Database Relationships

### Chatbot
- Has many: Conversations, ChatbotTools, ChatbotDocuments, RAGRetrievals
- Cascade delete: Removes all related data

### Conversation
- Belongs to: Chatbot
- Has many: Messages
- Cascade delete: Removes messages

### Message
- Belongs to: Conversation
- Has many: ToolCalls, RAGRetrievals
- Cascade delete: Removes tool calls and RAG retrievals

### Document
- Has many: ChatbotDocuments
- Cascade delete: Removes links (but not storage/vectors)

### Tool
- Has many: ChatbotTools, ToolCalls
- Cascade delete: Removes links and call records

### ChatbotDocument
- Links: Chatbot ↔ Document
- Stores: Priority, isActive, config

### ChatbotTool
- Links: Chatbot ↔ Tool
- Stores: Priority, isEnabled, config

---

## Error Handling

All endpoints follow consistent error handling:
1. **Validation errors**: 400 Bad Request
2. **Not found**: 404 Not Found
3. **Unauthorized**: 401 Unauthorized
4. **Forbidden**: 403 Forbidden (e.g., chatbot not active)
5. **Server errors**: 500 Internal Server Error

Error responses include:
- `success: false`
- `message`: Human-readable error
- `code`: Error code
- `details`: Additional error details (if validation)

---

## Performance Optimizations

1. **Chat Chain Caching**: LangChain chains cached per chatbot
2. **Pagination**: All list endpoints paginated
3. **Background Processing**: Document processing async
4. **Vector Search**: Pinecone for fast similarity search
5. **Connection Pooling**: Prisma connection pooling
6. **Rate Limiting**: Applied to prevent abuse

---

This completes the comprehensive explanation of all endpoints and their implementation details.

