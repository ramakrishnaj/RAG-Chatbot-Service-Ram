# Tools Module - Complete Analysis

## 📋 Overview

The Tools module enables chatbots to execute external API calls (HTTP requests) during conversations. Tools are defined once, can be shared publicly, and attached to multiple chatbots. The LLM decides when to call tools based on user queries.

---

## 🏗️ Architecture

### Module Structure
```
src/modules/tools/
├── routes/
│   ├── toolRoutes.js              # Tool CRUD endpoints
│   └── chatbotToolRoutes.js       # Chatbot-tool linking endpoints
└── controllers/
    └── toolController.js          # HTTP request handlers

src/services/
├── toolService.js                 # Core tool business logic
├── externalToolExecutor.js        # HTTP request execution
└── langchainToolAdapter.js        # Converts tools to LangChain format
```

---

## 📊 Database Schema

### Tool Model
```prisma
model Tool {
  id          String   @id @default(cuid())
  userId      String   @map("user_id")
  name        String   @db.VarChar(100)        // Unique per user
  displayName String   @map("display_name")
  description String   @db.Text
  category    ToolCategory                      // EXTERNAL or CUSTOM
  schema      Json                              // JSON Schema for parameters
  config      Json                              // Tool configuration
  endpoint    String?  @db.Text                 // API endpoint URL
  headers     Json                              // HTTP headers
  method      String?  @default("POST")        // HTTP method
  timeout     Int      @default(30)             // Timeout in seconds (1-300)
  isActive    Boolean  @default(true)
  isPublic    Boolean  @default(false)          // Can other users use this?
  usageCount  Int      @default(0)
  lastUsedAt  DateTime?
  
  chatbotTools ChatbotTool[]
  toolCalls    ToolCall[]
}
```

### ChatbotTool Model (Many-to-Many)
```prisma
model ChatbotTool {
  id        String   @id @default(cuid())
  chatbotId String   @map("chatbot_id")
  toolId    String   @map("tool_id")
  isEnabled Boolean  @default(true)
  priority  Int      @default(5)                 // 1-10, higher = more likely to be called
  config    Json     @default("{}")              // Chatbot-specific tool config
  
  chatbot   Chatbot  @relation(...)
  tool      Tool     @relation(...)
  
  @@unique([chatbotId, toolId])
}
```

### ToolCall Model (Execution Tracking)
```prisma
model ToolCall {
  id          String   @id @default(cuid())
  messageId   String   @map("message_id")
  toolId      String   @map("tool_id")
  functionName String  @map("function_name")
  parameters   Json    @default("{}")
  result       Json    @default("{}")
  status       ToolCallStatus  @default(PENDING)
  duration     Int?            // Execution time in ms
  error        String?          @db.Text
  
  message   Message @relation(...)
  tool      Tool    @relation(...)
}
```

---

## 🔌 API Endpoints

### Tool Management (`/api/v1/tools`)

#### `POST /api/v1/tools` - Create Tool
**What it does**: Creates a new external tool definition

**Request Body**:
```json
{
  "name": "checkAppointmentAvailability",
  "displayName": "Check Appointment Availability",
  "description": "Fetches Appointment Availability",
  "category": "EXTERNAL",
  "schema": {
    "type": "object",
    "required": ["date", "service_check"],
    "properties": {
      "date": {
        "type": "string",
        "description": "Given Date You Want To Check Availability For",
        "x-parameter-location": "body"
      },
      "service_check": {
        "type": "string",
        "description": "Service For Which You Want To Book An Appointment",
        "x-parameter-location": "body"
      }
    }
  },
  "config": {
    "bodyFormat": "multipart",
    "contentType": "multipart/form-data"
  },
  "endpoint": "https://api.example.com/appointments",
  "method": "POST",
  "headers": {},
  "timeout": 30,
  "isPublic": false
}
```

**Flow**:
1. **Controller** → Validates request
2. **Service** (`toolService.createTool`):
   - Validates tool name uniqueness (per user)
   - Validates schema format (must be JSON Schema object)
   - Creates `Tool` record in database
3. **Database** → Creates tool with default stats

**Key Features**:
- Tool name must be unique per user
- Schema defines parameters with `x-parameter-location` (query, path, header, body)
- Supports multiple body formats: `json`, `form`, `multipart`, `raw`, `xml`
- Configurable timeout (1-300 seconds)

---

#### `GET /api/v1/tools` - List Tools
**What it does**: Gets user's tools (with optional public tools)

**Query Parameters**:
- `page` (default: 1)
- `limit` (default: 20, max: 100)
- `category` (EXTERNAL)
- `search` (searches displayName, description)
- `includePublic` (default: true) - Include public tools from other users

**Flow**:
1. **Service** (`toolService.getUserTools`):
   - Builds WHERE clause:
     - User's own tools
     - OR public tools (if `includePublic=true`)
   - Filters by category, search
   - Includes usage counts (`_count`)

**Response**: Paginated list with usage statistics

---

#### `GET /api/v1/tools/:toolId` - Get Tool
**What it does**: Gets single tool details

**Flow**:
1. Validates user has access (owns tool OR tool is public)
2. Returns complete tool object with usage stats

---

#### `PUT /api/v1/tools/:toolId` - Update Tool
**What it does**: Updates tool definition

**Flow**:
1. Validates ownership
2. Validates schema if provided
3. Updates all provided fields
4. Returns updated tool

---

#### `DELETE /api/v1/tools/:toolId` - Delete Tool
**What it does**: Deletes tool

**Flow**:
1. Validates ownership
2. **Checks if tool is attached to chatbots** (prevents deletion if attached)
3. Deletes related `ToolCall` records
4. Deletes tool

**Error**: Returns error if tool is attached to chatbots

---

#### `POST /api/v1/tools/:toolId/test` - Test Tool
**What it does**: Tests tool execution without chatbot context

**Request Body**:
```json
{
  "date": "2026-01-20",
  "service_check": "Oil change"
}
```

**Flow**:
1. Gets tool definition
2. Validates parameters against schema
3. **Executes tool** using `externalToolExecutor.testExternalTool()`
4. Returns execution result, duration, success/error

**Response**:
```json
{
  "success": true,
  "message": "Tool executed successfully",
  "tool": "checkAppointmentAvailability",
  "parameters": {...},
  "result": {...},
  "duration": 234,
  "executedAt": "2026-01-06T12:00:00.000Z"
}
```

---

### Chatbot-Tool Integration (`/api/v1/chatbots/:chatbotId/tools`)

#### `POST /api/v1/chatbots/:chatbotId/tools/attach` - Attach Tool
**What it does**: Attaches tool to chatbot

**Request Body**:
```json
{
  "toolId": "tool_123",
  "config": {
    "customSetting": "value"
  }
}
```

**Flow**:
1. **Service** (`toolService.attachToolToChatbot`):
   - Validates chatbot belongs to user
   - Validates tool exists and is accessible
   - Checks if already attached (unique constraint)
   - Creates `ChatbotTool` record with:
     - Priority (default: 5, range: 1-10)
     - isEnabled (default: true)
     - Config (chatbot-specific settings)

**Key Features**:
- Each chatbot can have multiple tools
- Priority determines execution order (higher = more likely to be called)
- Can disable tools per chatbot
- Chatbot-specific config allows customization

---

#### `GET /api/v1/chatbots/:chatbotId/tools` - Get Chatbot Tools
**What it does**: Gets all tools attached to chatbot

**Flow**:
1. Validates chatbot ownership
2. Gets `ChatbotTool` records (filtered by `isEnabled=true`)
3. Includes tool details
4. Orders by priority (desc) then createdAt (asc)

**Response**: Array of attached tools with configuration

---

#### `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId` - Detach Tool
**What it does**: Removes tool from chatbot

**Flow**:
1. Validates chatbot ownership
2. Deletes `ChatbotTool` link record
3. Tool remains in system (can be attached to other chatbots)

---

## ⚙️ Tool Execution Flow

### During Chat Conversation

**Endpoint**: `POST /api/v1/chat/message`

**Complete Flow**:

1. **User sends message** → `chatController.sendMessage()`

2. **Chat Service** (`chatService.processMessage`):
   - Saves user message to database
   - Gets chatbot's attached tools: `getChatbotTools(chatbotId)`
   - Gets chat chain (with tools if available)

3. **Generate Response** (`chatService.generateResponse`):
   - If chatbot has tools → `generateResponseWithLangChainTools()`
   - If no tools → Regular chat chain

4. **LangChain Integration** (`generateResponseWithLangChainTools`):
   - **Converts tools to LangChain format**:
     - `LangChainToolAdapter.createLangChainTools()`:
       - Converts JSON Schema to Zod schema
       - Creates LangChain `tool()` functions
       - Each tool wraps `externalToolExecutor.executeExternalTool()`
   
   - **Creates React Agent**:
     - Uses `createReactAgent()` from LangGraph
     - Provides tools to LLM
     - LLM decides which tools to call (if any)
   
   - **Agent Execution**:
     - LLM processes user message
     - LLM may decide to call one or more tools
     - For each tool call:
       - LangChain calls the tool function
       - Tool function calls `externalToolExecutor.executeExternalTool()`

5. **Tool Execution** (`externalToolExecutor.executeExternalTool`):
   - **Creates ToolCall record** (status: PENDING)
   - **Categorizes parameters**:
     - `x-parameter-location: query` → Query parameters
     - `x-parameter-location: path` → URL path parameters
     - `x-parameter-location: header` → HTTP headers
     - `x-parameter-location: body` → Request body
     - `auto` → Determines based on HTTP method
   
   - **Builds URL**:
     - Substitutes path parameters: `{id}` or `:id` patterns
     - Adds query parameters
   
   - **Serializes body** (based on `bodyFormat`):
     - `json`: JSON.stringify()
     - `form`: URLSearchParams (application/x-www-form-urlencoded)
     - `multipart`: FormData (multipart/form-data)
     - `raw`: Plain text (uses `rawBodyKey` or first param)
     - `xml`: XML string
   
   - **Makes HTTP request**:
     - Uses native `fetch()` (Node.js 18+)
     - Applies timeout (AbortController)
     - Includes headers (tool headers + parameter headers + body headers)
   
   - **Parses response**:
     - JSON → `response.json()`
     - XML → Text with XML structure
     - Multipart → FormData parsing
     - Text → Plain text
     - Binary → Buffer
   
   - **Updates ToolCall record**:
     - Status: SUCCESS, FAILED, or TIMEOUT
     - Result, duration, error message
   
   - **Updates tool statistics**:
     - Increments `usageCount`
     - Updates `lastUsedAt`

6. **LLM generates final response** using tool results

7. **Response saved** with tool call references

---

## 🔧 Tool Schema Format

### JSON Schema with Parameter Locations

```json
{
  "type": "object",
  "required": ["date", "service_check"],
  "properties": {
    "date": {
      "type": "string",
      "description": "Date to check",
      "x-parameter-location": "body"  // query, path, header, body, or auto
    },
    "service_check": {
      "type": "string",
      "description": "Service type",
      "x-parameter-location": "body"
    },
    "api_key": {
      "type": "string",
      "description": "API key",
      "x-parameter-location": "header"
    },
    "id": {
      "type": "string",
      "description": "Resource ID",
      "x-parameter-location": "path"
    },
    "limit": {
      "type": "number",
      "description": "Result limit",
      "x-parameter-location": "query"
    }
  }
}
```

### Parameter Location Types

- **`query`**: Added as URL query parameters (`?key=value`)
- **`path`**: Substituted in URL path (`/api/{id}` → `/api/123`)
- **`header`**: Added as HTTP headers
- **`body`**: Included in request body (serialized based on `bodyFormat`)
- **`auto`**: Determined by HTTP method:
  - POST/PUT/PATCH → body
  - GET/DELETE → query

---

## 📦 Body Format Support

### 1. JSON (`bodyFormat: "json"`)
**Content-Type**: `application/json`

**Serialization**:
```javascript
JSON.stringify(bodyParams)
```

**Example**:
```json
{
  "date": "2026-01-20",
  "service_check": "Oil change"
}
```

---

### 2. Form Data (`bodyFormat: "form"`)
**Content-Type**: `application/x-www-form-urlencoded`

**Serialization**:
```javascript
URLSearchParams (flattened object)
```

**Example**:
```
date=2026-01-20&service_check=Oil+change
```

**Supports**:
- Nested objects: `user[name]=John`
- Arrays: `tags[]=tag1&tags[]=tag2`

---

### 3. Multipart Form Data (`bodyFormat: "multipart"`)
**Content-Type**: `multipart/form-data` (with boundary)

**Serialization**:
```javascript
FormData (native Node.js 18+ or form-data package)
```

**Example**:
```
------WebKitFormBoundary...
Content-Disposition: form-data; name="date"

2026-01-20
------WebKitFormBoundary...
Content-Disposition: form-data; name="service_check"

Oil change
------WebKitFormBoundary...
```

**Key Features**:
- Uses native `FormData` (Node.js 18+) for better `fetch` compatibility
- Automatically sets `Content-Type` with boundary
- Supports file uploads (Buffer/Stream)

---

### 4. Raw Text (`bodyFormat: "raw"`)
**Content-Type**: `text/plain` (or custom)

**Serialization**:
```javascript
// Uses rawBodyKey or first parameter value
bodyParams[rawBodyKey] || Object.values(bodyParams)[0]
```

**Example**:
```
This is raw text content
```

**Configuration**:
- `rawBodyKey`: Key to use for raw content (default: "data")

---

### 5. XML (`bodyFormat: "xml"`)
**Content-Type**: `application/xml`

**Serialization**:
```javascript
// Converts object to XML string
objectToXml(bodyParams)
```

**Example**:
```xml
<?xml version="1.0" encoding="UTF-8"?>
<root>
  <date>2026-01-20</date>
  <service_check>Oil change</service_check>
</root>
```

---

## 🎯 Tool Execution Details

### URL Template Substitution

**Path Parameters**:
- Pattern: `{paramName}` or `:paramName`
- Example: `https://api.example.com/users/{id}/posts`
- With `id: "123"` → `https://api.example.com/users/123/posts`

**Query Parameters**:
- Added to URL: `?key1=value1&key2=value2`
- URL-encoded automatically

**Header Parameters**:
- Added to HTTP headers
- Merged with tool's default headers

---

### Timeout Management

- **Configurable**: 1-300 seconds (default: 30)
- **Implementation**: Uses `AbortController` with `setTimeout`
- **Status**: Sets `TIMEOUT` status if exceeded

---

### Error Handling

**Error Types**:
- **HTTP Errors**: Non-2xx status codes
- **Timeout**: Request exceeds timeout
- **Network Errors**: Connection failures
- **Parse Errors**: Invalid response format

**Error Tracking**:
- Creates/updates `ToolCall` record with error details
- Logs full error information
- Returns error message to LLM

---

## 🔄 LangChain Integration

### Tool Conversion Process

1. **Get Chatbot Tools**:
   ```javascript
   chatbotTools = await getChatbotTools(chatbotId)
   // Returns: [{ tool: {...}, priority, isEnabled, config }, ...]
   ```

2. **Convert to LangChain Tools**:
   ```javascript
   langchainTools = LangChainToolAdapter.createLangChainTools(chatbotTools, messageId)
   ```

3. **Schema Conversion**:
   - **JSON Schema** → **Zod Schema**
   - Maps types: `string`, `number`, `boolean`
   - Handles required/optional fields
   - Preserves descriptions

4. **Create LangChain Tool**:
   ```javascript
   tool(async (input) => {
     // Execute external tool
     const result = await externalToolExecutor.executeExternalTool(
       toolData,
       input,  // Parameters from LLM
       messageId
     );
     return formattedResult;
   }, {
     name: toolData.name,
     description: toolData.description,
     schema: zodSchema
   })
   ```

5. **Agent Integration**:
   ```javascript
   const agentExecutor = createReactAgent({
     llm: model,
     tools: langchainTools,
     stateModifier: systemPrompt
   });
   ```

---

## 📊 Tool Call Tracking

### ToolCall Record Lifecycle

1. **Creation** (PENDING):
   ```javascript
   {
     messageId: "...",
     toolId: "...",
     functionName: "checkAppointmentAvailability",
     parameters: { date: "2026-01-20", ... },
     status: "PENDING"
   }
   ```

2. **Execution**:
   - Makes HTTP request
   - Tracks duration

3. **Update** (SUCCESS/FAILED/TIMEOUT):
   ```javascript
   {
     result: {...},
     status: "SUCCESS",
     duration: 234,
     error: null
   }
   ```

### Usage Statistics

**Tool Model**:
- `usageCount`: Incremented on each execution
- `lastUsedAt`: Updated with timestamp

**Query Examples**:
```sql
-- Get most used tools
SELECT * FROM tools ORDER BY usage_count DESC;

-- Get recently used tools
SELECT * FROM tools ORDER BY last_used_at DESC;
```

---

## 🔍 Tool Retrieval During Chat

### `getChatbotTools(chatbotId)`

**Flow**:
1. Queries `ChatbotTool` records:
   - `chatbotId` matches
   - `isEnabled = true`
2. Includes `tool` relation
3. Filters:
   - `tool.isActive = true`
   - `tool.category = 'EXTERNAL'`
4. Orders by:
   - `priority DESC` (higher priority first)
   - `createdAt ASC` (tie-breaker)

**Returns**: Array of `ChatbotTool` objects with `tool` relation

---

## 🎨 Priority System

### How Priority Works

- **Range**: 1-10 (default: 5)
- **Higher priority** = More likely to be called by LLM
- **Ordering**: Tools sorted by priority (desc) when provided to LLM
- **Use Cases**:
  - Priority 10: Critical tools (always available)
  - Priority 5: Standard tools (default)
  - Priority 1: Rarely used tools

---

## 🔐 Access Control

### Tool Visibility

1. **User's Own Tools**:
   - Always visible to owner
   - Can be public or private

2. **Public Tools**:
   - `isPublic = true` AND `isActive = true`
   - Visible to all users (if `includePublic=true`)
   - Can be attached to any chatbot

3. **Private Tools**:
   - `isPublic = false`
   - Only visible to owner
   - Can only be attached to owner's chatbots

---

## 🧪 Testing Tools

### Test Endpoint Flow

1. **Validates parameters** against schema
2. **Executes tool** (without creating ToolCall record)
3. **Returns result**:
   - Success: Result data, duration
   - Failure: Error message, validation errors

**Use Case**: Test tool before attaching to chatbot

---

## 📝 Example: Complete Tool Creation & Usage

### Step 1: Create Tool
```bash
POST /api/v1/tools
{
  "name": "getWeather",
  "displayName": "Get Weather",
  "description": "Gets current weather for a location",
  "category": "EXTERNAL",
  "schema": {
    "type": "object",
    "required": ["location"],
    "properties": {
      "location": {
        "type": "string",
        "description": "City name",
        "x-parameter-location": "query"
      },
      "api_key": {
        "type": "string",
        "description": "API key",
        "x-parameter-location": "header"
      }
    }
  },
  "config": {
    "bodyFormat": "json"
  },
  "endpoint": "https://api.weather.com/current",
  "method": "GET",
  "headers": {},
  "timeout": 10
}
```

### Step 2: Attach to Chatbot
```bash
POST /api/v1/chatbots/{chatbotId}/tools/attach
{
  "toolId": "tool_123",
  "config": {},
  "priority": 8
}
```

### Step 3: Use in Chat
```bash
POST /api/v1/chat/message
{
  "conversationId": "conv_123",
  "message": "What's the weather in New York?"
}
```

**LLM Flow**:
1. LLM recognizes need for weather data
2. Calls `getWeather` tool with `location: "New York"`
3. Tool executes: `GET https://api.weather.com/current?location=New%20York`
4. Tool returns weather data
5. LLM generates response: "The weather in New York is..."

---

## 🔄 Tool Execution States

### ToolCall Status Enum

- **PENDING**: Created, execution started
- **SUCCESS**: Execution completed successfully
- **FAILED**: Execution failed (HTTP error, network error, etc.)
- **TIMEOUT**: Execution exceeded timeout

---

## 📈 Statistics & Analytics

### Tool Usage Tracking

**Per Tool**:
- `usageCount`: Total executions
- `lastUsedAt`: Last execution timestamp

**Per Tool Call**:
- `duration`: Execution time (ms)
- `status`: Success/failure rate
- `parameters`: What was called
- `result`: What was returned

**Query Examples**:
```javascript
// Get tool usage stats
const tool = await prisma.tool.findUnique({
  where: { id: toolId },
  include: {
    _count: {
      select: {
        chatbotTools: true,
        toolCalls: true
      }
    }
  }
});

// Get tool call history
const toolCalls = await prisma.toolCall.findMany({
  where: { toolId },
  orderBy: { createdAt: 'desc' },
  take: 100
});
```

---

## 🎯 Key Features Summary

### ✅ What Works

1. **Multiple Body Formats**: JSON, form, multipart, raw, XML
2. **Parameter Mapping**: Query, path, header, body parameters
3. **URL Template Substitution**: Dynamic URL building
4. **Timeout Management**: Configurable timeouts with abort
5. **Error Handling**: Comprehensive error logging and tracking
6. **Execution Tracking**: All tool calls logged with ToolCall records
7. **Usage Statistics**: Track tool usage and performance
8. **Public Sharing**: Tools can be shared across users
9. **Priority System**: Control tool execution order
10. **LangChain Integration**: Seamless LLM function calling
11. **Test Endpoint**: Test tools before attaching to chatbots

### 🔧 Technical Details

- **HTTP Client**: Native `fetch()` (Node.js 18+)
- **FormData**: Native FormData (Node.js 18+) with fallback
- **Schema Validation**: JSON Schema → Zod conversion
- **Agent Framework**: LangGraph React Agent
- **Database**: Prisma ORM with PostgreSQL
- **Error Recovery**: Graceful fallback to regular chat

---

## 🚀 Performance Optimizations

1. **Tool Caching**: Chat chains cached per chatbot
2. **Parallel Execution**: Multiple tools can execute in parallel (if LLM calls them)
3. **Timeout Protection**: Prevents hanging requests
4. **Connection Pooling**: Prisma connection pooling
5. **Efficient Queries**: Includes only necessary relations

---

## 🔒 Security Considerations

1. **API Key Validation**: All endpoints require API key
2. **User Isolation**: Users can only access their own tools or public tools
3. **Chatbot Ownership**: Only chatbot owners can attach/detach tools
4. **Parameter Validation**: Schema validation before execution
5. **Timeout Limits**: Prevents resource exhaustion
6. **Error Sanitization**: Sensitive data not exposed in errors

---

## 📚 Related Modules

- **Chat Service**: Uses tools during conversation
- **LangChain Manager**: Provides LLM integration
- **Document Library**: Separate from tools (knowledge base)
- **Chatbot Service**: Manages chatbot-tool relationships

---

This completes the comprehensive analysis of the Tools module!

