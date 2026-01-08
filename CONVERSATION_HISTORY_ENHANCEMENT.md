# Conversation History API Enhancement

## Problem
The conversation history API was not returning conversation status information, making it impossible for the frontend to:
- Know if a conversation is ACTIVE or ENDED
- Display appropriate UI (disable input for ended conversations)
- Show conversation duration
- Prompt users to start a new conversation

## Solution

### Added Fields to `getConversationHistory()` Response:

```javascript
{
  "conversationId": "...",
  "status": "ACTIVE" | "ENDED",        // NEW
  "startedAt": "2026-01-08T...",       // NEW
  "endedAt": "2026-01-08T..." | null,  // NEW
  "duration": 1234,                     // NEW (seconds)
  "chatbot": { ... },
  "messages": [ ... ],
  "stats": { ... }
}
```

## Frontend Integration

### Check Conversation Status
```javascript
const history = await getConversationHistory(conversationId);

if (history.status === 'ENDED') {
  // Disable message input
  messageInput.disabled = true;
  
  // Show banner
  showBanner('This conversation has ended. Start a new conversation?');
  
  // Display duration
  const minutes = Math.floor(history.duration / 60);
  console.log(`Conversation lasted ${minutes} minutes`);
}
```

### Handle Ended Conversation Error
```javascript
try {
  await sendMessage(conversationId, message);
} catch (error) {
  if (error.message === 'Conversation has ended') {
    // Prompt user to start new conversation
    if (confirm('This conversation has ended. Start a new one?')) {
      const newConv = await initializeChat(chatbotId);
      // Switch to new conversation
    }
  }
}
```

## Benefits

1. **Better UX**: Users know when a conversation has ended
2. **Prevent Errors**: Can't send messages to ended conversations
3. **Analytics**: Display conversation duration
4. **State Management**: Frontend can sync with backend state

## Example Response

### Active Conversation
```json
{
  "conversationId": "abc-123",
  "status": "ACTIVE",
  "startedAt": "2026-01-08T11:35:18.173Z",
  "endedAt": null,
  "duration": 0,
  "messages": [...]
}
```

### Ended Conversation
```json
{
  "conversationId": "abc-123",
  "status": "ENDED",
  "startedAt": "2026-01-08T11:35:18.173Z",
  "endedAt": "2026-01-08T12:05:18.173Z",
  "duration": 1800,
  "messages": [...]
}
```

## Auto-End Behavior

Conversations are automatically ended when:
- ✅ Inactive for 30+ minutes (configurable)
- ✅ Manually ended via API
- ✅ Background cleanup job runs

When a user tries to send a message to an ended conversation, they receive:
- **Error**: `"Conversation has ended"`
- **Status Code**: 500
- **Frontend Action**: Prompt to start new conversation

---

**Status**: ✅ Implemented and Ready
**Files Modified**: `src/modules/chat/services/chatService.js`
