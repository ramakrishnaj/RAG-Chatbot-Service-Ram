# Admin Functionality Implementation Plan

## Overview
This document outlines a production-ready, secure implementation plan for admin functionality that allows admins to:
1. Access all chatbots, tools, and documents from all users
2. Connect any user's tool or document with any chatbot (regardless of public/private status)
3. Perform administrative operations with proper audit trails

---

## 1. Admin Identification & Authentication

### 1.1 Admin User Identification
**Approach**: Environment-based admin user IDs (most secure and flexible)

**Implementation**:
- Add `ADMIN_USER_IDS` environment variable (comma-separated list)
  - Example: `ADMIN_USER_IDS=admin_123,admin_456,super_admin_789`
- Store in `src/config/app.js` under `security.adminUserIds`
- Parse as array on startup

**Why this approach?**
- ✅ No database changes required
- ✅ Easy to add/remove admins via environment variables
- ✅ Works with existing authentication flow
- ✅ Can be managed via deployment configs (Render, AWS, etc.)
- ✅ No need for User model/table

**Alternative Considered**: Database-based admin flag
- ❌ Requires User model/table (doesn't exist currently)
- ❌ More complex to implement
- ❌ Requires migration

### 1.2 Admin Detection Utility
**File**: `src/utils/adminHelper.js` (new file)

**Functions**:
```javascript
/**
 * Check if a user ID is an admin
 * @param {string} userId - User ID to check
 * @returns {boolean} - True if user is admin
 */
function isAdmin(userId) {
  const adminUserIds = config.security.adminUserIds || [];
  return adminUserIds.includes(userId);
}

/**
 * Get admin status from request
 * @param {object} req - Express request object
 * @returns {boolean} - True if requesting user is admin
 */
function isAdminRequest(req) {
  const userId = req.user?.id;
  return userId ? isAdmin(userId) : false;
}
```

---

## 2. Authorization Middleware

### 2.1 Admin Authorization Middleware
**File**: `src/gateway/middleware/adminAuth.js` (new file)

**Purpose**: Protect admin-only routes

**Implementation**:
```javascript
const { HTTP_STATUS } = require('../../utils/constants');
const { createErrorResponse } = require('../../utils/helpers');
const { isAdminRequest } = require('../../utils/adminHelper');
const logger = require('../../utils/logger');

/**
 * Middleware to verify admin access
 * Must be used AFTER apiKeyValidator middleware
 */
const requireAdmin = (req, res, next) => {
  try {
    // Check if user is authenticated (should be set by apiKeyValidator)
    if (!req.user || !req.user.id) {
      return res.status(HTTP_STATUS.UNAUTHORIZED).json(
        createErrorResponse('Authentication required', 'AUTH_REQUIRED')
      );
    }

    // Check if user is admin
    if (!isAdminRequest(req)) {
      logger.logSecurity('ADMIN_ACCESS_DENIED', {
        userId: req.user.id,
        ip: req.ip,
        url: req.originalUrl,
        userAgent: req.get('User-Agent'),
      });

      return res.status(HTTP_STATUS.FORBIDDEN).json(
        createErrorResponse('Admin access required', 'ADMIN_ACCESS_REQUIRED')
      );
    }

    // Add admin flag to request for use in controllers/services
    req.user.isAdmin = true;

    logger.info('Admin access granted', {
      userId: req.user.id,
      ip: req.ip,
      url: req.originalUrl,
    });

    next();
  } catch (error) {
    logger.error('Admin auth middleware error:', error);
    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
      createErrorResponse('Authorization error', 'AUTH_ERROR')
    );
  }
};

module.exports = { requireAdmin };
```

**Security Features**:
- ✅ Logs all admin access attempts (successful and denied)
- ✅ Returns 403 Forbidden (not 401) for non-admins
- ✅ Requires authentication first (must use after `apiKeyValidator`)
- ✅ Adds `isAdmin` flag to `req.user` for downstream use

---

## 3. Service Layer Modifications

### 3.1 Admin-Aware Service Methods

**Pattern**: Add `isAdmin` parameter to service methods and bypass ownership checks when `true`

**Files to Modify**:

#### 3.1.1 Chatbot Service
**File**: `src/modules/chatbot/services/chatbotService.js`

**Methods to Update**:
- `listChatbots(userId, options, isAdmin = false)`
  - If `isAdmin`: Remove `userId` filter, return all chatbots
  - If not admin: Keep existing logic
  
- `getChatbotById(chatbotId, userId, isAdmin = false)`
  - If `isAdmin`: Remove `userId` check
  - If not admin: Keep existing logic

**Example Pattern**:
```javascript
async listChatbots(userId, options = {}, isAdmin = false) {
  const where = {};
  
  // Admin can see all chatbots
  if (!isAdmin) {
    where.userId = userId;
  }
  
  // ... rest of existing logic
}
```

#### 3.1.2 Tool Service
**File**: `src/services/toolService.js`

**Methods to Update**:
- `getUserTools(userId, options, isAdmin = false)`
  - If `isAdmin`: Remove `userId` filter, return all tools
  - If not admin: Keep existing logic

- `getToolById(toolId, userId, isAdmin = false)`
  - If `isAdmin`: Remove ownership/public checks
  - If not admin: Keep existing logic

- `attachToolToChatbot(chatbotId, toolId, userId, config, isAdmin = false)`
  - If `isAdmin`: Skip chatbot ownership check, skip tool ownership/public check
  - If not admin: Keep existing validation

- `detachToolFromChatbot(chatbotId, toolId, userId, isAdmin = false)`
  - If `isAdmin`: Skip ownership checks
  - If not admin: Keep existing validation

#### 3.1.3 Library Service / Knowledge Base Controller
**File**: `src/modules/library/controllers/knowledgeBaseController.js`

**Methods to Update**:
- `linkDocuments(req, res)` - Check `req.user.isAdmin`
  - If admin: Skip document ownership checks, allow linking any document to any chatbot
  - If not admin: Keep existing validation

- `unlinkDocuments(req, res)` - Check `req.user.isAdmin`
  - If admin: Skip ownership checks
  - If not admin: Keep existing validation

- `updateDocumentLink(req, res)` - Check `req.user.isAdmin`
  - If admin: Skip ownership checks
  - If not admin: Keep existing validation

#### 3.1.4 Library Controller
**File**: `src/modules/library/controllers/libraryController.js`

**Methods to Update**:
- `getDocuments(req, res)` - Check `req.user.isAdmin`
  - If admin: Return all documents (no userId filter)
  - If not admin: Keep existing logic

- `getDocument(req, res)` - Check `req.user.isAdmin`
  - If admin: Remove ownership/public checks
  - If not admin: Keep existing logic

---

## 4. Controller Modifications

### 4.1 Pass Admin Flag to Services

**Pattern**: Extract `isAdmin` from `req.user.isAdmin` and pass to service methods

**Example**:
```javascript
async getTools(req, res) {
  try {
    const userId = req.user.id;
    const isAdmin = req.user.isAdmin || false; // Extract admin flag
    
    const options = { /* ... */ };
    
    const result = await toolService.getUserTools(userId, options, isAdmin);
    
    return res.json(createApiResponse(result, 'Tools retrieved successfully'));
  } catch (error) {
    // ... error handling
  }
}
```

**Controllers to Update**:
- `src/modules/chatbot/controllers/chatbotController.js`
- `src/modules/tools/controllers/toolController.js`
- `src/modules/library/controllers/libraryController.js`
- `src/modules/library/controllers/knowledgeBaseController.js`

---

## 5. Route Modifications

### 5.1 Admin-Only Routes

**Approach**: Create separate admin routes with `requireAdmin` middleware

**File Structure**:
```
src/modules/
  ├── admin/
  │   ├── routes/
  │   │   └── adminRoutes.js (new)
  │   ├── controllers/
  │   │   └── adminController.js (new)
  │   └── services/
  │       └── adminService.js (new - optional, can reuse existing services)
```

**Admin Routes** (`src/modules/admin/routes/adminRoutes.js`):
```javascript
const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../../../gateway/middleware/adminAuth');
const adminController = require('../controllers/adminController');

// All routes require admin authentication
router.use(requireAdmin);

// Chatbots
router.get('/chatbots', adminController.getAllChatbots);
router.get('/chatbots/:chatbotId', adminController.getChatbot);

// Tools
router.get('/tools', adminController.getAllTools);
router.get('/tools/:toolId', adminController.getTool);

// Documents
router.get('/documents', adminController.getAllDocuments);
router.get('/documents/:documentId', adminController.getDocument);

// Link operations (admin can link any resource to any chatbot)
router.post('/chatbots/:chatbotId/tools/:toolId', adminController.linkToolToChatbot);
router.delete('/chatbots/:chatbotId/tools/:toolId', adminController.unlinkToolFromChatbot);
router.post('/chatbots/:chatbotId/documents', adminController.linkDocumentsToChatbot);
router.delete('/chatbots/:chatbotId/documents', adminController.unlinkDocumentsFromChatbot);

module.exports = router;
```

**Main App Route Registration** (`src/app.js`):
```javascript
// Admin routes (protected by requireAdmin middleware)
app.use('/api/v1/admin', adminRoutes);
```

### 5.2 Alternative: Enhance Existing Routes

**Alternative Approach**: Add admin checks to existing routes instead of separate routes

**Pros**:
- ✅ Single set of endpoints
- ✅ Less code duplication
- ✅ Consistent API structure

**Cons**:
- ❌ More complex conditional logic
- ❌ Harder to audit admin vs. regular usage
- ❌ Less clear separation of concerns

**Recommendation**: Use separate admin routes for better security and auditability.

---

## 6. Admin Controller Implementation

### 6.1 Admin Controller
**File**: `src/modules/admin/controllers/adminController.js` (new file)

**Purpose**: Admin-specific controllers that delegate to existing services with admin flag

**Implementation Pattern**:
```javascript
const chatbotService = require('../../chatbot/services/chatbotService');
const toolService = require('../../../services/toolService');
const libraryService = require('../../library/services/libraryService'); // if exists
// ... other imports

class AdminController {
  /**
   * Get all chatbots (admin only)
   * GET /api/v1/admin/chatbots
   */
  async getAllChatbots(req, res) {
    try {
      const userId = req.user.id; // Admin's user ID (for audit)
      const options = {
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 20,
        // ... other options
      };

      // Pass isAdmin = true to bypass ownership checks
      const result = await chatbotService.listChatbots(userId, options, true);

      return res.json(createApiResponse(result, 'All chatbots retrieved successfully'));
    } catch (error) {
      // ... error handling
    }
  }

  /**
   * Link tool to chatbot (admin can link any tool to any chatbot)
   * POST /api/v1/admin/chatbots/:chatbotId/tools/:toolId
   */
  async linkToolToChatbot(req, res) {
    try {
      const adminUserId = req.user.id; // Admin's user ID (for audit)
      const { chatbotId, toolId } = req.params;
      const config = req.body.config || {};

      // Pass isAdmin = true to bypass ownership checks
      const result = await toolService.attachToolToChatbot(
        chatbotId,
        toolId,
        adminUserId,
        config,
        true // isAdmin flag
      );

      // Log admin action
      logger.info('Admin linked tool to chatbot', {
        adminUserId,
        chatbotId,
        toolId,
        ip: req.ip,
      });

      return res.json(createApiResponse(result, 'Tool linked successfully'));
    } catch (error) {
      // ... error handling
    }
  }

  // ... other methods
}

module.exports = new AdminController();
```

---

## 7. Audit Trail & Logging

### 7.1 Admin Action Logging

**Enhancement**: Log all admin actions for audit purposes

**File**: `src/utils/adminAuditLogger.js` (new file)

**Purpose**: Centralized logging for admin actions

**Implementation**:
```javascript
const logger = require('./logger');

/**
 * Log admin action for audit trail
 * @param {string} action - Action performed (e.g., 'LINK_TOOL_TO_CHATBOT')
 * @param {object} details - Action details
 */
function logAdminAction(action, details) {
  logger.info('ADMIN_ACTION', {
    action,
    adminUserId: details.adminUserId,
    timestamp: new Date().toISOString(),
    ...details,
  });
}

module.exports = { logAdminAction };
```

**Usage in Controllers**:
```javascript
const { logAdminAction } = require('../../../utils/adminAuditLogger');

// After successful admin action
logAdminAction('LINK_TOOL_TO_CHATBOT', {
  adminUserId: req.user.id,
  chatbotId,
  toolId,
  ip: req.ip,
});
```

### 7.2 Database Audit Table (Optional - Future Enhancement)

**Consideration**: For production, consider adding an `AdminAction` table:

```prisma
model AdminAction {
  id          String   @id @default(cuid())
  createdAt   DateTime @default(now())
  adminUserId String   @map("admin_user_id")
  action      String   // e.g., 'LINK_TOOL_TO_CHATBOT'
  resourceType String  @map("resource_type") // 'chatbot', 'tool', 'document'
  resourceId   String  @map("resource_id")
  details      Json    @default("{}")
  ipAddress    String? @map("ip_address")
  
  @@index([adminUserId])
  @@index([createdAt])
  @@map("admin_actions")
}
```

**Recommendation**: Start with logging, add database audit table later if needed.

---

## 8. Security Considerations

### 8.1 Security Best Practices

1. **Environment Variable Protection**
   - ✅ Store `ADMIN_USER_IDS` in environment variables (never commit to git)
   - ✅ Use different admin IDs per environment (dev, staging, prod)
   - ✅ Rotate admin IDs periodically

2. **Rate Limiting for Admin Routes**
   - ✅ Apply stricter rate limits to admin routes
   - ✅ File: `src/gateway/middleware/rateLimiter.js`
   - ✅ Create `adminRateLimiter` with lower limits

3. **IP Whitelisting (Optional)**
   - Consider IP whitelisting for admin routes in production
   - File: `src/gateway/middleware/ipWhitelist.js` (new)

4. **Request Validation**
   - ✅ Validate all admin requests (use existing validators)
   - ✅ Sanitize inputs to prevent injection attacks

5. **Error Messages**
   - ✅ Don't leak admin information in error messages
   - ✅ Use generic error messages for unauthorized access

6. **CORS Configuration**
   - ✅ Ensure admin routes are not exposed via CORS to public origins
   - ✅ File: `src/gateway/middleware/corsHandler.js`

### 8.2 Security Checklist

- [ ] Admin user IDs stored in environment variables
- [ ] Admin routes protected by `requireAdmin` middleware
- [ ] All admin actions logged for audit trail
- [ ] Rate limiting applied to admin routes
- [ ] Error messages don't leak admin information
- [ ] Admin routes not exposed via CORS to public origins
- [ ] Input validation on all admin endpoints
- [ ] Admin actions include IP address in logs

---

## 9. Configuration Updates

### 9.1 Environment Variables

**Add to `.env.example`**:
```bash
# Admin Configuration
ADMIN_USER_IDS=admin_123,admin_456  # Comma-separated list of admin user IDs
```

**Add to `src/config/app.js`**:
```javascript
security: {
  apiSecretKey: process.env.API_SECRET_KEY,
  adminUserIds: process.env.ADMIN_USER_IDS ? 
    process.env.ADMIN_USER_IDS.split(',').map(id => id.trim()) : [],
  // ... other security config
}
```

### 9.2 Rate Limiting Configuration

**Add admin-specific rate limits** (`src/utils/constants.js`):
```javascript
RATE_LIMITS: {
  GENERAL_API: { /* existing */ },
  ADMIN_API: {
    WINDOW_MS: 15 * 60 * 1000, // 15 minutes
    MAX_REQUESTS: 50, // Lower limit for admin routes
  },
}
```

---

## 10. Testing Strategy

### 10.1 Unit Tests

**Files to Test**:
- `src/utils/adminHelper.js` - Admin detection logic
- `src/gateway/middleware/adminAuth.js` - Admin middleware
- Service methods with `isAdmin` parameter

**Test Cases**:
- ✅ Admin user can access all resources
- ✅ Non-admin user cannot access admin routes
- ✅ Admin can link any tool/document to any chatbot
- ✅ Admin bypasses ownership checks correctly
- ✅ Non-admin still works as before

### 10.2 Integration Tests

**Test Scenarios**:
- ✅ Admin GET `/api/v1/admin/chatbots` returns all chatbots
- ✅ Admin GET `/api/v1/admin/tools` returns all tools
- ✅ Admin POST `/api/v1/admin/chatbots/:id/tools/:id` links tool
- ✅ Non-admin GET `/api/v1/admin/chatbots` returns 403
- ✅ Regular routes still work for non-admins

### 10.3 Security Tests

**Test Cases**:
- ✅ Admin routes require authentication
- ✅ Admin routes reject non-admin users
- ✅ Admin actions are logged
- ✅ Rate limiting works on admin routes

---

## 11. Implementation Phases

### Phase 1: Foundation (Core Infrastructure)
1. ✅ Add `ADMIN_USER_IDS` to environment config
2. ✅ Create `adminHelper.js` utility
3. ✅ Create `adminAuth.js` middleware
4. ✅ Update `src/config/app.js` with admin config
5. ✅ Add admin rate limiter

**Estimated Time**: 2-3 hours

### Phase 2: Service Layer Updates
1. ✅ Update `chatbotService.js` methods with `isAdmin` parameter
2. ✅ Update `toolService.js` methods with `isAdmin` parameter
3. ✅ Update `libraryController.js` methods to check `req.user.isAdmin`
4. ✅ Update `knowledgeBaseController.js` methods to check `req.user.isAdmin`

**Estimated Time**: 4-6 hours

### Phase 3: Admin Routes & Controllers
1. ✅ Create `adminRoutes.js`
2. ✅ Create `adminController.js`
3. ✅ Register admin routes in `app.js`
4. ✅ Implement all admin controller methods

**Estimated Time**: 3-4 hours

### Phase 4: Audit & Logging
1. ✅ Create `adminAuditLogger.js`
2. ✅ Add logging to all admin actions
3. ✅ Test audit logging

**Estimated Time**: 1-2 hours

### Phase 5: Testing & Documentation
1. ✅ Write unit tests
2. ✅ Write integration tests
3. ✅ Update API documentation (Swagger)
4. ✅ Create admin user guide

**Estimated Time**: 4-6 hours

**Total Estimated Time**: 14-21 hours

---

## 12. API Documentation Updates

### 12.1 Swagger Documentation

**File**: `docs/api/admin-endpoints.yaml` (new file)

**Add admin endpoints to Swagger**:
- Document all admin routes
- Mark with `AdminAuth` security scheme
- Include examples
- Document admin-specific behavior

### 12.2 API Response Examples

**Admin Response Format**:
```json
{
  "success": {
    "chatbots": [
      {
        "id": "...",
        "userId": "user_123",  // Original owner
        "ownerId": "user_123", // Alias
        "isOwner": false,      // Admin is not the owner
        // ... other fields
      }
    ]
  },
  "message": "All chatbots retrieved successfully",
  "timestamp": "..."
}
```

---

## 13. Migration & Deployment

### 13.1 Pre-Deployment Checklist

- [ ] Set `ADMIN_USER_IDS` in production environment
- [ ] Verify admin user IDs are correct
- [ ] Test admin access in staging environment
- [ ] Review audit logs configuration
- [ ] Update rate limiting configuration
- [ ] Review CORS settings for admin routes

### 13.2 Deployment Steps

1. **Deploy Code Changes**
   - Deploy updated code to production
   - Ensure environment variables are set

2. **Verify Admin Access**
   - Test admin routes with admin user ID
   - Verify non-admin users get 403
   - Check audit logs are working

3. **Monitor**
   - Monitor admin route usage
   - Review audit logs regularly
   - Check for any unauthorized access attempts

---

## 14. Future Enhancements

### 14.1 Potential Improvements

1. **Role-Based Access Control (RBAC)**
   - Multiple admin roles (super admin, support admin, etc.)
   - Granular permissions per role

2. **Admin Dashboard**
   - Web interface for admin operations
   - Analytics and reporting

3. **Database Audit Table**
   - Store admin actions in database
   - Queryable audit trail

4. **Admin API Keys**
   - Separate API keys for admin users
   - Different validation logic

5. **IP Whitelisting**
   - Restrict admin access to specific IPs
   - Additional security layer

---

## 15. Risk Assessment

### 15.1 Security Risks

1. **Risk**: Admin user IDs exposed
   - **Mitigation**: Store in environment variables, never commit to git

2. **Risk**: Admin routes accessible without proper auth
   - **Mitigation**: `requireAdmin` middleware must be applied to all admin routes

3. **Risk**: Admin actions not logged
   - **Mitigation**: Comprehensive audit logging for all admin actions

4. **Risk**: Rate limiting bypass
   - **Mitigation**: Apply rate limiting to admin routes

### 15.2 Operational Risks

1. **Risk**: Admin accidentally modifies user data
   - **Mitigation**: Comprehensive logging, review audit logs regularly

2. **Risk**: Performance impact from admin queries
   - **Mitigation**: Pagination, proper indexing, rate limiting

---

## 16. Summary

This implementation plan provides a **production-ready, secure** approach to admin functionality:

✅ **Secure**: Environment-based admin identification, middleware protection, audit logging
✅ **Scalable**: Service layer pattern allows easy extension
✅ **Maintainable**: Clear separation of concerns, well-documented
✅ **Auditable**: Comprehensive logging of all admin actions
✅ **Testable**: Clear testing strategy and test cases

**Key Design Decisions**:
- Environment-based admin IDs (no database changes)
- Separate admin routes (better security and auditability)
- Service layer pattern with `isAdmin` flag (reuses existing code)
- Comprehensive audit logging (security and compliance)

**Next Steps**:
1. Review and approve this plan
2. Begin Phase 1 implementation
3. Test thoroughly in staging
4. Deploy to production with proper monitoring

