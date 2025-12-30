# RAG Chatbot Service - Complete Codebase Architecture

## 📋 Table of Contents

1. [Overview](#overview)
2. [Application Structure](#application-structure)
3. [Entry Point & Initialization](#entry-point--initialization)
4. [Configuration Layer](#configuration-layer)
5. [Gateway Layer](#gateway-layer)
6. [Module Architecture](#module-architecture)
7. [Service Layer](#service-layer)
8. [Worker System](#worker-system)
9. [Database Schema](#database-schema)
10. [Request Flow](#request-flow)
11. [Key Features & Flows](#key-features--flows)

---

## 🎯 Overview

**RAG Chatbot Service** is a Node.js microservice built with Express.js that provides:
- **AI-Powered Chatbots**: Create and manage chatbots with custom AI configurations
- **RAG (Retrieval-Augmented Generation)**: Integrate knowledge bases from documents
- **Tool Integration**: Connect external APIs and custom functions
- **Document Management**: Upload, process, and link documents to chatbots
- **Real-time Chat**: WebSocket support for live conversations
- **Widget System**: Embeddable chatbot widgets for websites

**Tech Stack:**
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL (Prisma ORM)
- **Cache/Queue**: Redis (BullMQ)
- **AI/ML**: LangChain, OpenAI
- **Vector DB**: Pinecone
- **Storage**: Supabase Storage
- **Real-time**: Socket.IO

---

## 📁 Application Structure

```
src/
├── app.js                    # Main entry point & application class
├── config/                   # Configuration managers
│   ├── app.js               # Centralized config (env vars)
│   ├── prisma.js            # Database connection manager
│   ├── redis.js             # Redis connection manager
│   ├── langchain.js         # LangChain/OpenAI/Pinecone manager
│   ├── supabase.js          # Supabase Storage manager
│   ├── queue.js             # BullMQ queue manager
│   └── swagger.js            # API documentation config
├── gateway/                  # API gateway layer
│   ├── middleware/          # Request middleware
│   │   ├── apiKeyValidator.js
│   │   ├── corsHandler.js
│   │   ├── rateLimiter.js
│   │   └── requestLogger.js
│   └── validators/          # Request validation (Joi)
│       ├── chatbotValidator.js
│       ├── chatValidator.js
│       └── toolValidator.js
├── modules/                  # Feature modules (MVC pattern)
│   ├── chatbot/             # Chatbot CRUD operations
│   │   ├── routes/
│   │   ├── controllers/
│   │   └── services/
│   ├── chat/                # Chat conversations
│   ├── library/             # Document library
│   ├── tools/               # Tool management
│   └── widget/              # Widget API
├── services/                 # Shared business logic
│   ├── documentProcessor.js
│   ├── externalToolExecutor.js
│   ├── langchainToolAdapter.js
│   └── toolService.js
├── workers/                  # Background workers
│   ├── documentWorker.js
│   └── worker.js
└── utils/                    # Utilities
    ├── constants.js
    ├── helpers.js
    └── logger.js
```

---

## 🚀 Entry Point & Initialization

### **File: `src/app.js`**

**Purpose**: Main application entry point that orchestrates all services.

**Class: `ChatbotMicroservice`**

#### **Initialization Flow** (10 Steps):

```javascript
async initialize() {
  1. Initialize Prisma (PostgreSQL)     // Required
  2. Initialize Redis                  // Optional
  3. Initialize LangChain              // Optional
  4. Initialize Supabase               // Optional
  5. Initialize Job Queues             // Optional
  6. Start Background Workers          // Optional
  7. Setup Express Middleware
  8. Setup Socket.IO
  9. Setup Routes
  10. Setup Error Handling
}
```

#### **Key Methods**:

1. **`initializePrisma()`**
   - Connects to PostgreSQL via Prisma
   - Runs health check
   - **Required** - throws error if fails

2. **`initializeRedis()`**
   - Connects to Redis for caching/sessions
   - **Optional** - logs warning if fails, continues

3. **`initializeLangChain()`**
   - Initializes OpenAI client
   - Initializes OpenAI embeddings
   - Initializes Pinecone client
   - **Optional** - continues without AI features if fails

4. **`initializeSupabase()`**
   - Initializes Supabase Storage client
   - Creates storage bucket if needed
   - **Optional** - continues without document uploads if fails

5. **`initializeQueues()`**
   - Initializes BullMQ queues (Redis-based)
   - Creates `document-processing` and `notifications` queues
   - **Optional** - continues without background processing if fails

6. **`startWorkers()`**
   - Starts document processing worker
   - Listens to BullMQ queues
   - **Optional** - continues without workers if fails

7. **`setupExpress()`**
   - Configures middleware:
     - Helmet (security)
     - CORS handler
     - Compression
     - Request logging
     - Body parsing (JSON, URL-encoded)
     - Rate limiting (`/api` routes)
     - Static files (`/widget`)

8. **`setupSocketIO()`**
   - Creates HTTP server
   - Initializes Socket.IO server
   - Sets up connection handlers

9. **`setupRoutes()`**
   - Registers all API routes:
     - `/health` - Health check
     - `/version` - Version info
     - `/api/docs` - Swagger UI
     - `/api/v1/chatbots` - Chatbot management
     - `/api/v1/chat` - Chat API
     - `/api/v1/library` - Document library
     - `/api/v1/tools` - Tool management
     - `/api/v1/widget` - Widget API

10. **`setupErrorHandling()`**
    - Global 404 handler
    - Global error handler
    - Error logging

#### **Server Startup**:

```javascript
async start() {
  await initialize();
  server.listen(port, '0.0.0.0', callback);
  setupGracefulShutdown();
}
```

**Graceful Shutdown**:
- Handles `SIGTERM`, `SIGINT`
- Closes HTTP server
- Closes Socket.IO
- Disconnects database
- Disconnects Redis
- Stops workers
- Closes queues

---

## ⚙️ Configuration Layer

### **File: `src/config/app.js`**

**Purpose**: Centralized configuration from environment variables.

**Structure**:
```javascript
{
  server: { port, env, apiVersion },
  database: { host, port, name, username, password },
  redis: { host, port, password, db },
  security: { apiSecretKey, rateLimitWindowMs, rateLimitMaxRequests },
  langchain: { openaiApiKey, defaultModel, defaultTemperature },
  pinecone: { apiKey, indexName, environment },
  supabase: { url, serviceRoleKey, storage: { bucketName } },
  queue: { redis: { host, port, password, db } },
  widget: { cdnUrl, cacheTtl, allowedDomains }
}
```

**Helper Functions**:
- `isDevelopment()`, `isProduction()`, `isTest()`

### **Other Config Files**:

1. **`prisma.js`** - Prisma client manager
   - `connect()` - Connect to database
   - `disconnect()` - Close connection
   - `healthCheck()` - Test connection
   - `getStats()` - Database statistics

2. **`redis.js`** - Redis client manager
   - `connect()` - Connect to Redis
   - `disconnect()` - Close connection
   - `getClient()` - Get Redis client
   - `isHealthy()` - Check connection

3. **`langchain.js`** - LangChain manager
   - `initialize()` - Initialize OpenAI & Pinecone
   - `getChatModel()` - Get ChatOpenAI instance
   - `getEmbeddings()` - Get OpenAI embeddings
   - `getVectorStore()` - Get Pinecone vector store
   - `addDocuments()` - Add documents to Pinecone
   - `searchDocuments()` - Search in vector store
   - `createRAGChain()` - Create RAG chain for chatbot

4. **`supabase.js`** - Supabase Storage manager
   - `initialize()` - Initialize Supabase client
   - `uploadFile()` - Upload file to storage
   - `downloadFile()` - Download file from storage
   - `deleteFile()` - Delete file from storage
   - `getSignedUrl()` - Generate signed URL

5. **`queue.js`** - BullMQ queue manager
   - `initialize()` - Initialize queues
   - `addDocumentProcessingJob()` - Queue document job
   - `getQueueStats()` - Get queue statistics
   - `healthCheck()` - Check queue health

---

## 🛡️ Gateway Layer

### **Middleware** (`src/gateway/middleware/`)

#### **1. `apiKeyValidator.js`**
- **Purpose**: Validates API key and user ID
- **Headers Required**:
  - `X-API-Key`: API secret key
  - `X-User-Id`: User identifier
- **Flow**:
  1. Extract headers
  2. Validate format
  3. Add `req.user = { id, apiKey }`
  4. Call `next()`
- **Applied to**: All `/api/v1/*` routes (except widget routes)

#### **2. `corsHandler.js`**
- **Purpose**: CORS configuration
- **Config**: `ALLOWED_ORIGINS` env var
- **Allows**: Widget embedding from configured origins

#### **3. `rateLimiter.js`**
- **Purpose**: Rate limiting for API routes
- **Config**:
  - Window: `RATE_LIMIT_WINDOW_MS` (default: 15 min)
  - Max Requests: `RATE_LIMIT_MAX_REQUESTS` (default: 100)
- **Applied to**: `/api/*` routes

#### **4. `requestLogger.js`**
- **Purpose**: Log all HTTP requests
- **Logs**: Method, URL, IP, User-Agent, Response time

### **Validators** (`src/gateway/validators/`)

**Purpose**: Request validation using Joi schemas

1. **`chatbotValidator.js`**
   - `validateCreateChatbot` - Create chatbot validation
   - `validateUpdateChatbot` - Update chatbot validation
   - `validateListChatbots` - List query params validation

2. **`chatValidator.js`**
   - `validateChatInit` - Chat initialization validation
   - `validateSendMessage` - Message sending validation
   - `validateConversationId` - Conversation ID validation

3. **`toolValidator.js`**
   - `validateCreateTool` - Tool creation validation
   - `validateUpdateTool` - Tool update validation
   - `validateTestTool` - Tool testing validation

---

## 🏗️ Module Architecture

Each module follows **MVC pattern**:
- **Routes** → Define endpoints
- **Controllers** → Handle HTTP requests/responses
- **Services** → Business logic

### **1. Chatbot Module** (`src/modules/chatbot/`)

**Purpose**: Chatbot CRUD operations

#### **Routes** (`chatbotRoutes.js`):
```
POST   /api/v1/chatbots              - Create chatbot
GET    /api/v1/chatbots              - List chatbots (paginated)
GET    /api/v1/chatbots/:id          - Get chatbot
PUT    /api/v1/chatbots/:id          - Update chatbot
PATCH  /api/v1/chatbots/:id          - Partial update
DELETE /api/v1/chatbots/:id          - Delete chatbot
POST   /api/v1/chatbots/:id/publish  - Publish/unpublish
GET    /api/v1/chatbots/:id/embed-code - Get embed code
GET    /api/v1/chatbots/:id/conversations - Get conversations
```

#### **Controller** (`chatbotController.js`):
- `createChatbot()` - Create new chatbot
- `listChatbots()` - List with pagination, search, filters
- `getChatbot()` - Get single chatbot
- `updateChatbot()` - Full update
- `patchChatbot()` - Partial update
- `deleteChatbot()` - Delete chatbot (cascade)
- `publishChatbot()` - Toggle publish status
- `getEmbedCode()` - Generate widget embed code

#### **Service** (`chatbotService.js`):
- `createChatbot()` - Business logic for creation
- `updateChatbot()` - Business logic for updates
- `deleteChatbot()` - Business logic for deletion
- `generateEmbedCode()` - Generate widget embed code

**Database Model**: `Chatbot`
- Fields: `id`, `userId`, `title`, `agentName`, `welcomeMessage`, `appearance`, `settings`, `aiConfig`, `widgetConfig`, `isActive`, `isPublished`
- Relations: `conversations`, `documents`, `chatbotTools`

---

### **2. Chat Module** (`src/modules/chat/`)

**Purpose**: Chat conversations and messaging

#### **Routes** (`chatRoutes.js`):
```
POST /api/v1/chat/init                           - Initialize chat
POST /api/v1/chat/message                       - Send message
GET  /api/v1/chat/conversation/:conversationId  - Get history
POST /api/v1/chat/conversation/:conversationId/end - End conversation
```

#### **Controller** (`chatController.js`):
- `initializeChat()` - Create conversation, return chatbot config
- `sendMessage()` - Process user message, get AI response
- `getConversationHistory()` - Get all messages in conversation
- `endConversation()` - Mark conversation as ended

#### **Service** (`chatService.js`):
- `initializeChat()` - Create conversation record
- `processMessage()` - **Core chat logic**:
  1. Get conversation & chatbot
  2. Get chatbot's tools (if any)
  3. Get chatbot's linked documents (if any)
  4. Create LangChain tools from chatbot tools
  5. Retrieve RAG context from documents (Pinecone)
  6. Create agent with tools + RAG context
  7. Invoke agent with user message
  8. Save message & response to database
  9. Track tool calls (if any)
  10. Return response

**Key Methods**:
- `getChatChain()` - Get or create RAG chain for chatbot
- `generateResponseWithLangChainTools()` - Generate response with tools + RAG
- `generateResponseWithRAG()` - Generate response with RAG only
- `generateSimpleResponse()` - Generate response without RAG/tools

**Database Models**:
- `Conversation` - Chat session
- `Message` - Individual messages (USER/BOT)
- `ToolCall` - Tool execution tracking

---

### **3. Library Module** (`src/modules/library/`)

**Purpose**: Document library management

#### **Routes** (`libraryRoutes.js`):
```
POST   /api/v1/library/documents/upload          - Upload documents
GET    /api/v1/library/documents                - List documents
GET    /api/v1/library/documents/:documentId    - Get document
PUT    /api/v1/library/documents/:documentId    - Update document
DELETE /api/v1/library/documents/:documentId    - Delete document
POST   /api/v1/library/documents/:documentId/reprocess - Reprocess document
```

#### **Controller** (`libraryController.js`):
- `uploadDocuments()` - Upload files to Supabase, create DB records, queue processing
- `getDocuments()` - List documents with pagination, search, filters
- `getDocument()` - Get single document with linked chatbots
- `updateDocument()` - Update title, description, tags
- `deleteDocument()` - Delete document (Supabase + Pinecone + DB)
- `reprocessDocument()` - Queue document for reprocessing

#### **Knowledge Base Controller** (`knowledgeBaseController.js`):
**Routes** (`knowledgeBaseRoutes.js`):
```
POST   /api/v1/chatbots/:chatbotId/knowledge-base - Link documents
GET    /api/v1/chatbots/:chatbotId/knowledge-base - Get linked documents
PUT    /api/v1/chatbots/:chatbotId/knowledge-base/:documentId - Update link
DELETE /api/v1/chatbots/:chatbotId/knowledge-base - Unlink documents (bulk)
DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId - Unlink single
```

**Methods**:
- `linkDocuments()` - Link documents to chatbot
- `getLinkedDocuments()` - Get chatbot's linked documents
- `updateDocumentLink()` - Update link configuration
- `unlinkDocuments()` - Unlink documents from chatbot

**Database Models**:
- `Document` - Document metadata
- `ChatbotDocument` - Many-to-many relationship (chatbot ↔ document)

---

### **4. Tools Module** (`src/modules/tools/`)

**Purpose**: Tool management and chatbot-tool integration

#### **Tool Routes** (`toolRoutes.js`):
```
POST   /api/v1/tools              - Create tool
GET    /api/v1/tools              - List tools
GET    /api/v1/tools/:toolId      - Get tool
PUT    /api/v1/tools/:toolId      - Update tool
DELETE /api/v1/tools/:toolId      - Delete tool
POST   /api/v1/tools/:toolId/test - Test tool execution
```

#### **Controller** (`toolController.js`):
- `createTool()` - Create new tool
- `getTools()` - List user's tools
- `getTool()` - Get single tool
- `updateTool()` - Update tool
- `deleteTool()` - Delete tool
- `testTool()` - Test tool execution

#### **Chatbot Tool Routes** (`chatbotToolRoutes.js`):
```
POST   /api/v1/chatbots/:chatbotId/tools - Attach tool to chatbot
GET    /api/v1/chatbots/:chatbotId/tools - Get chatbot's tools
PUT    /api/v1/chatbots/:chatbotId/tools/:toolId - Update tool config
DELETE /api/v1/chatbots/:chatbotId/tools/:toolId - Detach tool
```

**Service** (`toolService.js`):
- `createTool()` - Business logic for tool creation
- `updateTool()` - Business logic for tool updates
- `deleteTool()` - Delete tool (cascade delete tool calls)
- `attachToolToChatbot()` - Link tool to chatbot
- `detachToolFromChatbot()` - Unlink tool from chatbot

**Database Models**:
- `Tool` - Tool definition
- `ChatbotTool` - Many-to-many relationship (chatbot ↔ tool)
- `ToolCall` - Tool execution tracking

---

### **5. Widget Module** (`src/modules/widget/`)

**Purpose**: Public API for embedded chatbot widgets

#### **Routes** (`widgetRoutes.js`):
```
GET  /api/v1/widget/:chatbotId/config        - Get widget config (public)
POST /api/v1/widget/:chatbotId/chat/init     - Initialize widget chat (public)
POST /api/v1/widget/:chatbotId/chat/message  - Send widget message (public)
GET  /widget/chatbot-widget.js               - Widget JavaScript file
```

#### **Controller** (`widgetController.js`):
- `getWidgetConfig()` - Get chatbot config for widget (no auth)
- `initializeWidgetChat()` - Initialize chat from widget (no auth)
- `sendWidgetMessage()` - Send message from widget (no auth)

**Note**: Widget routes are **public** (no API key required) but validate `chatbotId` and `isPublished`.

---

## 🔧 Service Layer

### **1. `documentProcessor.js`**

**Purpose**: Process uploaded documents (text extraction, chunking, embeddings)

**Key Method**: `processDocument(jobData)`

**Flow**:
1. Update status → `PROCESSING`
2. Get document metadata
3. Download file from Supabase
4. Extract text (PDF/TXT/DOCX) using LangChain loaders
5. Split text into chunks (1000 chars, 200 overlap)
6. Create LangChain Document objects
7. Add documents to Pinecone (namespace: `doc_{documentId}`)
8. Update status → `COMPLETED` with metadata

**Methods**:
- `processDocument()` - Main processing logic
- `extractTextFromFile()` - Extract text based on MIME type
- `updateDocumentStatus()` - Update document status
- `deleteDocumentFromVectorStore()` - Delete vectors from Pinecone

---

### **2. `langchainToolAdapter.js`**

**Purpose**: Convert internal tool definitions to LangChain tools

**Key Method**: `createLangChainTools(chatbotTools)`

**Flow**:
1. For each chatbot tool:
   - Get tool definition (JSON Schema)
   - Convert JSON Schema → Zod schema
   - Create LangChain `tool()` with:
     - Name, description, schema
     - Execution function (calls `externalToolExecutor`)
2. Return array of LangChain tools

**Methods**:
- `createLangChainTools()` - Convert tools to LangChain format
- `createToolExecutor()` - Create tool executor function

---

### **3. `externalToolExecutor.js`**

**Purpose**: Execute external tool API calls

**Key Method**: `executeTool(tool, parameters)`

**Flow**:
1. Validate tool configuration
2. Build request URL (endpoint + parameters)
3. Build request headers (from tool config)
4. Make HTTP request (GET/POST/PUT/DELETE)
5. Handle timeout (default: 30s)
6. Parse response
7. Return result

**Methods**:
- `executeTool()` - Execute tool API call
- `buildRequestUrl()` - Build URL with parameters
- `buildRequestHeaders()` - Build headers from config

---

### **4. `toolService.js`**

**Purpose**: Tool business logic

**Methods**:
- `createTool()` - Create tool with validation
- `updateTool()` - Update tool
- `deleteTool()` - Delete tool (cascade delete tool calls)
- `attachToolToChatbot()` - Link tool to chatbot
- `detachToolFromChatbot()` - Unlink tool from chatbot

---

## 👷 Worker System

### **File: `src/workers/documentWorker.js`**

**Purpose**: Background worker for processing documents

**Class**: `DocumentWorker`

**Methods**:
- `start()` - Start worker, listen to queue
- `stop()` - Stop worker
- `processDocumentJob()` - Process a document job
- `setupJobEventHandlers()` - Setup BullMQ event handlers

**Flow**:
1. Initialize queue manager
2. Get `document-processing` queue
3. Process jobs: `queue.process('process-document', handler)`
4. For each job:
   - Call `documentProcessor.processDocument(jobData)`
   - Update job progress
   - Handle errors/retries

**Event Handlers**:
- `waiting` - Job queued
- `active` - Job started
- `progress` - Job progress update
- `completed` - Job completed
- `failed` - Job failed (retries)
- `stalled` - Job stalled

### **File: `src/workers/worker.js`**

**Purpose**: Standalone worker service entry point

**Flow**:
1. Initialize Prisma
2. Initialize Redis
3. Initialize queues
4. Start document worker
5. Handle graceful shutdown

**Deployment**: Separate service on Render (`chatbot-worker`)

---

## 🗄️ Database Schema

### **Core Models**:

1. **`Chatbot`**
   - User's chatbot configuration
   - Fields: `id`, `userId`, `title`, `agentName`, `welcomeMessage`, `aiConfig`, `widgetConfig`, `isActive`, `isPublished`
   - Relations: `conversations`, `documents`, `chatbotTools`

2. **`Conversation`**
   - Chat session
   - Fields: `id`, `chatbotId`, `sessionId`, `status`, `visitorInfo`, `analyticsData`
   - Relations: `chatbot`, `messages`

3. **`Message`**
   - Individual chat message
   - Fields: `id`, `conversationId`, `sender` (USER/BOT), `content`, `metadata`
   - Relations: `conversation`, `toolCalls`

4. **`Document`**
   - Document metadata
   - Fields: `id`, `userId`, `title`, `filename`, `storageKey`, `status`, `vectorCount`, `embeddingModel`
   - Relations: `chatbotDocuments`

5. **`ChatbotDocument`**
   - Many-to-many: Chatbot ↔ Document
   - Fields: `chatbotId`, `documentId`, `isActive`, `priority`, `config`

6. **`Tool`**
   - Tool definition
   - Fields: `id`, `userId`, `name`, `description`, `schema`, `endpoint`, `method`, `headers`, `timeout`
   - Relations: `chatbotTools`, `toolCalls`

7. **`ChatbotTool`**
   - Many-to-many: Chatbot ↔ Tool
   - Fields: `chatbotId`, `toolId`, `isEnabled`, `priority`, `config`

8. **`ToolCall`**
   - Tool execution tracking
   - Fields: `messageId`, `toolId`, `functionName`, `parameters`, `result`, `status`, `duration`

---

## 🔄 Request Flow

### **Example: Send Chat Message**

```
1. HTTP Request
   POST /api/v1/chat/message
   Headers: X-API-Key, X-User-Id
   Body: { conversationId, message }

2. Gateway Layer
   ├─ apiKeyValidator → Validate API key & user ID
   ├─ rateLimiter → Check rate limits
   └─ requestLogger → Log request

3. Route Handler
   chatRoutes.js → POST /message
   └─ chatValidator.validateSendMessage()

4. Controller
   chatController.sendMessage()
   ├─ Validate request
   └─ Call chatService.processMessage()

5. Service Layer
   chatService.processMessage()
   ├─ Get conversation & chatbot
   ├─ Get chatbot tools (if any)
   ├─ Get linked documents (if any)
   ├─ Create LangChain tools
   ├─ Retrieve RAG context (Pinecone)
   ├─ Create agent (createReactAgent)
   ├─ Invoke agent with message
   ├─ Save message & response (Prisma)
   ├─ Track tool calls (if any)
   └─ Return response

6. Response
   └─ JSON: { conversationId, message, response, toolCalls }
```

### **Example: Upload Document**

```
1. HTTP Request
   POST /api/v1/library/documents/upload
   Headers: X-API-Key, X-User-Id
   Body: multipart/form-data (files)

2. Gateway Layer
   ├─ apiKeyValidator
   ├─ Multer middleware (file validation)
   └─ rateLimiter

3. Route Handler
   libraryRoutes.js → POST /documents/upload

4. Controller
   libraryController.uploadDocuments()
   ├─ Upload file to Supabase Storage
   ├─ Create Document record (status: UPLOADED)
   ├─ Queue document processing job (BullMQ)
   └─ Return document info

5. Background Worker
   documentWorker.processDocumentJob()
   ├─ Call documentProcessor.processDocument()
   │  ├─ Download file from Supabase
   │  ├─ Extract text (LangChain loaders)
   │  ├─ Split into chunks
   │  ├─ Generate embeddings (OpenAI)
   │  └─ Store in Pinecone
   └─ Update document status (COMPLETED)

6. Response
   └─ JSON: { documents: [...] }
```

---

## 🎯 Key Features & Flows

### **1. RAG (Retrieval-Augmented Generation)**

**Flow**:
1. User uploads document → Stored in Supabase
2. Worker processes document:
   - Extract text → Chunk → Embed → Store in Pinecone
3. User links document to chatbot
4. User sends message to chatbot
5. System retrieves relevant chunks from Pinecone
6. Chunks added to agent's context
7. Agent generates response using context

**Namespace Strategy**:
- Library documents: `doc_{documentId}`
- Legacy chatbot documents: `chatbot_{chatbotId}`

### **2. Tool Integration**

**Flow**:
1. User creates tool (defines API endpoint, schema)
2. User attaches tool to chatbot
3. User sends message to chatbot
4. Agent decides to call tool (based on user message)
5. Tool executed via `externalToolExecutor`
6. Tool result added to agent context
7. Agent generates response using tool result

**Tool Execution**:
- HTTP request to external API
- Timeout handling (default: 30s)
- Error handling
- Result tracking in `ToolCall` table

### **3. Document Processing**

**Flow**:
1. Upload → Supabase Storage
2. Create DB record (status: `UPLOADED`)
3. Queue job (BullMQ)
4. Worker picks up job
5. Process:
   - Download → Extract → Chunk → Embed → Pinecone
6. Update status (`COMPLETED` or `FAILED`)

**Status Flow**:
- `UPLOADED` → `PROCESSING` → `COMPLETED` / `FAILED`

### **4. Widget System**

**Flow**:
1. User publishes chatbot
2. System generates embed code
3. Website embeds widget script
4. Widget loads chatbot config (public API)
5. User interacts with widget
6. Widget sends messages to public API
7. System processes message (same as regular chat)
8. Response sent back to widget

**Public Endpoints**:
- `/api/v1/widget/:chatbotId/config` - No auth
- `/api/v1/widget/:chatbotId/chat/*` - No auth

---

## 📊 Data Flow Summary

```
User Request
    ↓
Gateway (Auth, Rate Limit, Logging)
    ↓
Route Handler (Validation)
    ↓
Controller (HTTP Request/Response)
    ↓
Service (Business Logic)
    ↓
Database (Prisma) / External APIs (OpenAI, Pinecone, Supabase)
    ↓
Response
```

**Background Processing**:
```
Document Upload
    ↓
Queue Job (BullMQ/Redis)
    ↓
Worker Process
    ↓
Document Processor
    ↓
Supabase (Download) → LangChain (Extract) → OpenAI (Embed) → Pinecone (Store)
```

---

## 🔐 Security

1. **API Key Validation**: All `/api/v1/*` routes require `X-API-Key` header
2. **User ID Validation**: All routes require `X-User-Id` header
3. **Rate Limiting**: Applied to `/api/*` routes
4. **CORS**: Configured for widget embedding
5. **Input Validation**: Joi schemas for all requests
6. **Error Handling**: No sensitive data in error responses (production)

---

## 📝 Summary

**Architecture Pattern**: MVC (Model-View-Controller) with Service Layer

**Key Components**:
- **Entry Point**: `app.js` - Orchestrates all services
- **Config**: Centralized configuration managers
- **Gateway**: Middleware & validation
- **Modules**: Feature-based modules (chatbot, chat, library, tools, widget)
- **Services**: Shared business logic
- **Workers**: Background processing
- **Database**: PostgreSQL via Prisma
- **External Services**: OpenAI, Pinecone, Supabase, Redis

**Request Flow**: Gateway → Route → Controller → Service → Database/External APIs

**Background Processing**: Queue → Worker → Processor → External Services

This architecture provides:
- ✅ Modularity (feature-based modules)
- ✅ Scalability (background workers)
- ✅ Maintainability (clear separation of concerns)
- ✅ Extensibility (easy to add new features)

