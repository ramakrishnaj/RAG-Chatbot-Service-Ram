# Conversation Lifecycle Management

## Implementation Summary

### ✅ **Time-Based Auto-End System**

We've implemented a smart conversation lifecycle that:
1. **Resumes recent conversations** (< 30 min inactive)
2. **Auto-ends stale conversations** (> 30 min inactive)
3. **Calculates conversation duration** accurately
4. **Maintains conversation continuity** for better UX

---

## 🔧 **Technical Implementation**

### **1. ChatService Updates**

#### `initializeChat()` - Resume or Create
- Checks for ACTIVE conversations updated in last 30 minutes
- If found → **Resumes** conversation (no welcome message)
- If not → **Creates new** conversation (shows welcome message)

```javascript
// Returns: { conversationId, resumed: true/false, chatbot: {...} }
```

#### `endConversation()` - Calculate Duration
- Calculates duration: `endedAt - startedAt`
- Sets status to 'ENDED'
- Logs duration in seconds
- Prevents re-ending already ended conversations

#### `endStaleConversations()` - Auto-Cleanup
- Finds ACTIVE conversations > X minutes inactive
- Auto-ends them with calculated duration
- Returns count of ended conversations

#### `processMessage()` - Background Cleanup
- 10% chance to trigger cleanup on each message
- Non-blocking background operation
- Checks if conversation is ENDED before processing

---

### **2. Widget Updates**

#### `initializeChat()` - Smart Resume
- Detects if conversation was resumed
- **If resumed** → Loads conversation history
- **If new** → Shows welcome message

#### `loadConversationHistory()` - Load Previous Messages
- Fetches last 20 messages
- Displays them in chronological order
- Non-critical (fails gracefully)

---

### **3. Widget Controller Updates**

#### `getConversationHistory()` - POST Endpoint
- Changed from GET to POST for consistency
- Accepts `conversationId` in body
- Returns messages with metadata

---

### **4. Routes Updates**

#### Widget Routes
```javascript
// New: POST /api/v1/widget/:chatbotId/chat/history
// Returns conversation history for resuming
```

---

## 📊 **Conversation States**

| State | Description | How It Happens |
|-------|-------------|----------------|
| **ACTIVE** | Currently active conversation | Created on init |
| **ENDED** | Properly closed conversation | Auto-ended after 30 min OR manually ended |

---

## ⏱️ **Timing Rules**

| Action | Timing | Behavior |
|--------|--------|----------|
| **Resume window** | 30 minutes | Conversations < 30 min inactive can be resumed |
| **Auto-end** | 30 minutes | Conversations > 30 min inactive are auto-ended |
| **Cleanup trigger** | 10% of messages | Background cleanup runs occasionally |
| **Duration calculation** | `endedAt - startedAt` | Accurate session duration in seconds |

---

## 🎯 **User Experience**

### Scenario 1: User Returns Quickly (< 30 min)
1. User closes widget
2. User opens widget again
3. **✅ Same conversation resumes**
4. **✅ Previous messages loaded**
5. User continues conversation seamlessly

### Scenario 2: User Returns Later (> 30 min)
1. User closes widget
2. 30+ minutes pass → Conversation auto-ended
3. User opens widget again
4. **✅ New conversation starts**
5. **✅ Fresh welcome message**

### Scenario 3: Active User
1. User sends messages regularly
2. **✅ Conversation stays ACTIVE**
3. **✅ No interruptions**

---

## 📈 **Analytics Benefits**

Now you can track:
- ✅ **Average conversation duration** (in seconds)
- ✅ **Completion rate** (ended conversations vs abandoned)
- ✅ **User engagement** (resume rate, return rate)
- ✅ **Peak usage times** (when conversations start/end)

---

## 🔄 **Database Fields Used**

```prisma
model Conversation {
  startedAt  DateTime  @default(now())  // Conversation start
  updatedAt  DateTime  @updatedAt       // Last activity (auto-updated)
  endedAt    DateTime?                  // Conversation end
  duration   Int       @default(0)      // Duration in seconds
  status     ConversationStatus         // ACTIVE or ENDED
}
```

---

## 🚀 **Testing**

To test the implementation:

1. **Test Resume:**
   - Open widget, send message
   - Close widget
   - Open again (within 30 min)
   - **Expected:** Previous messages loaded

2. **Test New Conversation:**
   - Open widget, send message
   - Wait 30+ minutes
   - Open again
   - **Expected:** New conversation, welcome message

3. **Test Duration:**
   - Start conversation
   - Send a few messages
   - Wait 30+ minutes (or manually end)
   - Check database: `duration` should be calculated

---

## 🎛️ **Configuration**

Inactivity timeout is configurable:
- Default: **30 minutes**
- Can be changed per chatbot via `settings.inactivityTimeout`
- Applied consistently across init and cleanup

---

## ✨ **Key Benefits**

1. **Better UX:** Users can close/reopen widget without losing context
2. **Clean Data:** Auto-cleanup prevents zombie conversations
3. **Accurate Analytics:** Duration tracking for insights
4. **Performance:** Lightweight background cleanup
5. **Flexible:** Configurable timeout per chatbot

---

## 🔮 **Future Enhancements**

Potential additions:
- Manual "End Conversation" button in widget
- LLM-triggered conversation end (goodbye detection)
- Conversation export feature
- "Start New Conversation" button
- Scheduled cleanup job (cron)

---

**Status:** ✅ **Fully Implemented & Ready for Testing**
