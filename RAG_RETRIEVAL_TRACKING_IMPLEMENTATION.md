# RAG Retrieval Tracking Implementation

## Overview

Implemented complete audit trail for RAG (Retrieval-Augmented Generation) knowledge base usage, similar to tool call tracking. Every RAG retrieval is now logged and linked to the specific message that triggered it.

---

## What Was Implemented

### 1. Database Schema

**New Model: `RAGRetrieval`**

```prisma
model RAGRetrieval {
  id        String   @id @default(cuid())
  createdAt DateTime @default(now()) @map("created_at")

  // Relations
  messageId String  @map("message_id")
  message   Message @relation(fields: [messageId], references: [id], onDelete: Cascade)
  chatbotId String  @map("chatbot_id")
  chatbot   Chatbot @relation(fields: [chatbotId], references: [id], onDelete: Cascade)

  // Retrieval Details
  query           String  @db.Text        // User query that triggered retrieval
  retrievedChunks Json    @default("[]")  // Array of retrieved chunks with metadata
  
  // Summary
  totalDocumentsSearched Int     @default(0) @map("total_documents_searched")
  totalChunksRetrieved   Int     @default(0) @map("total_chunks_retrieved")
  averageSimilarity      Float?  @map("average_similarity")
  contextLength          Int     @default(0) @map("context_length")

  // Execution Info
  status   RAGRetrievalStatus @default(PENDING)
  duration Int?               // Retrieval time in ms
  error    String?            @db.Text

  @@index([messageId])
  @@index([chatbotId, createdAt])
  @@index([createdAt])
  @@map("rag_retrievals")
}
```

**New Enum: `RAGRetrievalStatus`**

```prisma
enum RAGRetrievalStatus {
  PENDING
  SUCCESS
  FAILED
}
```

**Updated Models:**
- `Message`: Added `ragRetrievals RAGRetrieval[]` relation
- `Chatbot`: Added `ragRetrievals RAGRetrieval[]` relation

---

### 2. Modified `retrieveRelevantContext` Method

**Before:**
- Only logged to console
- No database tracking
- No message linkage

**After:**
- Accepts `messageId` parameter for tracking
- Creates `RAGRetrieval` record before retrieval (status: PENDING)
- Tracks all retrieval details:
  - Query text
  - Retrieved chunks with full metadata
  - Documents searched
  - Similarity scores
  - Duration
- Updates record with results (status: SUCCESS/FAILED)
- Handles errors and logs them

**Key Changes:**
```javascript
async retrieveRelevantContext(chatbotId, query, limit = 4, messageId = null) {
  // Create RAG retrieval record
  if (messageId) {
    ragRetrieval = await this.prisma.rAGRetrieval.create({
      data: {
        messageId,
        chatbotId,
        query,
        status: 'PENDING',
        // ...
      }
    });
  }
  
  // Perform retrieval...
  
  // Update with results
  if (ragRetrieval) {
    await this.prisma.rAGRetrieval.update({
      where: { id: ragRetrieval.id },
      data: {
        status: 'SUCCESS',
        retrievedChunks: limitedChunks,
        totalDocumentsSearched: linkedDocuments.length,
        totalChunksRetrieved: limitedChunks.length,
        averageSimilarity: averageSimilarity,
        duration: Date.now() - startTime,
        // ...
      }
    });
  }
}
```

---

### 3. Updated Response Generation

**Modified `generateResponseWithLangChainTools`:**
- Now passes `messageId` to `retrieveRelevantContext`
- Ensures RAG retrievals are tracked for each message

```javascript
ragContext = await this.retrieveRelevantContext(chatbot.id, message, 4, messageId);
```

---

### 4. Enhanced Conversation History

**Updated `getConversationHistory`:**
- Now includes `ragRetrievals` in message query
- Returns RAG retrieval data with each message
- Adds `totalRAGRetrievals` to conversation stats

**Response Structure:**
```json
{
  "messages": [
    {
      "id": "msg_123",
      "sender": "USER",
      "content": "What is the return policy?",
      "ragRetrievals": [
        {
          "id": "rag_456",
          "query": "What is the return policy?",
          "retrievedChunks": [
            {
              "documentId": "doc_789",
              "documentTitle": "Return Policy",
              "content": "Our return policy allows...",
              "similarityScore": 0.92,
              "priority": 8,
              "chunkIndex": 5
            }
          ],
          "totalDocumentsSearched": 3,
          "totalChunksRetrieved": 2,
          "averageSimilarity": 0.89,
          "contextLength": 450,
          "status": "SUCCESS",
          "duration": 234,
          "retrievedAt": "2025-12-30T16:00:00Z"
        }
      ]
    }
  ],
  "stats": {
    "totalRAGRetrievals": 1
  }
}
```

---

## Data Tracked

### For Each RAG Retrieval:

1. **Query Information:**
   - Original user query text
   - Message ID that triggered it

2. **Retrieved Chunks:**
   - Document ID and title
   - Chunk content
   - Similarity score
   - Document priority
   - Chunk index
   - Metadata

3. **Search Statistics:**
   - Total documents searched
   - Total chunks retrieved
   - Average similarity score
   - Context length (formatted)

4. **Execution Metrics:**
   - Status (PENDING, SUCCESS, FAILED)
   - Duration (milliseconds)
   - Error message (if failed)

---

## Benefits

### 1. **Complete Audit Trail**
- See exactly what knowledge base content was used for each message
- Track which documents are most useful
- Identify which queries trigger RAG retrievals

### 2. **Analytics & Reporting**
- Analyze retrieval patterns
- Measure retrieval performance
- Track document usage statistics
- Identify frequently accessed content

### 3. **Debugging**
- See what context was retrieved for each response
- Debug why certain information wasn't found
- Verify retrieval quality (similarity scores)

### 4. **Performance Monitoring**
- Track retrieval times
- Identify slow retrievals
- Monitor system performance

### 5. **Quality Assurance**
- Verify RAG is working correctly
- Check similarity scores
- Ensure relevant content is being retrieved

---

## API Response Example

### Get Conversation History

**Endpoint:** `GET /api/v1/chat/conversation/:conversationId`

**Response:**
```json
{
  "success": true,
  "data": {
    "conversationId": "conv_123",
    "messages": [
      {
        "id": "msg_456",
        "sender": "USER",
        "content": "What is your return policy?",
        "timestamp": "2025-12-30T16:00:00Z",
        "ragRetrievals": [
          {
            "id": "rag_789",
            "query": "What is your return policy?",
            "retrievedChunks": [
              {
                "documentId": "doc_001",
                "documentTitle": "Return Policy Document",
                "content": "Our return policy allows customers to return items within 30 days...",
                "similarityScore": 0.92,
                "priority": 8,
                "chunkIndex": 3
              },
              {
                "documentId": "doc_001",
                "documentTitle": "Return Policy Document",
                "content": "To initiate a return, please contact customer service...",
                "similarityScore": 0.87,
                "priority": 8,
                "chunkIndex": 4
              }
            ],
            "totalDocumentsSearched": 5,
            "totalChunksRetrieved": 2,
            "averageSimilarity": 0.895,
            "contextLength": 450,
            "status": "SUCCESS",
            "duration": 234,
            "error": null,
            "retrievedAt": "2025-12-30T16:00:01Z"
          }
        ],
        "toolCalls": []
      },
      {
        "id": "msg_457",
        "sender": "BOT",
        "content": "Our return policy allows customers to return items within 30 days...",
        "timestamp": "2025-12-30T16:00:02Z",
        "ragRetrievals": [],
        "toolCalls": []
      }
    ],
    "stats": {
      "messageCount": 2,
      "totalToolCalls": 0,
      "totalRAGRetrievals": 1
    }
  }
}
```

---

## Database Queries

### Get all RAG retrievals for a conversation:

```javascript
const retrievals = await prisma.rAGRetrieval.findMany({
  where: {
    message: {
      conversationId: conversationId
    }
  },
  include: {
    message: {
      select: {
        id: true,
        content: true,
        sender: true,
        createdAt: true
      }
    },
    chatbot: {
      select: {
        id: true,
        title: true
      }
    }
  },
  orderBy: {
    createdAt: 'asc'
  }
});
```

### Get RAG retrievals for a specific message:

```javascript
const retrievals = await prisma.rAGRetrieval.findMany({
  where: {
    messageId: messageId
  },
  include: {
    chatbot: true
  }
});
```

### Get failed RAG retrievals:

```javascript
const failedRetrievals = await prisma.rAGRetrieval.findMany({
  where: {
    status: 'FAILED',
    message: {
      conversationId: conversationId
    }
  },
  include: {
    message: true,
    chatbot: true
  }
});
```

### Analytics: Most used documents

```sql
SELECT 
  jsonb_array_elements(rr."retrievedChunks")->>'documentId' as document_id,
  jsonb_array_elements(rr."retrievedChunks")->>'documentTitle' as document_title,
  COUNT(*) as usage_count,
  AVG((jsonb_array_elements(rr."retrievedChunks")->>'similarityScore')::float) as avg_similarity
FROM rag_retrievals rr
WHERE rr.status = 'SUCCESS'
GROUP BY document_id, document_title
ORDER BY usage_count DESC;
```

---

## Migration

**Migration File:** `prisma/migrations/20251230160612_add_rag_retrieval_tracking/migration.sql`

**Applied:** ✅ Successfully applied to database

**Prisma Client:** ✅ Regenerated with new model

---

## Testing

### Test Scenarios:

1. **Basic RAG Retrieval:**
   - Send message that triggers RAG
   - Verify `RAGRetrieval` record is created
   - Check all fields are populated correctly

2. **Multiple Retrievals:**
   - Send multiple messages with RAG
   - Verify each has its own `RAGRetrieval` record
   - Check conversation history includes all retrievals

3. **Error Handling:**
   - Simulate RAG retrieval failure
   - Verify status is set to FAILED
   - Check error message is stored

4. **Conversation History:**
   - Retrieve conversation with RAG retrievals
   - Verify `ragRetrievals` array is included
   - Check stats include `totalRAGRetrievals`

---

## Comparison: Tool Calls vs RAG Retrievals

| Feature | Tool Calls | RAG Retrievals |
|---------|-----------|----------------|
| Database Model | `ToolCall` | `RAGRetrieval` |
| Linked to Message | ✅ Yes | ✅ Yes |
| Status Tracking | ✅ Yes | ✅ Yes |
| Duration Tracking | ✅ Yes | ✅ Yes |
| Error Tracking | ✅ Yes | ✅ Yes |
| Parameters Stored | ✅ Yes | ✅ Yes (query) |
| Results Stored | ✅ Yes | ✅ Yes (chunks) |
| Included in API | ✅ Yes | ✅ Yes |
| Analytics Ready | ✅ Yes | ✅ Yes |

---

## Next Steps

1. ✅ **Schema Created** - RAGRetrieval model added
2. ✅ **Migration Applied** - Database updated
3. ✅ **Tracking Implemented** - retrieveRelevantContext updated
4. ✅ **API Updated** - Conversation history includes retrievals
5. ⏳ **Testing** - End-to-end testing needed
6. ⏳ **Analytics Dashboard** - Build analytics using retrieval data
7. ⏳ **Documentation** - Update API docs with RAG retrieval fields

---

## Summary

✅ **Complete RAG retrieval tracking is now implemented!**

- Every RAG retrieval is logged to the database
- Linked to the specific message that triggered it
- Full details stored (query, chunks, scores, duration)
- Included in conversation history API
- Ready for analytics and reporting

The system now provides complete visibility into knowledge base usage, matching the level of detail provided for tool calls!

