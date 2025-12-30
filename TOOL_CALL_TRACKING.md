# Tool Call Tracking & Logging

## Overview

The system automatically tracks and logs all tool executions during conversations. Every time a tool is executed, a `ToolCall` record is created and linked to the message that triggered it.

---

## Database Schema

### ToolCall Model

```prisma
model ToolCall {
  id        String   @id @default(cuid())
  createdAt DateTime @default(now()) @map("created_at")

  // Relations
  messageId String  @map("message_id")
  message   Message @relation(fields: [messageId], references: [id], onDelete: Cascade)
  toolId    String  @map("tool_id")
  tool      Tool    @relation(fields: [toolId], references: [id], onDelete: Cascade)

  // Call Details
  functionName String @map("function_name") @db.VarChar(100)   // Called function name
  parameters   Json   @default("{}")          // Function parameters
  result       Json   @default("{}")          // Function result

  // Execution Info
  status       ToolCallStatus @default(PENDING)
  duration     Int?           // Execution time in ms
  error        String?        @db.Text        // Error message if failed

  @@index([messageId])
  @@index([toolId, status])
  @@index([createdAt])
  @@map("tool_calls")
}
```

### Relationships

```
Conversation
  └── Message[]
       └── ToolCall[]
            └── Tool
```

- **One Conversation** has many **Messages**
- **One Message** can have many **ToolCalls**
- **One ToolCall** belongs to one **Tool**

---

## How Tool Calls Are Tracked

### 1. During Tool Execution

When a tool is executed via `externalToolExecutor.executeExternalTool()`:

```javascript
// Step 1: Create ToolCall record (status: PENDING)
if (messageId) {
  toolCall = await this.prisma.toolCall.create({
    data: {
      messageId,           // Links to the message
      toolId: tool.id,     // Links to the tool
      functionName: tool.name,
      parameters: parameters || {},
      status: 'PENDING'
    }
  });
}

// Step 2: Execute the tool (make HTTP request)
// ... tool execution ...

// Step 3: Update ToolCall record with results
await this.prisma.toolCall.update({
  where: { id: toolCall.id },
  data: {
    result: result,
    status: success ? 'SUCCESS' : 'FAILED',
    duration: Date.now() - startTime,
    error: success ? null : `HTTP ${response.status}: ${response.statusText}`
  }
});
```

### 2. What Gets Logged

Each `ToolCall` record contains:

- **messageId**: Which message triggered the tool
- **toolId**: Which tool was executed
- **functionName**: The tool's function name (e.g., "checkAppointmentAvailability")
- **parameters**: The parameters passed to the tool (e.g., `{date: "2026-01-20", service_check: "Oil Change"}`)
- **result**: The tool's response (e.g., `{success: true, dates: [...]}`)
- **status**: `PENDING`, `SUCCESS`, or `FAILED`
- **duration**: Execution time in milliseconds
- **error**: Error message if execution failed
- **createdAt**: When the tool was executed

---

## Retrieving Tool Calls

### Get Conversation History with Tool Calls

**Endpoint:** `GET /api/v1/chat/conversation/:conversationId`

**Response includes:**

```json
{
  "success": true,
  "data": {
    "conversationId": "conv_123",
    "chatbot": {
      "id": "chatbot_456",
      "title": "Customer Support Bot",
      "agentName": "Sarah"
    },
    "messages": [
      {
        "id": "msg_789",
        "sender": "USER",
        "content": "Can you check appointment availability for Oil Change on 2026-01-20?",
        "timestamp": "2025-12-30T14:00:00Z",
        "metadata": {},
        "toolCalls": []  // No tools executed for user messages
      },
      {
        "id": "msg_790",
        "sender": "BOT",
        "content": "On January 20, 2026, we have the following appointment slots available...",
        "timestamp": "2025-12-30T14:00:01Z",
        "metadata": {},
        "toolCalls": [
          {
            "id": "toolcall_123",
            "tool": {
              "id": "tool_456",
              "name": "checkAppointmentAvailability",
              "displayName": "Check Appointment Availability",
              "description": "Fetches Appointment Availability"
            },
            "functionName": "checkAppointmentAvailability",
            "parameters": {
              "date": "2026-01-20",
              "service_check": "Oil Change"
            },
            "result": {
              "success": true,
              "exists": true,
              "serviceId": "srvc_generic_oil_change_cl_...",
              "dates": [...]
            },
            "status": "SUCCESS",
            "duration": 1411,
            "error": null,
            "executedAt": "2025-12-30T14:00:01Z"
          }
        ]
      }
    ],
    "stats": {
      "messageCount": 2,
      "createdAt": "2025-12-30T13:00:00Z",
      "lastMessageAt": "2025-12-30T14:00:01Z",
      "totalToolCalls": 1  // Total tools executed in this conversation
    }
  }
}
```

---

## Use Cases

### 1. **Debugging Tool Execution**

See which tools were called, with what parameters, and their results:

```javascript
// Get conversation
const conversation = await getConversationHistory(conversationId);

// Find messages with tool calls
const messagesWithTools = conversation.messages.filter(msg => msg.toolCalls.length > 0);

// Check each tool execution
messagesWithTools.forEach(msg => {
  console.log(`Message: ${msg.content}`);
  msg.toolCalls.forEach(tc => {
    console.log(`  Tool: ${tc.tool.displayName}`);
    console.log(`  Status: ${tc.status}`);
    console.log(`  Duration: ${tc.duration}ms`);
    if (tc.error) {
      console.log(`  Error: ${tc.error}`);
    }
  });
});
```

### 2. **Analytics & Reporting**

Track tool usage across conversations:

```sql
-- Most used tools
SELECT 
  t.display_name,
  COUNT(tc.id) as usage_count,
  AVG(tc.duration) as avg_duration,
  SUM(CASE WHEN tc.status = 'FAILED' THEN 1 ELSE 0 END) as failure_count
FROM tool_calls tc
JOIN tools t ON tc.tool_id = t.id
GROUP BY t.id, t.display_name
ORDER BY usage_count DESC;

-- Tool success rate
SELECT 
  t.display_name,
  COUNT(*) as total_calls,
  SUM(CASE WHEN tc.status = 'SUCCESS' THEN 1 ELSE 0 END) * 100.0 / COUNT(*) as success_rate
FROM tool_calls tc
JOIN tools t ON tc.tool_id = t.id
GROUP BY t.id, t.display_name;
```

### 3. **Audit Trail**

See complete history of tool executions:

- Which tools were called
- When they were called
- What parameters were used
- What results were returned
- Whether they succeeded or failed

### 4. **Performance Monitoring**

Track tool execution times:

```javascript
// Find slow tools
const slowTools = conversation.messages
  .flatMap(msg => msg.toolCalls)
  .filter(tc => tc.duration > 5000)  // Tools taking > 5 seconds
  .map(tc => ({
    tool: tc.tool.displayName,
    duration: tc.duration,
    message: conversation.messages.find(m => m.id === tc.messageId)?.content
  }));
```

---

## Example: Complete Flow

### User sends message:
```
User: "Can you check appointment availability for Oil Change on 2026-01-20?"
```

### System processes:
1. Message saved: `Message { id: "msg_790", sender: "BOT", ... }`
2. LLM decides to call `checkAppointmentAvailability` tool
3. ToolCall created: `ToolCall { status: "PENDING", ... }`
4. Tool executed: HTTP POST to API endpoint
5. ToolCall updated: `ToolCall { status: "SUCCESS", result: {...}, duration: 1411 }`
6. LLM generates response using tool result
7. Response saved: `Message { id: "msg_791", sender: "BOT", content: "On January 20..." }`

### When retrieving conversation:
```json
{
  "messages": [
    {
      "id": "msg_790",
      "sender": "USER",
      "content": "Can you check appointment availability...",
      "toolCalls": []
    },
    {
      "id": "msg_791",
      "sender": "BOT",
      "content": "On January 20, 2026, we have...",
      "toolCalls": [
        {
          "tool": {
            "displayName": "Check Appointment Availability"
          },
          "parameters": {
            "date": "2026-01-20",
            "service_check": "Oil Change"
          },
          "status": "SUCCESS",
          "duration": 1411
        }
      ]
    }
  ]
}
```

---

## API Endpoints

### Get Conversation History

**Endpoint:** `GET /api/v1/chat/conversation/:conversationId?limit=50`

**Query Parameters:**
- `limit` (optional): Number of messages to retrieve (1-100, default: 50)

**Response:**
- Includes all messages with their associated tool calls
- Tool calls include full tool information, parameters, results, and execution details

---

## Database Queries

### Get all tool calls for a conversation:

```javascript
const toolCalls = await prisma.toolCall.findMany({
  where: {
    message: {
      conversationId: conversationId
    }
  },
  include: {
    tool: true,
    message: {
      select: {
        id: true,
        content: true,
        sender: true,
        createdAt: true
      }
    }
  },
  orderBy: {
    createdAt: 'asc'
  }
});
```

### Get tool calls for a specific message:

```javascript
const toolCalls = await prisma.toolCall.findMany({
  where: {
    messageId: messageId
  },
  include: {
    tool: true
  }
});
```

### Get failed tool calls:

```javascript
const failedCalls = await prisma.toolCall.findMany({
  where: {
    status: 'FAILED',
    message: {
      conversationId: conversationId
    }
  },
  include: {
    tool: true,
    message: true
  }
});
```

---

## Summary

✅ **Tool calls ARE being logged** - Every tool execution creates a `ToolCall` record

✅ **Tool calls ARE linked to messages** - Each `ToolCall` has a `messageId` linking it to the message that triggered it

✅ **Tool calls ARE included in conversation history** - When you retrieve a conversation, you can see:
- Which tools were executed
- When they were executed (which message)
- What parameters were passed
- What results were returned
- Whether they succeeded or failed
- How long they took to execute

✅ **Complete audit trail** - Full history of all tool executions in every conversation

---

## Next Steps

You can now:
1. ✅ Retrieve conversations and see tool execution history
2. ✅ Debug tool failures by checking error messages
3. ✅ Analyze tool usage patterns
4. ✅ Monitor tool performance
5. ✅ Build analytics dashboards

The tool call tracking system is fully functional and provides complete visibility into tool executions during conversations!

