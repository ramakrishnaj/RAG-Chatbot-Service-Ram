# Library Documents Endpoint Analysis

## Endpoint: `GET /api/v1/library/documents`

### Purpose
Returns documents that the user can access:
1. **User's own documents** (both public and private)
2. **Public documents from other users** (optional, default: included)

---

## Current Implementation

### Route
```javascript
// src/modules/library/routes/libraryRoutes.js
router.get('/documents', libraryController.getDocuments);
```

### Controller Logic
```javascript
// src/modules/library/controllers/libraryController.js
async getDocuments(req, res) {
  const userId = req.headers['x-user-id'];
  const { 
    page = 1, 
    limit = 20, 
    search, 
    status, 
    tags,
    includePublic = true, // Default: include public documents
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = req.query;
```

---

## Filtering Logic

### 1. Base Filtering (User Documents + Public Documents)

**When `includePublic = true` (default):**
```javascript
where = {
  OR: [
    { userId }, // User's own documents (public or private)
    { 
      isPublic: true, 
      status: 'COMPLETED', // Only show completed public documents
      userId: { not: userId } // Exclude user's own (already in first condition)
    }
  ]
}
```

**What this returns:**
- ✅ All documents owned by the user (regardless of `isPublic` status)
- ✅ Public documents from other users (must be `COMPLETED` status)
- ❌ Private documents from other users
- ❌ Public documents that are not `COMPLETED` (PENDING, PROCESSING, FAILED)

**When `includePublic = false`:**
```javascript
where = { userId } // Only user's own documents
```

**What this returns:**
- ✅ All documents owned by the user (public and private)
- ❌ No documents from other users

---

### 2. Additional Filters

#### Search Filter
```javascript
if (search) {
  where.OR = [
    { title: { contains: search, mode: 'insensitive' } },
    { originalName: { contains: search, mode: 'insensitive' } },
    { description: { contains: search, mode: 'insensitive' } },
  ];
}
```

**⚠️ BUG IDENTIFIED:** This **overwrites** the `where.OR` clause that was built for user/public filtering!

**Current behavior:**
- If `search` is provided, it replaces the user/public filtering
- This means search will return ALL documents matching the search term, regardless of ownership or public status

**Expected behavior:**
- Search should be combined with the user/public filtering using `AND`

#### Status Filter
```javascript
if (status) {
  where.status = status;
}
```

**⚠️ POTENTIAL ISSUE:** When `includePublic=true`, this filter applies to both user's documents AND public documents. However, public documents are already filtered to `status: 'COMPLETED'`. So:
- If user filters by `status=PENDING`, they'll only see their own PENDING documents (public docs are already filtered to COMPLETED)
- This might be confusing behavior

#### Tags Filter
```javascript
if (tags) {
  const tagArray = Array.isArray(tags) ? tags : [tags];
  where.tags = {
    hasSome: tagArray,
  };
}
```

**Note:** Uses Prisma's JSON array filtering (`hasSome`)

---

## Response Format

### Document Object
```javascript
{
  id: string,
  title: string,
  description: string,
  originalName: string,
  fileSize: number,
  mimeType: string,
  status: 'UPLOADED' | 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED',
  tags: string[],
  isPublic: boolean,
  isOwner: boolean, // true if userId matches document owner
  ownerId: string | undefined, // Only shown for public docs
  vectorCount: number,
  embeddingModel: string,
  linkedChatbots: [
    {
      chatbotId: string,
      chatbotTitle: string,
      isActive: boolean,
      priority: number,
      linkedAt: Date
    }
  ],
  createdAt: Date,
  updatedAt: Date
}
```

### Response Structure
```javascript
{
  success: true,
  message: "Documents retrieved successfully",
  data: {
    documents: [...],
    pagination: {
      page: number,
      limit: number,
      total: number,
      pages: number
    }
  }
}
```

---

## Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | number | 1 | Page number |
| `limit` | number | 20 | Items per page |
| `search` | string | - | Search in title, filename, description |
| `status` | string | - | Filter by status (PENDING, PROCESSING, COMPLETED, FAILED) |
| `tags` | string/array | - | Filter by tags (comma-separated or array) |
| `includePublic` | boolean | true | Include public documents from other users |
| `sortBy` | string | 'createdAt' | Sort field |
| `sortOrder` | string | 'desc' | Sort order (asc/desc) |

---

## Examples

### Example 1: Get all accessible documents (default)
```
GET /api/v1/library/documents
```
**Returns:** User's documents + public documents from others

### Example 2: Get only user's own documents
```
GET /api/v1/library/documents?includePublic=false
```
**Returns:** Only documents owned by the user

### Example 3: Search with bug (current implementation)
```
GET /api/v1/library/documents?search=invoice
```
**⚠️ BUG:** Returns ALL documents matching "invoice" (ignores user/public filtering)

### Example 4: Filter by status
```
GET /api/v1/library/documents?status=COMPLETED
```
**Returns:** User's COMPLETED documents + public COMPLETED documents (public docs are already filtered to COMPLETED)

### Example 5: Filter by tags
```
GET /api/v1/library/documents?tags=legal,contract
```
**Returns:** Documents with "legal" or "contract" tags (from user's docs + public docs)

---

## Issues Found

### ✅ Bug #1: Search Overwrites User/Public Filtering - **FIXED**

**Location:** Lines 186-220

**Problem (Before Fix):**
```javascript
// First, build user/public filtering
where = {
  OR: [
    { userId },
    { isPublic: true, status: 'COMPLETED', userId: { not: userId } }
  ]
};

// Then, if search exists, OVERWRITES the OR clause!
if (search) {
  where.OR = [  // ❌ This replaced the previous OR clause
    { title: { contains: search } },
    { originalName: { contains: search } },
    { description: { contains: search } },
  ];
}
```

**Impact:**
- When searching, the endpoint returned ALL documents matching the search term
- Ignored user ownership and public status filtering
- Security/privacy concern: Users could potentially see private documents from others

**Fix Applied:**
```javascript
// Build base filter (user/public filtering)
let baseFilter;
if (includePublic === 'false' || includePublic === false) {
  baseFilter = { userId };
} else {
  baseFilter = {
    OR: [
      { userId },
      { isPublic: true, status: 'COMPLETED', userId: { not: userId } }
    ]
  };
}

// Build additional filters separately
const additionalFilters = {};
if (search) {
  additionalFilters.OR = [
    { title: { contains: search, mode: 'insensitive' } },
    { originalName: { contains: search, mode: 'insensitive' } },
    { description: { contains: search, mode: 'insensitive' } },
  ];
}
if (status) {
  additionalFilters.status = status;
}
if (tags) {
  additionalFilters.tags = { hasSome: tagArray };
}

// Combine using AND to ensure all conditions are met
let where;
if (Object.keys(additionalFilters).length > 0) {
  where = {
    AND: [
      baseFilter,
      additionalFilters
    ]
  };
} else {
  where = baseFilter;
}
```

**Result:**
- ✅ Search now correctly filters within user's docs + public docs
- ✅ All filters (search, status, tags) combine correctly
- ✅ Security/privacy issue resolved

---

### ⚠️ Issue #2: Status Filter with Public Documents

**Problem:**
- Public documents are always filtered to `status: 'COMPLETED'`
- If user filters by `status: 'PENDING'`, they'll only see their own PENDING documents
- This might be confusing - user might expect to see public PENDING documents too

**Current Behavior:**
- Public documents: Always `status: 'COMPLETED'` (hardcoded)
- User's documents: Any status (based on filter)

**Consideration:**
- This might be intentional (only show completed public docs)
- But it's inconsistent behavior

---

### ⚠️ Issue #3: Tags Filter Overwrites Other Filters

**Problem:**
```javascript
if (tags) {
  where.tags = { hasSome: tagArray };
}
```

This directly sets `where.tags`, which might conflict with other filters if Prisma doesn't handle it correctly. Should be combined with existing filters using `AND`.

---

## Recommended Fixes

### Fix #1: Correct Search Filtering
```javascript
// Build base filtering
let where;
if (includePublic === 'false' || includePublic === false) {
  where = { userId };
} else {
  where = {
    OR: [
      { userId },
      { 
        isPublic: true, 
        status: 'COMPLETED',
        userId: { not: userId }
      }
    ]
  };
}

// Build additional filters
const additionalFilters = {};

if (search) {
  additionalFilters.OR = [
    { title: { contains: search, mode: 'insensitive' } },
    { originalName: { contains: search, mode: 'insensitive' } },
    { description: { contains: search, mode: 'insensitive' } },
  ];
}

if (status) {
  additionalFilters.status = status;
}

if (tags) {
  const tagArray = Array.isArray(tags) ? tags : [tags];
  additionalFilters.tags = { hasSome: tagArray };
}

// Combine base filter with additional filters
if (Object.keys(additionalFilters).length > 0) {
  where = {
    AND: [
      where,
      additionalFilters
    ]
  };
}
```

### Fix #2: Handle Status Filter for Public Documents
```javascript
// When includePublic=true and status filter is applied
if (includePublic && status) {
  // Public documents should respect status filter too
  where = {
    OR: [
      { userId, status }, // User's documents with status filter
      { 
        isPublic: true, 
        status, // Apply status filter to public docs too
        userId: { not: userId }
      }
    ]
  };
}
```

---

## Summary

### What Works ✅
- Returns user's own documents correctly
- Returns public documents from others (when `includePublic=true`)
- Pagination works
- Sorting works
- Includes linked chatbots information
- Shows ownership indicators (`isOwner`, `ownerId`)

### What Was Broken (Now Fixed) ✅
- ~~**Search overwrites user/public filtering**~~ **FIXED** - Search now correctly combines with user/public filtering
- Status filter works correctly (public docs are always COMPLETED, so status filter applies to user's docs)
- Tags filter now combines correctly with other filters

### Recommendations
1. **Fix search filtering immediately** (security issue)
2. Review status filtering logic for public documents
3. Ensure all filters combine correctly using `AND` logic
4. Add tests for search + includePublic combinations

---

## Testing Scenarios

### Test Case 1: Basic Functionality
```
GET /api/v1/library/documents
```
**Expected:** User's docs + public docs from others

### Test Case 2: Exclude Public
```
GET /api/v1/library/documents?includePublic=false
```
**Expected:** Only user's documents

### Test Case 3: Search (Fixed)
```
GET /api/v1/library/documents?search=test
```
**Expected:** Returns only user's docs + public docs matching "test" ✅
**Status:** Fixed - Now correctly filters by ownership and public status

### Test Case 4: Status Filter
```
GET /api/v1/library/documents?status=COMPLETED
```
**Expected:** User's COMPLETED docs + public COMPLETED docs

### Test Case 5: Combined Filters
```
GET /api/v1/library/documents?search=invoice&status=COMPLETED&tags=legal
```
**Expected:** Documents matching all criteria (user's + public)

