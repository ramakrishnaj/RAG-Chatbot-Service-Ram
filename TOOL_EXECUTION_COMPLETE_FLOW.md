# Complete Tool Execution Flow - Deep Dive

## Overview

This document explains the complete end-to-end flow of how tools are executed during chat conversations, from tool creation to final response generation.

---

## Architecture Overview

```
User Message → Chat Service → LangChain Agent → Tool Execution → External API → Result → LLM → Final Response
```

---

## Phase 1: Tool Setup (Pre-Chat)

### 1.1 Tool Creation
**Endpoint:** `POST /api/v1/tools`

**Flow:**
```
User → toolController.createTool()
  → toolService.createTool()
  → Validates tool name uniqueness
  → Validates JSON Schema
  → Creates Tool record in database
  → Returns tool with ID
```

**Tool Data Structure:**
```javascript
{
  id: "tool_123",
  userId: "user_456",
  name: "get_weather",
  displayName: "Get Weather Information",
  description: "Fetches current weather for a city",
  category: "EXTERNAL",
  endpoint: "https://api.weather.com/v1/weather",
  method: "POST",
  schema: {
    type: "object",
    properties: {
      city: { type: "string", x-parameter-location: "body" }
    },
    required: ["city"]
  },
  headers: { "Authorization": "Bearer token" },
  config: {
    bodyFormat: "json",  // or "form", "multipart", "raw", "xml"
    contentType: "application/json"
  },
  isPublic: false,
  isActive: true
}
```

### 1.2 Tool Attachment to Chatbot
**Endpoint:** `POST /api/v1/chatbots/:chatbotId/tools/attach`

**Flow:**
```
User → toolController.attachTool()
  → toolService.attachToolToChatbot()
  → Verifies chatbot ownership
  → Verifies tool access (own or public)
  → Creates ChatbotTool record (linking table)
  → Returns attachment
```

**ChatbotTool Record:**
```javascript
{
  id: "chatbot_tool_789",
  chatbotId: "chatbot_123",
  toolId: "tool_456",
  isEnabled: true,
  priority: 8,  // 1-10, higher = more likely to be called
  config: {}  // Chatbot-specific tool config
}
```

---

## Phase 2: Chat Message Processing

### 2.1 User Sends Message
**Endpoint:** `POST /api/v1/chat/message`

**Request:**
```json
{
  "conversationId": "conv_123",
  "message": "What's the weather in London?"
}
```

### 2.2 Chat Service Processes Message
**File:** `src/modules/chat/services/chatService.js`

**Flow:**
```javascript
chatController.sendMessage()
  → chatService.processMessage()
  → Validates conversation
  → Saves user message to database
  → Gets chat chain (with or without RAG)
  → Calls generateResponse()
```

### 2.3 Get Chatbot Tools
**Method:** `chatService.getChatbotTools(chatbotId)`

**Code Location:** Line 540-566 in `chatService.js`

**What It Does:**
1. Queries `ChatbotTool` table for enabled tools
2. Filters only active EXTERNAL tools
3. Orders by priority (desc) then creation date
4. Returns array of `ChatbotTool` objects with full `tool` data

**Query:**
```javascript
const chatbotTools = await prisma.chatbotTool.findMany({
  where: {
    chatbotId,
    isEnabled: true,
  },
  include: {
    tool: true,  // Includes full tool data
  },
  orderBy: [
    { priority: 'desc' },
    { createdAt: 'asc' },
  ],
});

// Filter only active EXTERNAL tools
const activeExternalTools = chatbotTools.filter(
  (ct) => ct.tool.isActive && ct.tool.category === 'EXTERNAL'
);
```

**Result:**
```javascript
[
  {
    id: "chatbot_tool_789",
    chatbotId: "chatbot_123",
    toolId: "tool_456",
    priority: 8,
    isEnabled: true,
    tool: {
      id: "tool_456",
      name: "get_weather",
      displayName: "Get Weather Information",
      description: "Fetches current weather for a city",
      endpoint: "https://api.weather.com/v1/weather",
      method: "POST",
      schema: { ... },
      config: { bodyFormat: "json" },
      // ... full tool data
    }
  }
]
```

---

## Phase 3: Tool Conversion to LangChain Format

### 3.1 Generate Response with Tools
**Method:** `chatService.generateResponseWithLangChainTools()`

**Code Location:** Line 305-394 in `chatService.js`

**Flow:**
```javascript
// Step 1: Convert tools to LangChain format
const langchainTools = LangChainToolAdapter.createLangChainTools(
  chatbotTools, 
  messageId
);
```

### 3.2 LangChain Tool Adapter
**File:** `src/services/langchainToolAdapter.js`

**Method:** `LangChainToolAdapter.createLangChainTools()`

**What It Does:**

1. **Iterates through each ChatbotTool:**
   ```javascript
   chatbotTools.map((chatbotTool, index) => {
     const toolData = chatbotTool.tool;  // Extract tool data
   ```

2. **Validates Tool Data:**
   - Checks if tool has `name` and `description`
   - Validates schema structure

3. **Converts JSON Schema to Zod Schema:**
   ```javascript
   // JSON Schema → Zod Schema
   {
     type: "object",
     properties: {
       city: { type: "string" }
     }
   }
   ↓
   z.object({
     city: z.string().describe("city parameter")
   })
   ```

4. **Creates LangChain Tool:**
   ```javascript
   return tool(
     async (input) => {
       // This function is called when LLM decides to use the tool
       const result = await externalToolExecutor.executeExternalTool(
         toolData,
         input,  // Parameters from LLM
         messageId
       );
       return formattedResult;
     },
     {
       name: toolData.name,  // "get_weather"
       description: toolData.description,  // "Fetches current weather..."
       schema: zodSchema  // Zod schema for validation
     }
   );
   ```

**Result:** Array of LangChain `DynamicTool` objects ready for OpenAI function calling

---

## Phase 4: LLM Decision & Tool Calling

### 4.1 Create React Agent
**Code Location:** Line 363-367 in `chatService.js`

```javascript
const agentExecutor = createReactAgent({
  llm: model,  // ChatOpenAI with function calling enabled
  tools: langchainTools,  // Array of LangChain tools
  stateModifier: completeSystemPrompt,  // System prompt with RAG context
});
```

### 4.2 Execute Agent
**Code Location:** Line 375-383 in `chatService.js`

```javascript
const result = await agentExecutor.invoke({
  messages: [
    ...chatHistory,  // Previous conversation
    { role: 'user', content: message }  // Current message
  ]
});
```

### 4.3 LLM Decision Process

**What Happens Inside LangChain Agent:**

1. **LLM Receives:**
   - User message: "What's the weather in London?"
   - System prompt with RAG context (if available)
   - Available tools: `[{name: "get_weather", description: "...", schema: {...}}]`

2. **LLM Analyzes:**
   - User wants weather information
   - Has a tool called "get_weather"
   - Tool description matches the request

3. **LLM Decides:**
   - Should call `get_weather` tool
   - Extracts parameters: `{city: "London"}`

4. **LLM Calls Tool:**
   ```javascript
   // LangChain internally calls:
   tool.func({ city: "London" })
   ```

---

## Phase 5: Tool Execution

### 5.1 LangChain Tool Function Called
**File:** `src/services/langchainToolAdapter.js` (Line 74-137)

**Flow:**
```javascript
// When LLM calls the tool, this function executes:
async (input) => {
  // input = { city: "London" } (from LLM)
  
  // Execute external tool
  const result = await externalToolExecutor.executeExternalTool(
    toolData,      // Full tool object
    input,         // Parameters from LLM
    messageId      // For tracking
  );
  
  // Format result for LLM
  return formattedResult;
}
```

### 5.2 External Tool Executor
**File:** `src/services/externalToolExecutor.js`

**Method:** `executeExternalTool(tool, parameters, messageId)`

#### Step 1: Create ToolCall Record (for tracking)
```javascript
const toolCall = await prisma.toolCall.create({
  data: {
    messageId,
    toolId: tool.id,
    functionName: tool.name,
    parameters: parameters || {},
    status: 'PENDING'
  }
});
```

#### Step 2: Get Body Format Configuration
```javascript
const bodyFormat = tool.config?.bodyFormat || 'json';
const contentType = tool.config?.contentType;
const rawBodyKey = tool.config?.rawBodyKey || 'data';
```

#### Step 3: Categorize Parameters
```javascript
// Based on x-parameter-location in schema
let bodyParams = {};
let queryParams = {};
let pathParams = {};
let headerParams = {};

parameters.forEach(([key, value]) => {
  const paramLocation = tool.schema?.properties?.[key]?.['x-parameter-location'] || 'auto';
  
  switch (paramLocation) {
    case 'query': queryParams[key] = value; break;
    case 'body': bodyParams[key] = value; break;
    case 'path': pathParams[key] = value; break;
    case 'header': headerParams[key] = value; break;
    case 'auto':
      // Auto: POST/PUT/PATCH → body, GET/DELETE → query
      if (['POST', 'PUT', 'PATCH'].includes(method)) {
        bodyParams[key] = value;
      } else {
        queryParams[key] = value;
      }
  }
});
```

**Example:**
```javascript
// Input: { city: "London", apiKey: "123" }
// Schema: {
//   city: { x-parameter-location: "body" },
//   apiKey: { x-parameter-location: "header" }
// }
// Result:
// bodyParams = { city: "London" }
// headerParams = { apiKey: "123" }
```

#### Step 4: Build URL
```javascript
// Replace path parameters
requestUrl = tool.endpoint.replace(/{city}/g, "London");

// Add query parameters
requestUrl = "https://api.weather.com/v1/weather?units=metric";
```

#### Step 5: Serialize Body (Based on Format)
```javascript
if (bodyParams.length > 0 && ['POST', 'PUT', 'PATCH'].includes(method)) {
  const { body, headers: bodyHeaders } = this.serializeBody(
    bodyParams,
    bodyFormat,    // "json", "form", "multipart", "raw", "xml"
    contentType,
    rawBodyKey
  );
  
  requestConfig.body = body;
  requestConfig.headers = { ...requestConfig.headers, ...bodyHeaders };
}
```

**Serialization Examples:**

**JSON Format:**
```javascript
bodyParams = { city: "London" }
→ body: '{"city":"London"}'
→ Content-Type: application/json
```

**Form Format:**
```javascript
bodyParams = { city: "London", units: "metric" }
→ body: 'city=London&units=metric'
→ Content-Type: application/x-www-form-urlencoded
```

**Multipart Format:**
```javascript
bodyParams = { city: "London", file: Buffer(...) }
→ body: FormData with boundary
→ Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...
```

#### Step 6: Make HTTP Request
```javascript
const response = await fetch(requestUrl, {
  method: tool.method || 'POST',
  headers: {
    ...tool.headers,        // Tool's default headers
    ...headerParams,        // Parameters in headers
    ...bodyHeaders          // Content-Type from serialization
  },
  body: requestConfig.body,
  signal: controller.signal  // For timeout
});
```

#### Step 7: Parse Response
```javascript
const responseContentType = response.headers.get('content-type');

if (responseContentType.includes('application/json')) {
  result = await response.json();
} else if (responseContentType.includes('application/xml')) {
  result = { xml: await response.text() };
} else if (responseContentType.includes('multipart/')) {
  result = { multipart: await response.formData() };
} else if (responseContentType.includes('text/')) {
  result = { text: await response.text() };
} else {
  result = { buffer: Buffer.from(await response.arrayBuffer()) };
}
```

#### Step 8: Update ToolCall Record
```javascript
await prisma.toolCall.update({
  where: { id: toolCall.id },
  data: {
    result: result,
    status: success ? 'SUCCESS' : 'FAILED',
    duration: Date.now() - startTime,
    error: success ? null : `HTTP ${response.status}: ${response.statusText}`
  }
});
```

#### Step 9: Update Tool Usage Statistics
```javascript
await prisma.tool.update({
  where: { id: tool.id },
  data: {
    usageCount: { increment: 1 },
    lastUsedAt: new Date()
  }
});
```

#### Step 10: Return Result
```javascript
return {
  success: response.ok,
  result: result,           // Parsed response
  status: response.status,
  statusText: response.statusText,
  duration: Date.now() - startTime,
  toolCallId: toolCall?.id
};
```

### 5.3 Format Result for LangChain
**File:** `src/services/langchainToolAdapter.js` (Line 109-125)

```javascript
if (result.success) {
  // Format result for LLM
  let formattedResult;
  if (typeof result.result === 'string') {
    formattedResult = result.result;
  } else if (typeof result.result === 'object') {
    formattedResult = JSON.stringify(result.result);
  } else {
    formattedResult = `Tool executed successfully: ${JSON.stringify(result.result)}`;
  }
  
  return formattedResult;  // Return to LangChain agent
} else {
  throw new Error(`Tool "${toolData.displayName}" failed: ${result.error}`);
}
```

**Example Result:**
```javascript
// API Response: { temperature: 15, condition: "sunny" }
// Formatted: '{"temperature":15,"condition":"sunny"}'
// Returned to LLM
```

---

## Phase 6: LLM Generates Final Response

### 6.1 LLM Receives Tool Result
After tool execution, LangChain agent receives:
- Tool result: `'{"temperature":15,"condition":"sunny"}'`
- Original user message: "What's the weather in London?"
- Conversation history

### 6.2 LLM Generates Response
LLM uses:
- Tool result data
- RAG context (if available)
- System prompt
- Conversation history

**LLM Output:**
```
"The weather in London is currently 15°C and sunny. It's a pleasant day!"
```

### 6.3 Extract Final Message
**Code Location:** Line 385-394 in `chatService.js`

```javascript
const result = await agentExecutor.invoke({ messages });

// Extract the final message content
const finalMessage = result.messages[result.messages.length - 1];
const output = finalMessage?.content || '';

return output.trim();  // "The weather in London is currently 15°C and sunny..."
```

### 6.4 Save Response
```javascript
// Save AI response to database
await prisma.message.create({
  data: {
    conversationId,
    sender: 'BOT',
    content: output,  // Final response
    metadata: {
      toolCalls: [...],  // Which tools were called
      tokens: 150,
      processingTime: 2000
    }
  }
});
```

---

## Complete Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. TOOL SETUP (Pre-Chat)                                        │
├─────────────────────────────────────────────────────────────────┤
│ User creates tool → Tool record in DB                            │
│ User attaches tool to chatbot → ChatbotTool record              │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 2. USER SENDS MESSAGE                                            │
├─────────────────────────────────────────────────────────────────┤
│ POST /api/v1/chat/message                                        │
│ { conversationId, message: "What's the weather in London?" }    │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 3. CHAT SERVICE PROCESSES                                        │
├─────────────────────────────────────────────────────────────────┤
│ chatService.processMessage()                                     │
│   → Validates conversation                                       │
│   → Saves user message                                           │
│   → Gets chat chain                                              │
│   → Calls generateResponse()                                     │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 4. GET CHATBOT TOOLS                                             │
├─────────────────────────────────────────────────────────────────┤
│ chatService.getChatbotTools(chatbotId)                           │
│   → Query ChatbotTool table                                      │
│   → Filter: isEnabled=true, tool.isActive=true                  │
│   → Order by: priority DESC, createdAt ASC                       │
│   → Returns: [{tool: {...}, priority: 8, ...}]                  │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 5. CONVERT TO LANGCHAIN FORMAT                                   │
├─────────────────────────────────────────────────────────────────┤
│ LangChainToolAdapter.createLangChainTools(chatbotTools)          │
│   → For each tool:                                               │
│     • Convert JSON Schema → Zod Schema                          │
│     • Create LangChain tool() with:                             │
│       - name: "get_weather"                                     │
│       - description: "Fetches weather..."                        │
│       - schema: Zod schema                                      │
│       - func: async (input) => {                                │
│           return await externalToolExecutor.execute(...)         │
│         }                                                        │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 6. CREATE LANGCHAIN AGENT                                        │
├─────────────────────────────────────────────────────────────────┤
│ createReactAgent({                                               │
│   llm: ChatOpenAI (with function calling),                      │
│   tools: [langchainTool1, langchainTool2, ...],                 │
│   stateModifier: systemPrompt + RAG context                     │
│ })                                                               │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 7. LLM DECIDES TO CALL TOOL                                      │
├─────────────────────────────────────────────────────────────────┤
│ LLM receives:                                                     │
│   • User message: "What's the weather in London?"               │
│   • Available tools: [{name: "get_weather", ...}]               │
│                                                                  │
│ LLM analyzes:                                                    │
│   • User wants weather info                                      │
│   • Has "get_weather" tool                                       │
│   • Should call it with {city: "London"}                        │
│                                                                  │
│ LLM calls: tool.func({city: "London"})                          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 8. TOOL EXECUTION                                                │
├─────────────────────────────────────────────────────────────────┤
│ externalToolExecutor.executeExternalTool(tool, parameters)      │
│                                                                  │
│ Step 1: Create ToolCall record (status: PENDING)                 │
│ Step 2: Get bodyFormat from config (default: "json")            │
│ Step 3: Categorize parameters:                                  │
│   • bodyParams = {city: "London"}                               │
│   • queryParams = {}                                            │
│   • pathParams = {}                                             │
│   • headerParams = {}                                           │
│ Step 4: Build URL (replace path params, add query params)       │
│ Step 5: Serialize body based on format:                         │
│   • JSON: JSON.stringify(bodyParams)                            │
│   • Form: URLSearchParams(bodyParams)                           │
│   • Multipart: FormData(bodyParams)                             │
│   • Raw: String(bodyParams[rawBodyKey])                          │
│   • XML: objectToXml(bodyParams)                                │
│ Step 6: Make HTTP request:                                       │
│   fetch(endpoint, {method, headers, body})                     │
│ Step 7: Parse response (JSON/XML/text/multipart/binary)         │
│ Step 8: Update ToolCall record (status: SUCCESS/FAILED)         │
│ Step 9: Update tool usage statistics                            │
│ Step 10: Return result                                          │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 9. FORMAT RESULT FOR LLM                                         │
├─────────────────────────────────────────────────────────────────┤
│ langchainToolAdapter formats result:                             │
│   • If string → return as-is                                    │
│   • If object → JSON.stringify()                                │
│   • Return to LangChain agent                                   │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 10. LLM GENERATES FINAL RESPONSE                                 │
├─────────────────────────────────────────────────────────────────┤
│ LLM receives:                                                     │
│   • Tool result: '{"temperature":15,"condition":"sunny"}'       │
│   • User message: "What's the weather in London?"               │
│   • RAG context (if available)                                   │
│                                                                  │
│ LLM generates:                                                   │
│   "The weather in London is currently 15°C and sunny..."        │
└─────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────┐
│ 11. SAVE & RETURN RESPONSE                                       │
├─────────────────────────────────────────────────────────────────┤
│ chatService saves:                                               │
│   • AI response to Message table                                 │
│   • ToolCall records linked to message                           │
│                                                                  │
│ Returns to user:                                                 │
│   {                                                              │
│     messageId: "msg_123",                                        │
│     response: "The weather in London is...",                     │
│     conversationId: "conv_123"                                   │
│   }                                                              │
└─────────────────────────────────────────────────────────────────┘
```

---

## Key Components Breakdown

### 1. Parameter Categorization

**How parameters are routed based on `x-parameter-location`:**

```javascript
// Tool Schema:
{
  properties: {
    city: { 
      type: "string",
      x-parameter-location: "body"  // Goes to request body
    },
    apiKey: {
      type: "string",
      x-parameter-location: "header"  // Goes to headers
    },
    units: {
      type: "string",
      x-parameter-location: "query"  // Goes to query string
    },
    userId: {
      type: "string",
      x-parameter-location: "path"  // Replaces {userId} in URL
    }
  }
}

// Input: { city: "London", apiKey: "123", units: "metric", userId: "456" }
// Result:
//   bodyParams = { city: "London" }
//   headerParams = { apiKey: "123" }
//   queryParams = { units: "metric" }
//   pathParams = { userId: "456" }
//   URL: /api/users/456/weather?units=metric
//   Body: {"city":"London"}
//   Headers: { "X-API-Key": "123" }
```

### 2. Body Serialization Flow

```javascript
// Input bodyParams: { city: "London", units: "metric" }

// JSON Format (default):
serializeJsonBody()
  → JSON.stringify({city: "London", units: "metric"})
  → '{"city":"London","units":"metric"}'
  → Content-Type: application/json

// Form Format:
serializeFormBody()
  → URLSearchParams.append("city", "London")
  → URLSearchParams.append("units", "metric")
  → 'city=London&units=metric'
  → Content-Type: application/x-www-form-urlencoded

// Multipart Format:
serializeMultipartBody()
  → FormData.append("city", "London")
  → FormData.append("units", "metric")
  → FormData with boundary
  → Content-Type: multipart/form-data; boundary=----WebKitFormBoundary...

// Raw Format:
serializeRawBody()
  → bodyParams[rawBodyKey] or bodyParams (if single key)
  → "London" (if rawBodyKey="city")
  → Content-Type: text/plain

// XML Format:
serializeXmlBody()
  → objectToXml({city: "London", units: "metric"})
  → '<?xml version="1.0"?><root><city>London</city><units>metric</units></root>'
  → Content-Type: application/xml
```

### 3. Response Parsing Flow

```javascript
// HTTP Response received

// Check Content-Type:
if (contentType.includes('application/json')) {
  → await response.json()
  → { temperature: 15, condition: "sunny" }

} else if (contentType.includes('application/xml')) {
  → await response.text()
  → { xml: "<response>...</response>", text: "..." }

} else if (contentType.includes('multipart/')) {
  → await response.formData()
  → { multipart: { field1: "value1", field2: "value2" } }

} else if (contentType.includes('text/')) {
  → await response.text()
  → { text: "Response text", statusText: "OK" }

} else {
  → await response.arrayBuffer()
  → { buffer: Buffer(...), contentType: "..." }
}
```

### 4. Error Handling

**Tool Execution Errors:**
- **Timeout:** AbortController aborts after timeout → status: TIMEOUT
- **Network Error:** Fetch fails → status: FAILED, error: error.message
- **HTTP Error:** Response not ok → status: FAILED, error: HTTP status
- **Validation Error:** Parameters don't match schema → validation errors returned

**All errors are:**
- Logged with details
- Saved to ToolCall record
- Returned to LangChain (throws error)
- LLM handles error and can retry or inform user

---

## Database Records Created

### During Tool Execution:

1. **ToolCall Record:**
   ```javascript
   {
     id: "toolcall_123",
     messageId: "msg_456",
     toolId: "tool_789",
     functionName: "get_weather",
     parameters: { city: "London" },
     result: { temperature: 15, condition: "sunny" },
     status: "SUCCESS",
     duration: 1234,  // ms
     error: null
   }
   ```

2. **Tool Usage Updated:**
   ```javascript
   {
     usageCount: 42,  // Incremented
     lastUsedAt: "2025-12-29T15:00:00Z"
   }
   ```

---

## Example: Complete Execution

### Scenario: User asks "What's the weather in London?"

**Step-by-Step:**

1. **User Message Received:**
   ```json
   {
     "conversationId": "conv_123",
     "message": "What's the weather in London?"
   }
   ```

2. **Chatbot Tools Retrieved:**
   ```javascript
   [
     {
       tool: {
         name: "get_weather",
         endpoint: "https://api.weather.com/v1/weather",
         method: "POST",
         schema: {
           properties: {
             city: { type: "string", x-parameter-location: "body" }
           }
         },
         config: { bodyFormat: "json" }
       }
     }
   ]
   ```

3. **Tools Converted to LangChain:**
   ```javascript
   [
     {
       name: "get_weather",
       description: "Fetches current weather...",
       schema: z.object({ city: z.string() }),
       func: async (input) => { ... }
     }
   ]
   ```

4. **LLM Decides:**
   - Calls `get_weather` with `{city: "London"}`

5. **Tool Executed:**
   ```javascript
   // Request:
   POST https://api.weather.com/v1/weather
   Content-Type: application/json
   Body: {"city":"London"}
   
   // Response:
   {
     "temperature": 15,
     "condition": "sunny",
     "humidity": 65
   }
   ```

6. **Result Formatted:**
   ```javascript
   '{"temperature":15,"condition":"sunny","humidity":65}'
   ```

7. **LLM Generates Response:**
   ```
   "The weather in London is currently 15°C and sunny with 65% humidity. 
   It's a pleasant day!"
   ```

8. **Response Saved & Returned:**
   ```json
   {
     "messageId": "msg_789",
     "response": "The weather in London is currently 15°C and sunny...",
     "conversationId": "conv_123"
   }
   ```

---

## Summary

### Complete Flow:
1. **Setup:** Tool created → Attached to chatbot
2. **Message:** User sends message → Chat service processes
3. **Retrieval:** Get chatbot's enabled tools
4. **Conversion:** Convert tools to LangChain format
5. **Decision:** LLM decides which tool to call
6. **Execution:** Tool executed via HTTP request
7. **Serialization:** Body serialized based on format (JSON/form/multipart/raw/XML)
8. **Response:** Response parsed based on content-type
9. **Formatting:** Result formatted for LLM
10. **Generation:** LLM generates final response using tool result
11. **Storage:** Response and tool calls saved to database

### Key Features:
- ✅ Automatic tool selection by LLM
- ✅ Multiple body formats (JSON, form, multipart, raw, XML)
- ✅ Parameter routing (query, body, path, header)
- ✅ Response parsing for multiple content types
- ✅ Full execution tracking (ToolCall records)
- ✅ Error handling and retry logic
- ✅ Usage statistics tracking

The system seamlessly integrates external APIs into chatbot conversations, allowing the LLM to dynamically call tools based on user queries and incorporate real-time data into responses.

