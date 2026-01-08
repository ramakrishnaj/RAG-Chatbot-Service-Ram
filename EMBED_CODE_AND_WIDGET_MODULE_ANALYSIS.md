# Embed Code and Widget Module - Complete Analysis

## Overview
This document provides a comprehensive analysis of how embed codes are generated and how the chatbot widget system works. The system allows users to embed chatbots into their websites using a simple JavaScript snippet.

---

## 📋 Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [Embed Code Generation](#embed-code-generation)
3. [Widget JavaScript File](#widget-javascript-file)
4. [Widget API Endpoints](#widget-api-endpoints)
5. [Complete Flow](#complete-flow)
6. [Database Schema](#database-schema)
7. [Configuration](#configuration)
8. [Security & Access Control](#security--access-control)

---

## 🏗️ Architecture Overview

### Components

1. **Embed Code Generation** (`chatbotService.js`)
   - Generates HTML/JavaScript snippet for embedding
   - Stored in database (`embedCode` field)
   - Generated when chatbot is created

2. **Widget JavaScript** (`public/widget/chatbot-widget.js`)
   - Client-side widget that renders the chat interface
   - Loaded dynamically on the website
   - Communicates with Widget API endpoints

3. **Widget API** (`widgetController.js` + `widgetRoutes.js`)
   - Public endpoints (no authentication required)
   - Rate-limited for security
   - Handles widget configuration, chat initialization, and message processing

4. **Embed Code Endpoint** (`chatbotController.getEmbedCode`)
   - Authenticated endpoint (requires API key)
   - Returns embed code for chatbot owners/admins
   - Admin support: Admins can get embed code for any chatbot

---

## 🔧 Embed Code Generation

### When is Embed Code Generated?

**1. Chatbot Creation** (`chatbotService.createChatbot`)
```javascript
// After chatbot is created
const embedCode = this.generateEmbedCode(chatbot.id);

// Update chatbot with embed code
await this.prisma.chatbot.update({
  where: { id: chatbot.id },
  data: { embedCode },
});
```

**2. Embed Code Format**
```javascript
generateEmbedCode(chatbotId) {
  const widgetUrl = config.widget.cdnUrl || 'http://localhost:3000';
  
  return `<script>
  (function() {
    var chatbotScript = document.createElement('script');
    chatbotScript.src = '${widgetUrl}/widget/chatbot-widget.js';
    chatbotScript.setAttribute('data-chatbot-id', '${chatbotId}');
    chatbotScript.async = true;
    document.head.appendChild(chatbotScript);
  })();
</script>`;
}
```

**3. Storage**
- Stored in `chatbots.embedCode` field (TEXT in database)
- Generated once during creation
- Can be regenerated if needed (not currently implemented)

---

## 📄 Widget JavaScript File

### Location
- **File**: `public/widget/chatbot-widget.js`
- **URL**: `/widget/chatbot-widget.js`
- **Served as**: Static file with caching

### How It Works

**1. Initialization**
```javascript
// Get chatbot ID from script tag attribute
const CHATBOT_ID = script?.getAttribute('data-chatbot-id');
const API_BASE_URL = script?.getAttribute('data-api-url') || window.location.origin;

// Generate unique session ID
const SESSION_ID = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
```

**2. Configuration Loading**
- Widget loads configuration from: `GET /api/v1/widget/{chatbotId}/config`
- Merges server config with default config
- Falls back to defaults if config load fails

**3. Chat Session Initialization**
- Calls: `POST /api/v1/widget/{chatbotId}/chat/init`
- Creates new conversation
- Receives `conversationId` for subsequent messages

**4. Message Processing**
- User sends message → Widget calls: `POST /api/v1/widget/{chatbotId}/chat/message`
- Receives AI response
- Displays in chat interface

**5. UI Features**
- Floating chat icon (bottom-right or bottom-left)
- Expandable chat window
- Message history
- Typing indicators
- Auto-scroll to latest message
- Inactivity timeout handling

---

## 🌐 Widget API Endpoints

### Base Path: `/api/v1/widget`

All endpoints are **public** (no authentication required) but **rate-limited**.

### 1. Get Widget Configuration
**Endpoint**: `GET /api/v1/widget/:chatbotId/config`

**Purpose**: Returns chatbot configuration for widget initialization

**Controller**: `widgetController.getConfig()`

**Flow**:
1. Gets chatbot using `getPublicChatbotById()` (no auth check)
2. Validates chatbot is active and published
3. Returns widget-specific configuration:
   - `chatbotId`, `title`, `agentName`
   - `welcomeMessage`, `placeholder`
   - `appearance` (colors, styling)
   - `settings` (timeout, position)

**Response**:
```json
{
  "success": true,
  "data": {
    "chatbotId": "chatbot_123",
    "title": "Customer Support Bot",
    "agentName": "Sarah",
    "welcomeMessage": "Hello! How can I help you?",
    "placeholder": "Type your message...",
    "appearance": {
      "primaryColor": "#007bff",
      "primaryColorHover": "#0056b3"
    },
    "settings": {
      "inactivityTimeout": 30,
      "position": "bottom-right"
    }
  }
}
```

---

### 2. Initialize Chat Session
**Endpoint**: `POST /api/v1/widget/:chatbotId/chat/init`

**Purpose**: Creates a new conversation for the widget

**Controller**: `widgetController.initializeChat()`

**Flow**:
1. Validates chatbot exists and is active/published
2. Calls `chatService.initializeChat(chatbotId, sessionId)`
3. Returns `conversationId` for message sending

**Request Body**:
```json
{
  "sessionId": "session_abc123",
  "metadata": {
    "userAgent": "...",
    "url": "https://example.com",
    "referrer": "...",
    "timestamp": "2023-12-01T10:00:00.000Z"
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "conversationId": "conv_123",
    "sessionId": "session_abc123",
    "chatbot": {
      "id": "chatbot_123",
      "title": "Customer Support Bot",
      "agentName": "Sarah"
    }
  }
}
```

---

### 3. Process Message
**Endpoint**: `POST /api/v1/widget/:chatbotId/chat/message`

**Purpose**: Sends user message and receives AI response

**Controller**: `widgetController.processMessage()`

**Flow**:
1. Validates `conversationId` and `message`
2. Enriches metadata (adds `source: 'widget'`, IP, user agent)
3. Calls `chatService.processMessage(conversationId, message, metadata)`
4. Returns AI response

**Request Body**:
```json
{
  "conversationId": "conv_123",
  "message": "What are your business hours?",
  "metadata": {
    "userAgent": "...",
    "url": "https://example.com",
    "timestamp": "2023-12-01T10:00:00.000Z"
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "messageId": "msg_123",
    "response": "Our business hours are Monday to Friday, 9 AM to 6 PM EST.",
    "conversationId": "conv_123",
    "timestamp": "2023-12-01T10:00:15.000Z"
  }
}
```

---

### 4. Get Conversation History
**Endpoint**: `GET /api/v1/widget/:chatbotId/chat/:conversationId/history`

**Purpose**: Retrieves message history for a conversation

**Controller**: `widgetController.getConversationHistory()`

**Flow**:
1. Calls `chatService.getConversationHistory(conversationId, limit)`
2. Returns paginated message history

**Query Parameters**:
- `limit` (default: 50, max: 100)

**Response**:
```json
{
  "success": true,
  "data": {
    "conversationId": "conv_123",
    "messages": [
      {
        "id": "msg_1",
        "sender": "USER",
        "content": "Hello",
        "timestamp": "2023-12-01T10:00:00.000Z"
      },
      {
        "id": "msg_2",
        "sender": "BOT",
        "content": "Hello! How can I help you?",
        "timestamp": "2023-12-01T10:00:05.000Z"
      }
    ],
    "hasMore": false
  }
}
```

---

### 5. End Conversation
**Endpoint**: `POST /api/v1/widget/:chatbotId/chat/:conversationId/end`

**Purpose**: Marks conversation as ended

**Controller**: `widgetController.endConversation()`

**Flow**:
1. Calls `chatService.endConversation(conversationId, reason)`
2. Updates conversation status to 'ENDED'

**Request Body**:
```json
{
  "reason": "user_ended",
  "feedback": {
    "rating": 5,
    "comment": "Very helpful!",
    "helpful": true
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "conversationId": "conv_123",
    "endedAt": "2023-12-01T10:45:00.000Z",
    "duration": 900,
    "messageCount": 12
  }
}
```

---

## 🔄 Complete Flow

### Step-by-Step: User Embeds Chatbot on Website

**1. User Gets Embed Code**
```bash
GET /api/v1/chatbots/{chatbotId}/embed-code
Headers:
  X-API-Key: user_api_key
  X-User-ID: user_123
```

**Response**:
```json
{
  "success": true,
  "data": {
    "embedCode": "<script>...</script>",
    "widgetUrl": "https://api.example.com/widget/chatbot-widget.js?id=chatbot_123",
    "instructions": "Copy and paste this code into your website's HTML..."
  }
}
```

**2. User Adds Embed Code to Website**
```html
<!DOCTYPE html>
<html>
<head>
  <title>My Website</title>
</head>
<body>
  <h1>Welcome to My Website</h1>
  
  <!-- Embed code goes here -->
  <script>
  (function() {
    var chatbotScript = document.createElement('script');
    chatbotScript.src = 'https://api.example.com/widget/chatbot-widget.js';
    chatbotScript.setAttribute('data-chatbot-id', 'chatbot_123');
    chatbotScript.async = true;
    document.head.appendChild(chatbotScript);
  })();
  </script>
</body>
</html>
```

**3. Widget Loads and Initializes**
- Widget JavaScript file loads
- Extracts `data-chatbot-id` from script tag
- Generates unique `SESSION_ID`
- Loads configuration from `/api/v1/widget/{chatbotId}/config`
- Creates chat session via `/api/v1/widget/{chatbotId}/chat/init`
- Renders floating chat icon

**4. User Clicks Chat Icon**
- Widget opens chat window
- Shows welcome message
- User can start typing

**5. User Sends Message**
- Widget sends message to `/api/v1/widget/{chatbotId}/chat/message`
- Server processes message through AI engine
- Returns response
- Widget displays response in chat

**6. Conversation Continues**
- Multiple messages exchanged
- History maintained in conversation
- Widget handles UI updates

**7. User Closes Chat**
- Widget calls `/api/v1/widget/{chatbotId}/chat/{conversationId}/end` (optional)
- Conversation marked as ended
- Chat window closes

---

## 💾 Database Schema

### Chatbot Table
```prisma
model Chatbot {
  id              String   @id @default(cuid())
  userId          String
  title           String
  agentName       String
  welcomeMessage  String
  placeholderText String?
  appearance      Json     @default("{}")
  settings        Json     @default("{}")
  aiConfig        Json     @default("{}")
  widgetConfig    Json     @default("{}")
  isActive        Boolean  @default(true)
  isPublished     Boolean  @default(false)
  embedCode       String?  // HTML/JavaScript embed code
  stats           Json     @default("{}")
  
  conversations   Conversation[]
  // ... other relations
}
```

**Key Fields**:
- `embedCode`: Stores the generated HTML/JavaScript snippet
- `isActive`: Must be true for widget to work
- `isPublished`: Must be true for widget to work
- `widgetConfig`: Stores widget-specific settings (position, size, etc.)

---

## ⚙️ Configuration

### Widget Configuration (`config/widget.js` or `config/app.js`)

```javascript
widget: {
  cdnUrl: process.env.WIDGET_CDN_URL || 'http://localhost:3000',
  cacheTtl: 3600, // Cache widget JS file for 1 hour
}
```

### Static File Serving (`app.js`)
```javascript
// Serve widget JavaScript file
this.app.use('/widget', express.static('public', {
  maxAge: config.widget.cacheTtl * 1000,
  etag: true,
}));
```

### Security Headers (`app.js`)
```javascript
// Allow widget embedding
helmet({
  contentSecurityPolicy: false, // Disable for widget embedding
  crossOriginEmbedderPolicy: false, // Allow embedding
});
```

---

## 🔐 Security & Access Control

### Embed Code Endpoint (Authenticated)
**Endpoint**: `GET /api/v1/chatbots/:id/embed-code`

**Access Control**:
- ✅ **Regular Users**: Can only get embed code for their own chatbots
- ✅ **Admin Users**: Can get embed code for any chatbot (requires admin API key + admin user ID)

**Implementation**:
```javascript
async getEmbedCode(req, res) {
  const userId = req.user.id;
  const isAdmin = req.user.isAdmin || false;
  const chatbotId = req.params.id;

  // Admins can get embed code for any chatbot, regular users only their own
  const embedData = await chatbotService.getEmbedCode(chatbotId, userId, isAdmin);
  // ...
}
```

### Widget API Endpoints (Public)
**All Widget API endpoints are public** but protected by:

1. **Rate Limiting**
   - Applied via `rateLimiter.widgetRateLimiter` middleware
   - Prevents abuse and DDoS attacks

2. **Chatbot Validation**
   - Only active and published chatbots are accessible
   - `getPublicChatbotById()` checks:
     ```javascript
     if (!chatbot.isActive || !chatbot.isPublished) {
       return res.status(404).json({
         message: 'Chatbot not available'
       });
     }
     ```

3. **Conversation Validation**
   - Messages can only be sent to valid conversations
   - Conversation must belong to the specified chatbot

---

## 📊 Widget Features

### UI Features
- ✅ Floating chat icon (customizable position)
- ✅ Expandable chat window
- ✅ Message bubbles (user vs bot styling)
- ✅ Typing indicators
- ✅ Auto-scroll to latest message
- ✅ Responsive design (mobile-friendly)
- ✅ Customizable colors and styling
- ✅ Inactivity timeout handling

### Functional Features
- ✅ Session management
- ✅ Conversation history
- ✅ Metadata tracking (IP, user agent, URL, referrer)
- ✅ Error handling and fallbacks
- ✅ Loading states
- ✅ Public API (no authentication required)
- ✅ Rate limiting

---

## 🎯 Use Cases

### 1. Customer Support
- Embed chatbot on support pages
- Handle common questions
- Escalate to human agents when needed

### 2. E-commerce
- Product recommendations
- Order tracking
- FAQ handling

### 3. Lead Generation
- Capture visitor information
- Qualify leads
- Schedule appointments

### 4. Documentation
- Help users find information
- Guide through processes
- Answer technical questions

---

## 🔍 Key Files

### Service Layer
- `src/modules/chatbot/services/chatbotService.js`
  - `generateEmbedCode()` - Generates embed code HTML
  - `getEmbedCode()` - Returns embed code for chatbot (with admin support)
  - `getPublicChatbotById()` - Gets chatbot without auth (for widget)

### Controller Layer
- `src/modules/chatbot/controllers/chatbotController.js`
  - `getEmbedCode()` - Authenticated endpoint to get embed code

- `src/modules/widget/controllers/widgetController.js`
  - `getConfig()` - Returns widget configuration
  - `initializeChat()` - Creates chat session
  - `processMessage()` - Processes user messages
  - `getConversationHistory()` - Gets message history
  - `endConversation()` - Ends conversation

### Routes
- `src/modules/chatbot/routes/chatbotRoutes.js`
  - `GET /:id/embed-code` - Get embed code (authenticated)

- `src/modules/widget/routes/widgetRoutes.js`
  - `GET /:chatbotId/config` - Get widget config (public)
  - `POST /:chatbotId/chat/init` - Initialize chat (public)
  - `POST /:chatbotId/chat/message` - Send message (public)
  - `GET /:chatbotId/chat/:conversationId/history` - Get history (public)
  - `POST /:chatbotId/chat/:conversationId/end` - End conversation (public)

### Widget JavaScript
- `public/widget/chatbot-widget.js` - Main widget JavaScript file

### Documentation
- `docs/api/widget-endpoints.yaml` - Swagger documentation for widget API
- `docs/api/chatbot-endpoints.yaml` - Swagger documentation (includes embed-code endpoint)

---

## 🚀 How to Use

### For Chatbot Owners

**1. Get Embed Code**
```bash
curl -X GET 'http://localhost:3000/api/v1/chatbots/{chatbotId}/embed-code' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: your_user_id'
```

**2. Copy Embed Code**
```html
<script>
(function() {
  var chatbotScript = document.createElement('script');
  chatbotScript.src = 'https://api.example.com/widget/chatbot-widget.js';
  chatbotScript.setAttribute('data-chatbot-id', 'your-chatbot-id');
  chatbotScript.async = true;
  document.head.appendChild(chatbotScript);
})();
</script>
```

**3. Paste into Website**
- Add before closing `</body>` tag
- Widget will automatically load and initialize

### For Website Visitors

**1. Widget Loads**
- Floating chat icon appears (bottom-right by default)
- Icon is styled with chatbot's primary color

**2. User Clicks Icon**
- Chat window opens
- Welcome message displayed
- User can start typing

**3. Conversation**
- User sends messages
- AI responds
- History maintained
- Can close and reopen

---

## 📝 Notes

### Embed Code Generation
- Generated once during chatbot creation
- Stored in database
- Can be regenerated if needed (not currently implemented in UI)

### Widget Availability
- Widget only works for **active** and **published** chatbots
- Unpublished chatbots return 404 from widget API

### Admin Support
- ✅ Admins can get embed code for any chatbot
- ✅ Regular users can only get embed code for their own chatbots
- ✅ Widget API endpoints are public (no admin distinction needed)

### Rate Limiting
- Widget endpoints are rate-limited to prevent abuse
- Limits configured in `rateLimiter.widgetRateLimiter`

### CORS & Security
- Widget can be embedded on any website (CORS allowed)
- Security headers configured to allow embedding
- No authentication required for widget API (by design)

---

## ✅ Summary

The embed code and widget system provides a complete solution for embedding chatbots into websites:

1. **Embed Code Generation**: Automatically generated when chatbot is created
2. **Widget JavaScript**: Self-contained widget that handles all UI and communication
3. **Widget API**: Public endpoints for configuration, chat, and messaging
4. **Admin Support**: Admins can get embed code for any chatbot
5. **Security**: Rate limiting and validation protect the system
6. **User Experience**: Simple one-line embed code, automatic initialization

The system is production-ready and follows best practices for security, performance, and user experience.

