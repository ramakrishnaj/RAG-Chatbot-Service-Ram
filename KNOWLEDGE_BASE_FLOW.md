# Knowledge Base System - Complete Flow

## Overview
The Knowledge Base system allows users to upload documents, process them into vector embeddings, and link them to chatbots for RAG (Retrieval-Augmented Generation) functionality. When users chat with a chatbot, it can retrieve relevant information from linked documents to provide accurate, context-aware responses.

---

## Architecture

### Database Schema

#### 1. **Document Model** (`documents` table)
Stores all user-uploaded documents:
- `id` - Unique document identifier
- `userId` - Owner of the document
- `title`, `description`, `tags` - Metadata
- `originalName`, `fileSize`, `mimeType` - File information
- `storageKey`, `storageUrl` - Supabase storage references
- `status` - Processing status: `UPLOADED`, `PROCESSING`, `COMPLETED`, `FAILED`
- `extractedText` - Full text extracted from document
- `chunkCount`, `vectorCount` - Processing statistics
- `embeddingModel` - Model used for embeddings

#### 2. **ChatbotDocument Model** (`chatbot_documents` table)
Many-to-many relationship linking documents to chatbots:
- `id` - Unique link identifier
- `chatbotId` - Chatbot that uses this document
- `documentId` - Document being linked
- `isActive` - Whether the link is active
- `priority` - Priority level (1-10, higher = more relevant)
- `addedBy` - User who created the link
- `config` - Link-specific configuration (JSON)
- `createdAt` - When the link was created

**Unique Constraint**: `[chatbotId, documentId]` - Prevents duplicate links

---

## User Flow

### Step 1: Upload Documents to Library

**Endpoint**: `POST /api/v1/library/documents/upload`

**Headers Required**:
- `X-API-Key`: API secret key
- `X-User-Id`: User identifier

**Request**:
- `multipart/form-data` with files
- Optional: `title`, `description`, `tags` (JSON array)

**Process**:
1. Files are uploaded to Supabase Storage
2. Document records are created in database with status `UPLOADED`
3. Documents are queued for background processing (text extraction, chunking, embedding)
4. Status updates: `UPLOADED` → `PROCESSING` → `COMPLETED` (or `FAILED`)

**Response**:
```json
{
  "success": true,
  "data": {
    "documents": [
      {
        "id": "doc_123...",
        "title": "My Document",
        "originalName": "document.pdf",
        "fileSize": 1024000,
        "status": "UPLOADED",
        "uploadedAt": "2025-01-01T12:00:00Z"
      }
    ]
  }
}
```

---

### Step 2: Access User's Document Library

**Endpoint**: `GET /api/v1/library/documents`

**Query Parameters**:
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20)
- `search` - Search in title/description
- `status` - Filter by status (`UPLOADED`, `PROCESSING`, `COMPLETED`, `FAILED`)
- `tags` - Filter by tags (comma-separated)

**Response**:
```json
{
  "success": true,
  "data": {
    "documents": [
      {
        "id": "doc_123...",
        "title": "My Document",
        "description": "Document description",
        "originalName": "document.pdf",
        "fileSize": 1024000,
        "status": "COMPLETED",
        "tags": ["important", "guide"],
        "vectorCount": 150,
        "chunkCount": 50,
        "createdAt": "2025-01-01T12:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1,
      "totalPages": 1
    }
  }
}
```

**Important**: Only documents with `status: "COMPLETED"` can be linked to chatbots.

---

### Step 3: Link Documents to Chatbot

**Endpoint**: `POST /api/v1/chatbots/:chatbotId/knowledge-base/link`

**Request Body**:
```json
{
  "documentIds": ["doc_123...", "doc_456..."],
  "priority": 7,
  "config": {
    "searchWeight": 1.2,
    "contextLimit": 6
  }
}
```

**Validation**:
1. Chatbot must exist and belong to the user
2. All documents must exist and belong to the user
3. All documents must have `status: "COMPLETED"`
4. Duplicate links are skipped (already linked documents)

**Process**:
1. Verifies chatbot ownership
2. Verifies document ownership and status
3. Checks for existing links (prevents duplicates)
4. Creates `ChatbotDocument` records for new links
5. Returns list of linked and skipped documents

**Response**:
```json
{
  "success": true,
  "data": {
    "linkedDocuments": [
      {
        "linkId": "link_123...",
        "documentId": "doc_123...",
        "document": {
          "id": "doc_123...",
          "title": "My Document",
          "originalName": "document.pdf",
          "fileSize": 1024000,
          "vectorCount": 150
        },
        "priority": 7,
        "isActive": true,
        "linkedAt": "2025-01-01T12:00:00Z"
      }
    ],
    "skippedDocuments": ["doc_456..."] // Already linked
  }
}
```

---

### Step 4: View Chatbot's Knowledge Base

**Endpoint**: `GET /api/v1/chatbots/:chatbotId/knowledge-base`

**Query Parameters**:
- `includeInactive` - Include inactive links (default: false)

**Response**:
```json
{
  "success": true,
  "data": {
    "chatbotId": "chatbot_123...",
    "chatbotTitle": "My Chatbot",
    "documents": [
      {
        "linkId": "link_123...",
        "documentId": "doc_123...",
        "document": {
          "id": "doc_123...",
          "title": "My Document",
          "description": "Document description",
          "originalName": "document.pdf",
          "fileSize": 1024000,
          "status": "COMPLETED",
          "vectorCount": 150,
          "embeddingModel": "text-embedding-ada-002"
        },
        "priority": 7,
        "isActive": true,
        "config": {},
        "linkedAt": "2025-01-01T12:00:00Z",
        "addedBy": "user_123..."
      }
    ],
    "stats": {
      "totalDocuments": 5,
      "activeDocuments": 4,
      "totalVectors": 750,
      "totalFileSize": 5120000,
      "statusBreakdown": {
        "COMPLETED": 4,
        "PROCESSING": 1
      }
    }
  }
}
```

---

### Step 5: Manage Document Links

#### Update Link Settings
**Endpoint**: `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId`

**Request Body**:
```json
{
  "priority": 9,
  "isActive": true,
  "config": {
    "searchWeight": 1.5,
    "contextLimit": 8
  }
}
```

#### Unlink Single Document
**Endpoint**: `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId`

#### Unlink Multiple Documents
**Endpoint**: `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink`

**Request Body**:
```json
{
  "documentIds": ["doc_123...", "doc_456..."],
  "linkIds": ["link_789..."] // Alternative: use linkIds
}
```

---

### Step 6: Search Knowledge Base

**Endpoint**: `POST /api/v1/chatbots/:chatbotId/knowledge-base/search`

**Request Body**:
```json
{
  "query": "What is the refund policy?",
  "limit": 5,
  "threshold": 0.7
}
```

**Process**:
1. Gets all active linked documents for the chatbot
2. Generates embedding vector for the search query
3. Performs similarity search across all linked documents using Pinecone
4. Filters results by similarity threshold
5. Sorts by similarity score and priority
6. Returns top N results

**Response**:
```json
{
  "success": true,
  "data": {
    "results": [
      {
        "documentId": "doc_123...",
        "documentTitle": "My Document",
        "similarity": 0.85,
        "content": "The refund policy states that...",
        "metadata": {
          "linkId": "link_123...",
          "priority": 7,
          "vectorCount": 150,
          "chunkMetadata": {...}
        }
      }
    ],
    "searchQuery": "What is the refund policy?",
    "totalDocuments": 5,
    "searchParams": {
      "limit": 5,
      "threshold": 0.7
    }
  }
}
```

---

## How Chatbots Use Knowledge Base (RAG)

### During Chat Conversations

When a user sends a message to a chatbot:

1. **Check for Linked Documents**
   - `chatService.getLinkedDocuments(chatbotId)` retrieves all active linked documents
   - Only documents with `status: "COMPLETED"` are used

2. **Retrieve Relevant Context**
   - `chatService.retrieveRelevantContext(chatbotId, query, limit)` is called
   - Generates embedding vector for the user's query
   - Searches across all linked documents using vector similarity
   - Returns top N most relevant chunks (sorted by priority and similarity)

3. **Build RAG Chain**
   - If linked documents exist → Creates RAG-enabled chat chain
   - If no linked documents → Creates simple chat chain (no RAG)

4. **Generate Response**
   - RAG context is injected into the system prompt
   - LLM generates response using both:
     - The retrieved context from knowledge base
     - The conversation history
     - Any attached tools (function calling)

### RAG Context Format

The retrieved context is formatted as:
```
[1] From "Document Title 1":
Relevant content chunk 1...

[2] From "Document Title 2":
Relevant content chunk 2...
```

This context is added to the system prompt, allowing the LLM to answer questions based on the linked documents.

---

## Vector Storage Architecture

### Pinecone Index Structure

Each document gets its own namespace in Pinecone:
- **Namespace**: `doc_{documentId}`
- **Vectors**: Text chunks from the document
- **Metadata**: Document ID, chunk index, etc.

### Vector Store Retrieval

When searching:
1. For each linked document, get vector store: `langchainManager.getVectorStore("doc_{documentId}")`
2. Perform similarity search: `vectorStore.similaritySearchVectorWithScore(queryVector, limit)`
3. Filter by similarity threshold (default: 0.7)
4. Sort by priority (from `ChatbotDocument.priority`) and similarity score
5. Return top N results

---

## Priority System

Documents can have different priority levels (1-10):
- **Higher priority** = More relevant/important
- Priority affects:
  - Search result ordering (higher priority first)
  - Context selection when multiple documents match
  - RAG chain behavior

**Default Priority**: 5

---

## Document Processing Flow

1. **Upload** → Document uploaded to Supabase Storage
2. **Queue** → Job added to BullMQ queue
3. **Extract** → Text extracted from file (PDF, DOCX, TXT, etc.)
4. **Chunk** → Text split into chunks (using LangChain RecursiveCharacterTextSplitter)
5. **Embed** → Chunks converted to vectors using OpenAI embeddings
6. **Store** → Vectors stored in Pinecone (namespace: `doc_{documentId}`)
7. **Complete** → Document status updated to `COMPLETED`

**Only `COMPLETED` documents can be linked to chatbots.**

---

## Key Features

### 1. **Multi-Document Support**
- Chatbots can have multiple documents linked
- Search happens across all linked documents
- Results are aggregated and sorted

### 2. **Priority-Based Ranking**
- Documents with higher priority appear first in search results
- Useful for prioritizing important documents

### 3. **Active/Inactive Links**
- Links can be deactivated without unlinking
- Only active links are used in RAG
- Allows temporary disabling without losing the link

### 4. **Link-Specific Configuration**
- Each link can have custom config (JSON)
- Supports `searchWeight`, `contextLimit`, etc.
- Allows fine-tuning per chatbot-document relationship

### 5. **Vector Search**
- Uses Pinecone for fast similarity search
- Supports semantic search (not just keyword matching)
- Configurable similarity threshold

---

## API Endpoints Summary

### Document Library
- `POST /api/v1/library/documents/upload` - Upload documents
- `GET /api/v1/library/documents` - List user's documents
- `GET /api/v1/library/documents/:documentId` - Get document details
- `PUT /api/v1/library/documents/:documentId` - Update document
- `DELETE /api/v1/library/documents/:documentId` - Delete document
- `POST /api/v1/library/documents/:documentId/reprocess` - Reprocess document

### Knowledge Base (Linking)
- `POST /api/v1/chatbots/:chatbotId/knowledge-base/link` - Link documents
- `GET /api/v1/chatbots/:chatbotId/knowledge-base` - Get chatbot's KB
- `PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId` - Update link
- `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId` - Unlink single
- `DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink` - Unlink multiple
- `POST /api/v1/chatbots/:chatbotId/knowledge-base/search` - Search KB

---

## Security & Access Control

1. **User Isolation**: All operations verify `userId` from `X-User-Id` header
2. **Ownership Verification**: 
   - Users can only access their own documents
   - Users can only link documents they own
   - Users can only manage chatbots they own
3. **API Key Required**: All endpoints require valid `X-API-Key` header
4. **Status Validation**: Only `COMPLETED` documents can be linked

---

## Error Handling

### Common Errors

1. **Document Not Found**
   - Document doesn't exist or doesn't belong to user
   - Response: `404 NOT_FOUND`

2. **Document Not Processed**
   - Document status is not `COMPLETED`
   - Response: `400 BAD_REQUEST` with message listing unprocessed documents

3. **Already Linked**
   - Document is already linked to the chatbot
   - Response: `400 BAD_REQUEST` with `ALREADY_LINKED` code

4. **Chatbot Not Found**
   - Chatbot doesn't exist or doesn't belong to user
   - Response: `404 NOT_FOUND`

5. **Vector Search Failure**
   - Pinecone search fails (network, configuration, etc.)
   - Falls back gracefully, returns empty results with warning

---

## Example Complete Workflow

```bash
# 1. Upload a document
curl -X POST https://api.example.com/api/v1/library/documents/upload \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123" \
  -F "documents=@document.pdf" \
  -F "title=Product Guide" \
  -F "tags=[\"guide\", \"product\"]"

# Response: { "id": "doc_123...", "status": "UPLOADED" }

# 2. Wait for processing (poll status or use webhooks)
# Status will change: UPLOADED → PROCESSING → COMPLETED

# 3. List your documents
curl -X GET "https://api.example.com/api/v1/library/documents?status=COMPLETED" \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123"

# 4. Link document to chatbot
curl -X POST https://api.example.com/api/v1/chatbots/chatbot_456/knowledge-base/link \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123" \
  -H "Content-Type: application/json" \
  -d '{
    "documentIds": ["doc_123..."],
    "priority": 8
  }'

# 5. View chatbot's knowledge base
curl -X GET https://api.example.com/api/v1/chatbots/chatbot_456/knowledge-base \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123"

# 6. Search knowledge base
curl -X POST https://api.example.com/api/v1/chatbots/chatbot_456/knowledge-base/search \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What are the product features?",
    "limit": 5
  }'

# 7. Chat with chatbot (automatically uses knowledge base)
curl -X POST https://api.example.com/api/v1/chat/message \
  -H "X-API-Key: your_api_key" \
  -H "X-User-Id: user123" \
  -H "Content-Type: application/json" \
  -d '{
    "chatbotId": "chatbot_456",
    "message": "What are the product features?",
    "conversationId": "conv_789"
  }'
# The chatbot will automatically retrieve relevant context from linked documents
```

---

## Technical Details

### Vector Embeddings
- **Model**: OpenAI `text-embedding-ada-002`
- **Dimensions**: 1536
- **Chunk Size**: Configurable (default: 1000 characters)
- **Chunk Overlap**: Configurable (default: 200 characters)

### Pinecone Configuration
- **Index Name**: From `PINECONE_INDEX_NAME` env var
- **Namespace Pattern**: `doc_{documentId}` for each document
- **Similarity Metric**: Cosine similarity

### Background Processing
- **Queue System**: BullMQ with Redis
- **Worker**: `src/workers/worker.js`
- **Processing**: Async, non-blocking
- **Retry**: Automatic retry on failure

---

## Best Practices

1. **Document Organization**
   - Use descriptive titles and descriptions
   - Tag documents for easy filtering
   - Keep documents focused (one topic per document)

2. **Priority Management**
   - Set higher priority (8-10) for critical documents
   - Use medium priority (5-7) for general documents
   - Use lower priority (1-4) for reference materials

3. **Linking Strategy**
   - Link only relevant documents to each chatbot
   - Too many documents can slow down search
   - Use priority to control which documents are more important

4. **Monitoring**
   - Check document processing status regularly
   - Monitor vector counts (more vectors = more storage)
   - Review search results to tune threshold and priority

5. **Performance**
   - Keep documents under 10MB for faster processing
   - Use appropriate chunk sizes for your content type
   - Monitor Pinecone usage and costs

