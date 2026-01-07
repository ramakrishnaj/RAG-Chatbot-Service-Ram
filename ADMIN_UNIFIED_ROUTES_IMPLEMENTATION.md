# Admin Functionality - Unified Routes Implementation

## Overview

Instead of creating separate admin endpoints, we've modified the existing chatbot routes to check if the user is an admin and return data accordingly. This provides a simpler API while maintaining security.

---

## ✅ Implementation Summary

### 1. Controller Updates
**File**: `src/modules/chatbot/controllers/chatbotController.js`

**Changes:**
- `listChatbots()` - Now checks `req.user.isAdmin` and passes it to service
- `getChatbot()` - Now checks `req.user.isAdmin` and passes it to service

**Behavior:**
- **Regular Users**: See only their own chatbots
- **Admin Users**: See all chatbots from all users

### 2. Service Updates
**File**: `src/modules/chatbot/services/chatbotService.js`

**Changes:**
- `listChatbots(userId, options, isAdmin = false)` - Added `isAdmin` parameter
  - If `isAdmin = true`: Returns all chatbots (no userId filter)
  - If `isAdmin = false`: Returns only user's chatbots (existing behavior)

- `getChatbotById(chatbotId, userId, isAdmin = false)` - Added `isAdmin` parameter
  - If `isAdmin = true`: Can access any chatbot (no ownership check)
  - If `isAdmin = false`: Can only access own chatbot (existing behavior)

### 3. Swagger Documentation Updates
**Files**: 
- `src/config/swagger.js` - Updated authentication section
- `docs/api/chatbot-endpoints.yaml` - Updated endpoint descriptions

**Changes:**
- Added admin authentication documentation
- Updated endpoint descriptions to mention admin behavior
- Clarified that admins see all data via the same endpoints

---

## 🔐 How It Works

### Authentication Flow

1. **API Key Validation** (`validateApiKey` middleware):
   - Validates API key (checks both user and admin keys)
   - Checks if user ID is in admin list
   - Sets `req.user.isAdmin = true` if:
     - API key matches `ADMIN_API_SECRET_KEY` AND
     - User ID is in `ADMIN_USER_IDS` list

2. **Controller Logic**:
   - Extracts `req.user.isAdmin` flag
   - Passes it to service methods

3. **Service Logic**:
   - If `isAdmin = true`: Bypasses ownership checks
   - If `isAdmin = false`: Enforces ownership checks

---

## 📋 API Behavior

### GET /api/v1/chatbots

**Regular User:**
```bash
curl -X GET 'http://localhost:3000/api/v1/chatbots' \
  -H 'X-API-Key: regular_user_api_key' \
  -H 'X-User-ID: user_123'
```
**Response**: Only chatbots owned by `user_123`

**Admin User:**
```bash
curl -X GET 'http://localhost:3000/api/v1/chatbots' \
  -H 'X-API-Key: admin_api_key' \
  -H 'X-User-ID: admin_user_1'
```
**Response**: All chatbots from all users

### GET /api/v1/chatbots/:id

**Regular User:**
```bash
curl -X GET 'http://localhost:3000/api/v1/chatbots/chatbot_123' \
  -H 'X-API-Key: regular_user_api_key' \
  -H 'X-User-ID: user_123'
```
**Response**: 
- ✅ 200 OK if chatbot belongs to `user_123`
- ❌ 404 Not Found if chatbot belongs to another user

**Admin User:**
```bash
curl -X GET 'http://localhost:3000/api/v1/chatbots/chatbot_123' \
  -H 'X-API-Key: admin_api_key' \
  -H 'X-User-ID: admin_user_1'
```
**Response**: 
- ✅ 200 OK for any chatbot (regardless of owner)

---

## 🔒 Security Features

1. **Dual Authentication**:
   - Admin API key (`ADMIN_API_SECRET_KEY`)
   - Admin user ID (must be in `ADMIN_USER_IDS` list)
   - Both conditions must be met

2. **Automatic Detection**:
   - `apiKeyValidator` middleware automatically detects admin status
   - Sets `req.user.isAdmin` flag
   - No additional middleware needed

3. **Service Layer Protection**:
   - Services respect `isAdmin` flag
   - Ownership checks are bypassed only when `isAdmin = true`

4. **Audit Logging**:
   - All requests are logged with admin status
   - Easy to track admin vs. regular user access

---

## 📝 Environment Variables

Required in `.env`:
```bash
# Regular User API Key
API_SECRET_KEY=your_regular_user_api_key_here

# Admin API Key (separate for security)
ADMIN_API_SECRET_KEY=your_admin_api_key_here

# Admin User IDs (comma-separated)
ADMIN_USER_IDS=admin_user_1,admin_user_2,admin_user_3
```

---

## ✅ Benefits of This Approach

1. **Simpler API**: Same endpoints for everyone
2. **Less Code**: No duplicate endpoints
3. **Intuitive**: Admins just see more data
4. **Secure**: Still requires admin API key + admin user ID
5. **Maintainable**: One code path to maintain
6. **Backward Compatible**: Regular users unaffected

---

## 🧪 Testing

### Test Regular User Access
```bash
# Should return only user's chatbots
curl -X GET 'http://localhost:3000/api/v1/chatbots' \
  -H 'X-API-Key: regular_api_key' \
  -H 'X-User-ID: user_123'
```

### Test Admin Access
```bash
# Should return all chatbots
curl -X GET 'http://localhost:3000/api/v1/chatbots' \
  -H 'X-API-Key: admin_api_key' \
  -H 'X-User-ID: admin_user_1'
```

### Test Unauthorized Access
```bash
# Should return 404 (not user's chatbot)
curl -X GET 'http://localhost:3000/api/v1/chatbots/other_user_chatbot_id' \
  -H 'X-API-Key: regular_api_key' \
  -H 'X-User-ID: user_123'
```

---

## 📚 Files Modified

1. `src/modules/chatbot/controllers/chatbotController.js`
   - Added `isAdmin` check in `listChatbots()`
   - Added `isAdmin` check in `getChatbot()`

2. `src/modules/chatbot/services/chatbotService.js`
   - Added `isAdmin` parameter to `listChatbots()`
   - Added `isAdmin` parameter to `getChatbotById()`

3. `src/config/swagger.js`
   - Updated authentication documentation

4. `docs/api/chatbot-endpoints.yaml`
   - Updated endpoint descriptions with admin behavior

---

## 🎯 Summary

The existing chatbot routes now intelligently handle both regular users and admins:
- **Regular users**: See only their own chatbots (existing behavior)
- **Admin users**: See all chatbots from all users (new behavior)

No separate admin endpoints needed - the same endpoints work for everyone, with admins getting expanded access automatically.

