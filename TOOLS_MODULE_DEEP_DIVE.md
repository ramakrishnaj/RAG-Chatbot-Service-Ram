# Tools Module & Tool Linking - Deep Dive

## Overview

The Tools Module enables chatbots to execute external API calls and integrate with third-party services. Tools are reusable, can be shared publicly, and are attached to chatbots to extend their capabilities beyond just conversation.

---

## Architecture

### 1. **Database Schema**

#### `Tool` Model
```prisma
model Tool {
  id          String   @id @default(cuid())
  userId      String   // Owner
  name        String   // Unique per user (e.g., "get_weather")
  displayName String   // Human-readable (e.g., "Get Weather Information")
  description String   // What the tool does
  category    ToolCategory // Currently only "EXTERNAL"
  
  // Tool Definition
  schema      Json     // JSON Schema for parameters (OpenAI function calling format)
  config      Json     // Tool-specific configuration
  
  // Implementation (for EXTERNAL tools)
  endpoint    String?  // API endpoint URL
  headers     Json     // HTTP headers (e.g., Authorization)
  method      String?  // HTTP method (GET, POST, PUT, PATCH, DELETE)
  timeout     Int      // Timeout in seconds (1-300)
  
  // Status & Sharing
  isActive    Boolean  @default(true)
  isPublic    Boolean  @default(false) // Can other users use this tool?
  
  // Usage Statistics
  usageCount  Int      @default(0)
  lastUsedAt  DateTime?
  
  // Relations
  chatbotTools ChatbotTool[] // Links to chatbots
  toolCalls    ToolCall[]    // Execution history
}
```

#### `ChatbotTool` Model (Linking Table)
```prisma
model ChatbotTool {
  id        String   @id @default(cuid())
  chatbotId String   // Which chatbot
  toolId    String   // Which tool
  
  // Configuration
  isEnabled Boolean  @default(true)  // Can be disabled without detaching
  priority  Int     @default(5)      // 1-10, higher = more likely to be called
  config    Json    @default("{}")  // Chatbot-specific tool config
  
  @@unique([chatbotId, toolId]) // One tool per chatbot (no duplicates)
}
```

#### `ToolCall` Model (Execution Tracking)
```prisma
model ToolCall {
  id          String   @id @default(cuid())
  messageId   String   // Which message triggered this
  toolId      String   // Which tool was called
  
  // Execution Details
  functionName String  // Tool name that was called
  parameters   Json    // Parameters passed
  result       Json    // Result returned
  status       ToolCallStatus // PENDING, SUCCESS, FAILED, TIMEOUT
  duration     Int?    // Execution time in ms
  error        String? // Error message if failed
}
```

---

## Module Structure

### 1. **Tool Management Module** (`/api/v1/tools`)

#### Routes (`src/modules/tools/routes/toolRoutes.js`)
- `POST /api/v1/tools` - Create new tool
- `GET /api/v1/tools` - List user's tools (with public tools)
- `GET /api/v1/tools/:toolId` - Get specific tool
- `PUT /api/v1/tools/:toolId` - Update tool
- `DELETE /api/v1/tools/:toolId` - Delete tool
- `POST /api/v1/tools/:toolId/test` - Test tool execution

#### Controller (`src/modules/tools/controllers/toolController.js`)
- Handles HTTP requests/responses
- Extracts `userId` from `req.user.id` (set by API key middleware)
- Delegates business logic to `toolService`
- Returns standardized API responses

#### Service (`src/services/toolService.js`)
**Key Methods:**

1. **`createTool(userId, toolData)`**
   - Validates tool name uniqueness per user
   - Validates JSON Schema format
   - Creates tool record in database
   - Returns created tool

2. **`getUserTools(userId, options)`**
   - Returns user's own tools + public tools from others (if `includePublic=true`)
   - Supports pagination, search, category filtering
   - Includes usage statistics (`_count`)

3. **`getToolById(toolId, userId)`**
   - Access control: Returns tool if:
     - User owns it, OR
     - Tool is public and active
   - Includes usage statistics

4. **`updateTool(toolId, userId, updateData)`**
   - Only owner can update
   - Validates schema if provided
   - Updates tool fields

5. **`deleteTool(toolId, userId)`**
   - Only owner can delete
   - Prevents deletion if tool is attached to chatbots
   - Deletes related `ToolCall` records (cascade)
   - Deletes tool record

6. **`testTool(toolId, userId, testParameters)`**
   - Validates parameters against schema
   - Executes tool via `externalToolExecutor`
   - Returns execution result (without creating `ToolCall` record)
   - Used for testing before attaching to chatbot

---

### 2. **Tool-Chatbot Linking Module** (`/api/v1/chatbots/:chatbotId/tools`)

#### Routes (`src/modules/tools/routes/chatbotToolRoutes.js`)
- `POST /api/v1/chatbots/:chatbotId/tools/attach` - Attach tool to chatbot
- `GET /api/v1/chatbots/:chatbotId/tools` - Get chatbot's attached tools
- `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId` - Detach tool from chatbot

#### Service Methods (`toolService.js`)

1. **`attachToolToChatbot(chatbotId, toolId, userId, config)`**
   - Verifies chatbot belongs to user
   - Verifies tool exists and user has access (own or public)
   - Checks if already attached (prevents duplicates)
   - Creates `ChatbotTool` record
   - Returns attachment with tool details

2. **`getChatbotTools(chatbotId, userId)`**
   - Verifies chatbot ownership (if userId provided)
   - Returns all enabled tools attached to chatbot
   - Ordered by priority (desc) then creation date
   - Includes full tool details

3. **`detachToolFromChatbot(chatbotId, toolId, userId)`**
   - Verifies chatbot ownership
   - Deletes `ChatbotTool` record
   - Returns success/failure

---

### 3. **Tool Execution Module**

#### External Tool Executor (`src/services/externalToolExecutor.js`)

**Purpose:** Executes HTTP requests to external API endpoints based on tool configuration.

**Key Methods:**

1. **`executeExternalTool(tool, parameters, messageId)`**
   - Creates `ToolCall` record (if `messageId` provided)
   - Categorizes parameters by location:
     - `query` - Query string parameters
     - `body` - Request body parameters
     - `path` - URL path parameters (e.g., `/users/{userId}`)
     - `header` - HTTP header parameters
     - `auto` - Auto-determines based on HTTP method
   - Handles URL template substitution (`{key}` or `:key`)
   - Makes HTTP request with timeout
   - Parses response (JSON or text)
   - Updates `ToolCall` record with result
   - Updates tool usage statistics
   - Returns execution result

2. **`testExternalTool(tool, parameters)`**
   - Same as `executeExternalTool` but without creating `ToolCall` record
   - Used for testing tools before attaching to chatbots

3. **`validateParameters(tool, parameters)`**
   - Validates against tool's JSON Schema
   - Checks required parameters
   - Validates types (string, number, boolean, array)
   - Validates enum values
   - Returns validation result with errors

4. **`formatToolResult(tool, result)`**
   - Formats tool execution result for display
   - Handles success/error cases
   - Extracts meaningful data from API responses

**Parameter Location Logic:**
- Parameters can be specified in tool schema with `x-parameter-location`:
  ```json
  {
    "properties": {
      "userId": {
        "type": "string",
        "x-parameter-location": "path"
      },
      "query": {
        "type": "string",
        "x-parameter-location": "query"
      },
      "body": {
        "type": "object",
        "x-parameter-location": "body"
      }
    }
  }
  ```
- If not specified, auto-determines:
  - POST/PUT/PATCH → body
  - GET/DELETE → query

---

### 4. **LangChain Integration Module**

#### LangChain Tool Adapter (`src/services/langchainToolAdapter.js`)

**Purpose:** Converts external tools into LangChain `DynamicTool` format for OpenAI function calling.

**Key Methods:**

1. **`createLangChainTools(chatbotTools, messageId)`**
   - Converts array of `ChatbotTool` objects to LangChain tools
   - Converts JSON Schema to Zod schema (LangChain requirement)
   - Creates LangChain `tool()` with:
     - `name`: Tool name
     - `description`: Tool description
     - `schema`: Zod schema for parameters
     - `func`: Async function that executes the tool
   - Returns array of LangChain tools

2. **`createToolExecutor(chatbotTools, messageId)`**
   - Creates tool executor with tools and tool map
   - Used for agent-based execution

**Conversion Flow:**
```
ChatbotTool → Tool Data → JSON Schema → Zod Schema → LangChain Tool
```

---

### 5. **Chat Integration**

#### Chat Service Integration (`src/modules/chat/services/chatService.js`)

**How Tools Are Used in Chat:**

1. **When Chat Chain is Created:**
   ```javascript
   // Get attached tools
   const chatbotTools = await this.getChatbotTools(chatbot.id);
   
   // Create chain with tools
   chatChain = await this.createRAGChain(chatbot, systemPrompt, chatModel, chatbotTools);
   ```

2. **When Generating Response:**
   ```javascript
   // Get chatbot tools
   const chatbotTools = await this.getChatbotTools(chatbot.id);
   
   // If tools exist, use function calling
   if (chatbotTools.length > 0) {
     return await this.generateResponseWithLangChainTools(...);
   }
   ```

3. **Function Calling Flow:**
   ```javascript
   // Convert tools to LangChain format
   const langchainTools = LangChainToolAdapter.createLangChainTools(chatbotTools, messageId);
   
   // Create React agent with tools
   const agentExecutor = createReactAgent({
     llm: model,
     tools: langchainTools,
     stateModifier: systemPrompt
   });
   
   // Execute agent (LLM decides when to call tools)
   const result = await agentExecutor.invoke({ messages });
   ```

**How It Works:**
1. User sends message to chatbot
2. Chat service retrieves chatbot's attached tools
3. Tools are converted to LangChain format
4. LangChain agent (with OpenAI function calling) processes message
5. LLM decides if/when to call tools based on user query
6. Tools are executed via `externalToolExecutor`
7. Tool results are returned to LLM
8. LLM generates final response incorporating tool results
9. `ToolCall` records are created for tracking

---

## Data Flow

### Tool Creation Flow
```
User → POST /api/v1/tools
  → toolController.createTool()
  → toolService.createTool()
  → Validate name uniqueness
  → Validate schema
  → Create Tool record
  → Return tool
```

### Tool Attachment Flow
```
User → POST /api/v1/chatbots/:id/tools/attach
  → toolController.attachTool()
  → toolService.attachToolToChatbot()
  → Verify chatbot ownership
  → Verify tool access (own or public)
  → Check for duplicates
  → Create ChatbotTool record
  → Return attachment
```

### Tool Execution Flow (During Chat)
```
User Message → Chat Service
  → Get chatbot's tools
  → Convert to LangChain tools
  → Create React agent with tools
  → LLM processes message
  → LLM decides to call tool
  → LangChainToolAdapter executes tool
  → externalToolExecutor.executeExternalTool()
  → Make HTTP request to tool endpoint
  → Parse response
  → Create ToolCall record
  → Return result to LLM
  → LLM generates final response
  → Return to user
```

### Tool Testing Flow
```
User → POST /api/v1/tools/:id/test
  → toolController.testTool()
  → toolService.testTool()
  → Validate parameters
  → externalToolExecutor.testExternalTool()
  → Execute tool (no ToolCall record)
  → Return result
```

---

## Access Control

### Tool Access
- **Own Tools**: Users can fully manage their own tools
- **Public Tools**: Users can:
  - View public tools (`isPublic=true`)
  - Attach public tools to their chatbots
  - Test public tools
  - Cannot update or delete public tools

### Chatbot-Tool Linking
- **Attach Tool**: User must own chatbot, tool must be own or public
- **Detach Tool**: User must own chatbot
- **View Tools**: User must own chatbot

### Tool Execution
- Tools are executed during chat conversations
- Execution is tracked via `ToolCall` records
- Tool usage statistics are updated automatically

---

## Key Features

### 1. **Public Tool Sharing**
- Tools can be marked `isPublic=true`
- Other users can discover and use public tools
- Similar to document sharing feature

### 2. **Parameter Location Flexibility**
- Supports query, body, path, and header parameters
- Auto-detection based on HTTP method
- URL template substitution for path parameters

### 3. **Tool Priority**
- Tools have priority (1-10) when attached to chatbot
- Higher priority = more likely to be called by LLM
- Ordered by priority in retrieval

### 4. **Tool Configuration**
- Global tool config (stored in `Tool.config`)
- Per-chatbot tool config (stored in `ChatbotTool.config`)
- Allows customization per chatbot

### 5. **Execution Tracking**
- Every tool execution creates a `ToolCall` record
- Tracks parameters, results, duration, status
- Enables analytics and debugging

### 6. **Usage Statistics**
- `usageCount`: Total number of executions
- `lastUsedAt`: Last execution timestamp
- Updated automatically on each execution

### 7. **Tool Testing**
- Test tools before attaching to chatbots
- Validates parameters against schema
- Returns execution result without creating records

---

## Validation

### Tool Schema Validation (`toolValidator.js`)
- **Create Tool**: Validates name, displayName, description, category, schema, endpoint, method, headers, timeout, isPublic
- **Update Tool**: Validates optional fields
- **Get Tools**: Validates pagination, search, category, includePublic
- **Test Tool**: Allows any parameters (for flexibility)
- **Attach Tool**: Validates toolId and config

### Schema Format
- Must be valid JSON Schema
- Must have `type: "object"`
- Must have `properties` object
- Can specify `required` array
- Can use `x-parameter-location` for parameter placement

---

## Error Handling

### Common Errors
- **Tool not found**: Tool doesn't exist or user doesn't have access
- **Tool already exists**: Duplicate name for user
- **Tool attached to chatbots**: Cannot delete attached tool
- **Invalid schema**: Schema doesn't meet requirements
- **Parameter validation failed**: Parameters don't match schema
- **Tool execution failed**: HTTP request failed or timed out
- **Chatbot not found**: Chatbot doesn't exist or user doesn't own it
- **Tool already attached**: Tool already linked to chatbot

---

## Integration Points

### 1. **Chat Service**
- Retrieves chatbot tools when creating chat chain
- Uses tools in function calling during message processing
- Creates `ToolCall` records for tracking

### 2. **LangChain**
- Converts tools to LangChain format
- Integrates with OpenAI function calling
- Uses React agent for tool orchestration

### 3. **Database**
- Prisma ORM for data access
- Relationships: Tool → ChatbotTool → Chatbot
- Cascade deletes for data integrity

### 4. **External APIs**
- HTTP requests to tool endpoints
- Supports all HTTP methods
- Handles timeouts and errors

---

## Example: Complete Tool Lifecycle

### 1. Create Tool
```json
POST /api/v1/tools
{
  "name": "get_weather",
  "displayName": "Get Weather Information",
  "description": "Fetches current weather for a city",
  "category": "EXTERNAL",
  "endpoint": "https://api.weather.com/v1/weather",
  "method": "GET",
  "schema": {
    "type": "object",
    "properties": {
      "city": {
        "type": "string",
        "description": "City name",
        "x-parameter-location": "query"
      }
    },
    "required": ["city"]
  },
  "headers": {
    "Authorization": "Bearer API_KEY"
  },
  "timeout": 10,
  "isPublic": true
}
```

### 2. Test Tool
```json
POST /api/v1/tools/{toolId}/test
{
  "city": "New York"
}
```

### 3. Attach to Chatbot
```json
POST /api/v1/chatbots/{chatbotId}/tools/attach
{
  "toolId": "tool_123",
  "config": {
    "priority": 8
  }
}
```

### 4. Use in Chat
```
User: "What's the weather in London?"
  → LLM decides to call get_weather tool
  → Tool executed: GET https://api.weather.com/v1/weather?city=London
  → Result returned to LLM
  → LLM generates: "The weather in London is currently 15°C and sunny."
```

### 5. View Execution History
- `ToolCall` records show all executions
- Includes parameters, results, duration, status
- Linked to messages for full context

---

## Summary

The Tools Module provides a complete system for:
1. **Creating** external API tools with JSON Schema definitions
2. **Sharing** tools publicly for reuse across users
3. **Linking** tools to chatbots to extend capabilities
4. **Executing** tools during chat conversations via LLM function calling
5. **Tracking** tool usage and execution history
6. **Testing** tools before deployment

The system integrates seamlessly with LangChain and OpenAI function calling, allowing chatbots to dynamically call external APIs based on user queries, making them more powerful and context-aware.

