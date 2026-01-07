# Chatbot PATCH Request Schema Guide

## Overview
The PATCH endpoint allows you to partially update a chatbot. Only the fields you provide will be updated; all other fields remain unchanged.

**Endpoint:** `PATCH /api/v1/chatbots/{chatbotId}`

---

## Authentication Headers

```http
X-API-Key: your_api_key_here
X-User-ID: your_user_id_here
```

**For Admin Users:**
```http
X-API-Key: your_admin_api_key_here
X-User-ID: admin_user_id_from_admin_list
```

---

## Request Body Schema

### Content-Type Options

1. **`application/json`** - Standard JSON (requires escaping newlines as `\n`)
2. **`application/x-www-form-urlencoded`** - Form data (recommended for multiline text)
3. **`multipart/form-data`** - Form data with file support

---

## Field Mapping

### Direct Fields (Top Level)
These fields can be sent directly in the request body:

| Field | Type | Description | Example |
|-------|------|-------------|---------|
| `title` | string | Chatbot widget title | `"Customer Support Bot"` |
| `agentName` | string | Chatbot agent name | `"Sarah"` |
| `welcomeMessage` | string | Initial welcome message | `"Hello! How can I help you?"` |
| `placeholderText` | string | Input field placeholder | `"Type your message..."` |
| `isActive` | boolean | Whether chatbot is active | `true` |
| `isPublished` | boolean | Whether chatbot is published | `false` |

### Special Fields (Nested)
These fields are automatically nested in the correct JSON structure:

| Field | Type | Nested Under | Description | Example |
|-------|------|--------------|-------------|---------|
| `systemPrompt` | string | `aiConfig.systemPrompt` | AI system prompt (max 50000 chars) | `"You are a helpful assistant."` |
| `primaryColor` | string | `appearance.primaryColor` | Primary color (hex format) | `"#007bff"` |
| `primaryColorHover` | string | `appearance.primaryColorHover` | Hover color (hex format) | `"#0056b3"` |
| `inactivityTimeout` | number | `settings.inactivityTimeout` | Timeout in minutes (5-180) | `30` |
| `timezone` | string | `settings.timezone` | IANA timezone identifier | `"UTC"` |

### Direct Nested Objects
You can also send nested objects directly:

| Field | Type | Description |
|-------|------|-------------|
| `appearance` | object | Appearance settings object |
| `settings` | object | Settings object |
| `aiConfig` | object | AI configuration object |

---

## Request Examples

### Example 1: Update System Prompt Only (JSON)

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "systemPrompt": "You are a helpful assistant.\\nAlways be polite and professional."
  }'
```

**Request Body:**
```json
{
  "systemPrompt": "You are a helpful assistant.\\nAlways be polite and professional."
}
```

**Result:** Updates `aiConfig.systemPrompt` only

---

### Example 2: Update System Prompt (Form Data - Recommended for Multiline)

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'systemPrompt=You are a helpful assistant.
Always be polite and professional.
Use the knowledge base when available.'
```

**Request Body (Form Data):**
```
systemPrompt=You are a helpful assistant.
Always be polite and professional.
Use the knowledge base when available.
```

**Result:** Updates `aiConfig.systemPrompt` with multiline text (no escaping needed)

---

### Example 3: Update Multiple Fields

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "Updated Bot Title",
    "agentName": "Alex",
    "systemPrompt": "You are a sales assistant.",
    "primaryColor": "#28a745",
    "primaryColorHover": "#218838",
    "inactivityTimeout": 45
  }'
```

**Request Body:**
```json
{
  "title": "Updated Bot Title",
  "agentName": "Alex",
  "systemPrompt": "You are a sales assistant.",
  "primaryColor": "#28a745",
  "primaryColorHover": "#218838",
  "inactivityTimeout": 45
}
```

**Result:**
- Updates `title` directly
- Updates `agentName` directly
- Updates `aiConfig.systemPrompt`
- Updates `appearance.primaryColor` and `appearance.primaryColorHover`
- Updates `settings.inactivityTimeout`

---

### Example 4: Update Appearance Only

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "primaryColor": "#ff6b35",
    "primaryColorHover": "#e55a2b"
  }'
```

**Request Body:**
```json
{
  "primaryColor": "#ff6b35",
  "primaryColorHover": "#e55a2b"
}
```

**Result:** Updates `appearance.primaryColor` and `appearance.primaryColorHover` (preserves other appearance settings)

---

### Example 5: Update Settings Only

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "inactivityTimeout": 60,
    "timezone": "America/Los_Angeles"
  }'
```

**Request Body:**
```json
{
  "inactivityTimeout": 60,
  "timezone": "America/Los_Angeles"
}
```

**Result:** Updates `settings.inactivityTimeout` and `settings.timezone` (preserves other settings)

---

### Example 6: Update Using Direct Nested Objects

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "aiConfig": {
      "model": "gpt-4o-mini",
      "temperature": 0.8,
      "maxTokens": 200,
      "systemPrompt": "You are a helpful assistant."
    },
    "appearance": {
      "primaryColor": "#007bff",
      "primaryColorHover": "#0056b3",
      "fontFamily": "Arial, sans-serif"
    }
  }'
```

**Request Body:**
```json
{
  "aiConfig": {
    "model": "gpt-4o-mini",
    "temperature": 0.8,
    "maxTokens": 200,
    "systemPrompt": "You are a helpful assistant."
  },
  "appearance": {
    "primaryColor": "#007bff",
    "primaryColorHover": "#0056bover": "#0056b3",
    "fontFamily": "Arial, sans-serif"
  }
}
```

**Result:** Merges with existing nested objects (preserves fields not provided)

---

### Example 7: Update Status Fields

```bash
curl -X PATCH 'http://localhost:3000/api/v1/chatbots/cmjvfqdgx0000vlph7pxyb7cy' \
  -H 'X-API-Key: your_api_key' \
  -H 'X-User-ID: user_123' \
  -H 'Content-Type: application/json' \
  -d '{
    "isActive": false,
    "isPublished": true
  }'
```

**Request Body:**
```json
{
  "isActive": false,
  "isPublished": true
}
```

**Result:** Updates `isActive` and `isPublished` directly

---

## Field Behavior Summary

### Special Fields (Auto-Nested)
- `systemPrompt` → `aiConfig.systemPrompt`
- `primaryColor` → `appearance.primaryColor`
- `primaryColorHover` → `appearance.primaryColorHover`
- `inactivityTimeout` → `settings.inactivityTimeout`
- `timezone` → `settings.timezone`

### Direct Fields
- `title`, `agentName`, `welcomeMessage`, `placeholderText`
- `isActive`, `isPublished`

### Nested Objects (Merged)
- `appearance` → Merged with existing `appearance`
- `settings` → Merged with existing `settings`
- `aiConfig` → Merged with existing `aiConfig`

---

## Important Notes

1. **Partial Updates**: Only provided fields are updated; others remain unchanged
2. **Merging**: Nested objects are merged with existing data (not replaced)
3. **Multiline Text**: Use `application/x-www-form-urlencoded` or `multipart/form-data` for multiline `systemPrompt` (no escaping needed)
4. **JSON Escaping**: In JSON, escape newlines as `\n` and quotes as `\"`
5. **Admin Access**: Admins can update any chatbot; regular users can only update their own

---

## Response Format

**Success (200 OK):**
```json
{
  "success": true,
  "message": "Chatbot updated successfully",
  "data": {
    "id": "cmjvfqdgx0000vlph7pxyb7cy",
    "title": "Updated Bot Title",
    "agentName": "Alex",
    "aiConfig": {
      "systemPrompt": "You are a helpful assistant.",
      "model": "gpt-4o-mini",
      "temperature": 0.7
    },
    "appearance": {
      "primaryColor": "#28a745",
      "primaryColorHover": "#218838"
    },
    "settings": {
      "inactivityTimeout": 45,
      "timezone": "UTC"
    },
    // ... other fields
  },
  "timestamp": "2026-01-06T16:00:00.000Z"
}
```

**Not Found (404):**
```json
{
  "success": false,
  "message": "Chatbot not found",
  "code": "CHATBOT_NOT_FOUND",
  "timestamp": "2026-01-06T16:00:00.000Z"
}
```

---

## Quick Reference

### Minimal Update (System Prompt)
```json
{ "systemPrompt": "New prompt" }
```

### Update Title and Agent
```json
{
  "title": "New Title",
  "agentName": "New Agent"
}
```

### Update Colors
```json
{
  "primaryColor": "#007bff",
  "primaryColorHover": "#0056b3"
}
```

### Update Everything
```json
{
  "title": "Title",
  "agentName": "Agent",
  "welcomeMessage": "Welcome!",
  "systemPrompt": "Prompt",
  "primaryColor": "#007bff",
  "primaryColorHover": "#0056b3",
  "inactivityTimeout": 30,
  "timezone": "UTC"
}
```

