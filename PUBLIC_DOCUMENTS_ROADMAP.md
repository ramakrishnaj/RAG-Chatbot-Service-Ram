# Public Document Sharing - Implementation Roadmap

## Current Implementation Analysis

### Current State
1. **Database Schema**: Documents have `userId` field identifying the owner
2. **Access Control**: All document queries filter by `userId` - users can only see their own documents
3. **Linking Logic**: `linkDocuments()` verifies documents belong to the user (line 47: `userId,`)
4. **Document Retrieval**: `getDocuments()` filters by `userId` only (line 161: `const where = { userId };`)
5. **Document Access**: `getDocument()` requires ownership (line 258: `userId,`)

### Key Files to Modify
- `prisma/schema.prisma` - Add `isPublic` field
- `src/modules/library/controllers/libraryController.js` - Upload, get, update logic
- `src/modules/library/controllers/knowledgeBaseController.js` - Linking logic
- `src/modules/library/routes/libraryRoutes.js` - New browse endpoint (optional)

---

## Implementation Roadmap

### Phase 1: Database Schema Changes

#### 1.1 Update Prisma Schema
**File**: `prisma/schema.prisma`

**Changes**:
```prisma
model Document {
  // ... existing fields ...
  
  // Owner
  userId      String   @map("user_id")
  
  // NEW: Public sharing
  isPublic    Boolean  @default(false) @map("is_public")
  
  // ... rest of fields ...
  
  @@index([userId])
  @@index([status])
  @@index([isPublic, status]) // NEW: Index for public document queries
  @@index([createdAt])
  @@map("documents")
}
```

**Migration Command**:
```bash
npx prisma migrate dev --name add_is_public_to_documents
```

**Notes**:
- Default `isPublic = false` maintains backward compatibility
- New index on `[isPublic, status]` optimizes public document queries
- Existing documents remain private by default

---

### Phase 2: Upload Endpoint - Accept `isPublic` Parameter

#### 2.1 Update Upload Controller
**File**: `src/modules/library/controllers/libraryController.js`

**Current Code** (line 20-24):
```javascript
async uploadDocuments(req, res) {
  const userId = req.headers['x-user-id'];
  const files = req.files;
  const { title, description, tags } = req.body;
```

**Updated Code**:
```javascript
async uploadDocuments(req, res) {
  const userId = req.headers['x-user-id'];
  const files = req.files;
  const { title, description, tags, isPublic = false } = req.body;
  
  // Validate isPublic is boolean
  const isPublicBool = isPublic === true || isPublic === 'true' || isPublic === '1';
```

**Update Document Creation** (line 60-84):
```javascript
const document = await prismaManager.prisma.document.create({
  data: {
    // ... existing fields ...
    userId,
    isPublic: isPublicBool, // NEW
    // ... rest of fields ...
  },
});
```

**Response Update** (line 96-105):
```javascript
uploadedDocuments.push({
  id: document.id,
  title: document.title,
  originalName: document.originalName,
  fileSize: document.fileSize,
  status: document.status,
  isPublic: document.isPublic, // NEW
  storageUrl: document.storageUrl,
  tags: document.tags,
  uploadedAt: document.createdAt,
});
```

---

### Phase 3: Get Documents - Include Public Documents

#### 3.1 Update `getDocuments()` Method
**File**: `src/modules/library/controllers/libraryController.js`

**Current Code** (line 160-161):
```javascript
// Build where clause
const where = { userId };
```

**Updated Code**:
```javascript
// Build where clause
// Users can see: their own documents OR public documents from others
const where = {
  OR: [
    { userId }, // User's own documents
    { 
      isPublic: true, 
      status: 'COMPLETED', // Only show completed public documents
      userId: { not: userId } // Exclude user's own (already in first condition)
    }
  ]
};
```

**Alternative Approach** (More Explicit):
```javascript
// Build where clause
const where = {
  OR: [
    { userId }, // User's own documents (public or private)
    { 
      isPublic: true, 
      status: 'COMPLETED',
      NOT: { userId } // Public documents from other users
    }
  ]
};
```

**Add Query Parameter** (line 147-155):
```javascript
const { 
  page = 1, 
  limit = 20, 
  search, 
  status, 
  tags,
  includePublic = true, // NEW: Option to include public documents
  sortBy = 'createdAt',
  sortOrder = 'desc'
} = req.query;
```

**Conditional Where Clause**:
```javascript
// Build where clause
let where;
if (includePublic === 'false' || includePublic === false) {
  // Only user's own documents
  where = { userId };
} else {
  // User's documents + public documents from others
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
```

**Response Update** (line 204-224):
```javascript
const formattedDocuments = documents.map(doc => ({
  id: doc.id,
  title: doc.title,
  description: doc.description,
  originalName: doc.originalName,
  fileSize: doc.fileSize,
  mimeType: doc.mimeType,
  status: doc.status,
  tags: doc.tags,
  isPublic: doc.isPublic, // NEW
  isOwner: doc.userId === userId, // NEW: Indicate ownership
  ownerId: doc.isPublic ? doc.userId : undefined, // NEW: Show owner for public docs
  vectorCount: doc.vectorCount,
  embeddingModel: doc.embeddingModel,
  linkedChatbots: doc.chatbotDocuments.map(cd => ({
    chatbotId: cd.chatbot.id,
    chatbotTitle: cd.chatbot.title,
    isActive: cd.isActive,
    priority: cd.priority,
    linkedAt: cd.createdAt,
  })),
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
}));
```

---

### Phase 4: Get Single Document - Allow Public Access

#### 4.1 Update `getDocument()` Method
**File**: `src/modules/library/controllers/libraryController.js`

**Current Code** (line 255-259):
```javascript
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    userId,
  },
});
```

**Updated Code**:
```javascript
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    OR: [
      { userId }, // User owns it
      { isPublic: true, status: 'COMPLETED' } // Or it's public
    ]
  },
});
```

**Add Ownership Check** (after document fetch):
```javascript
if (!document) {
  return res.status(HTTP_STATUS.NOT_FOUND).json(
    createErrorResponse('Document not found', 'DOCUMENT_NOT_FOUND')
  );
}

const isOwner = document.userId === userId;
const canDownload = isOwner; // Only owners can download

// Generate signed URL only for owners
let downloadUrl = null;
if (canDownload) {
  try {
    downloadUrl = await supabaseManager.getSignedUrl(document.storageKey, 3600);
  } catch (error) {
    logger.warn(`Could not generate signed URL for document ${documentId}:`, error.message);
  }
}
```

**Response Update**:
```javascript
const formattedDocument = {
  id: document.id,
  title: document.title,
  description: document.description,
  originalName: document.originalName,
  fileSize: document.fileSize,
  mimeType: document.mimeType,
  status: document.status,
  tags: document.tags,
  isPublic: document.isPublic, // NEW
  isOwner: isOwner, // NEW
  ownerId: document.isPublic ? document.userId : undefined, // NEW
  vectorCount: document.vectorCount,
  embeddingModel: document.embeddingModel,
  downloadUrl: canDownload ? downloadUrl : null, // Only for owners
  linkedChatbots: document.chatbotDocuments.map(cd => ({
    chatbotId: cd.chatbot.id,
    chatbotTitle: cd.chatbot.title,
    agentName: cd.chatbot.agentName,
    isActive: cd.isActive,
    priority: cd.priority,
    linkedAt: cd.createdAt,
  })),
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
};
```

---

### Phase 5: Link Documents - Allow Public Documents

#### 5.1 Update `linkDocuments()` Method
**File**: `src/modules/library/controllers/knowledgeBaseController.js`

**Current Code** (line 43-50):
```javascript
// Verify all documents exist and belong to user
const documents = await prismaManager.prisma.document.findMany({
  where: {
    id: { in: documentIds },
    userId,
    status: 'COMPLETED', // Only allow linking processed documents
  },
});
```

**Updated Code**:
```javascript
// Verify all documents exist and are accessible
// Documents must be: owned by user OR public and completed
const documents = await prismaManager.prisma.document.findMany({
  where: {
    id: { in: documentIds },
    status: 'COMPLETED', // Only allow linking processed documents
    OR: [
      { userId }, // User owns it
      { isPublic: true } // Or it's public
    ]
  },
});
```

**Update Error Message** (line 52-61):
```javascript
if (documents.length !== documentIds.length) {
  const foundIds = documents.map(d => d.id);
  const missingIds = documentIds.filter(id => !foundIds.includes(id));
  return res.status(HTTP_STATUS.BAD_REQUEST).json(
    createErrorResponse(
      `Some documents not found, not processed, or not accessible: ${missingIds.join(', ')}`,
      'DOCUMENTS_NOT_FOUND'
    )
  );
}
```

**Add Ownership Info to Response** (line 110-117):
```javascript
linkedDocuments: newLinks.map(link => ({
  linkId: link.id,
  documentId: link.documentId,
  document: {
    ...link.document,
    isPublic: link.document.isPublic || undefined, // Include if public
    isOwner: link.document.userId === userId || undefined, // Include if owner
  },
  priority: link.priority,
  isActive: link.isActive,
  linkedAt: link.createdAt,
})),
```

---

### Phase 6: Update Document - Ownership Check

#### 6.1 Update `updateDocument()` Method
**File**: `src/modules/library/controllers/libraryController.js`

**Current Code** (line 331-339):
```javascript
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    userId,
  },
});
```

**Updated Code**:
```javascript
// Only owners can update documents
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    userId, // Must be owner to update
  },
});

if (!document) {
  return res.status(HTTP_STATUS.NOT_FOUND).json(
    createErrorResponse('Document not found or you do not have permission to update it', 'DOCUMENT_NOT_FOUND')
  );
}
```

**Allow Updating `isPublic`** (line 340-360):
```javascript
const updateData = {};

if (title !== undefined) updateData.title = title;
if (description !== undefined) updateData.description = description;
if (tags !== undefined) {
  try {
    updateData.tags = typeof tags === 'string' ? JSON.parse(tags) : tags;
  } catch (e) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json(
      createErrorResponse('Invalid tags format', 'INVALID_TAGS')
    );
  }
}

// NEW: Allow updating isPublic status
if (isPublic !== undefined) {
  const isPublicBool = isPublic === true || isPublic === 'true' || isPublic === '1';
  updateData.isPublic = isPublicBool;
}
```

---

### Phase 7: Delete Document - Ownership Check

#### 7.1 Update `deleteDocument()` Method
**File**: `src/modules/library/controllers/libraryController.js`

**Current Code** (line 378-385):
```javascript
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    userId,
  },
});
```

**Updated Code**:
```javascript
// Only owners can delete documents
const document = await prismaManager.prisma.document.findFirst({
  where: {
    id: documentId,
    userId, // Must be owner to delete
  },
});

if (!document) {
  return res.status(HTTP_STATUS.NOT_FOUND).json(
    createErrorResponse('Document not found or you do not have permission to delete it', 'DOCUMENT_NOT_FOUND')
  );
}

// Check if document is linked to any chatbots (warn user)
const linkCount = await prismaManager.prisma.chatbotDocument.count({
  where: { documentId },
});

if (linkCount > 0) {
  logger.warn(`Deleting document ${documentId} that is linked to ${linkCount} chatbot(s)`);
  // Note: Cascade delete will handle ChatbotDocument records
}
```

---

### Phase 8: New Endpoint - Browse Public Documents (Optional)

#### 8.1 Add Browse Endpoint
**File**: `src/modules/library/routes/libraryRoutes.js`

**Add Route**:
```javascript
/**
 * Browse public documents
 * GET /api/v1/library/documents/public
 */
router.get('/documents/public',
  libraryController.browsePublicDocuments
);
```

#### 8.2 Add Controller Method
**File**: `src/modules/library/controllers/libraryController.js`

**New Method**:
```javascript
/**
 * Browse public documents from all users
 * GET /api/v1/library/documents/public
 */
async browsePublicDocuments(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    const { 
      page = 1, 
      limit = 20, 
      search, 
      tags,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const take = parseInt(limit);

    // Build where clause - only public, completed documents
    const where = {
      isPublic: true,
      status: 'COMPLETED',
    };

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { originalName: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (tags) {
      const tagArray = Array.isArray(tags) ? tags : [tags];
      where.tags = {
        hasSome: tagArray,
      };
    }

    // Get public documents with pagination
    const [documents, totalCount] = await Promise.all([
      prismaManager.prisma.document.findMany({
        where,
        skip,
        take,
        orderBy: { [sortBy]: sortOrder },
        include: {
          chatbotDocuments: {
            select: {
              chatbot: {
                select: { id: true, title: true }
              }
            }
          }
        }
      }),
      prismaManager.prisma.document.count({ where }),
    ]);

    // Format response
    const formattedDocuments = documents.map(doc => ({
      id: doc.id,
      title: doc.title,
      description: doc.description,
      originalName: doc.originalName,
      fileSize: doc.fileSize,
      mimeType: doc.mimeType,
      tags: doc.tags,
      vectorCount: doc.vectorCount,
      embeddingModel: doc.embeddingModel,
      isOwner: doc.userId === userId, // Indicate if current user owns it
      ownerId: doc.userId, // Show owner ID
      linkedChatbotsCount: doc.chatbotDocuments.length,
      createdAt: doc.createdAt,
    }));

    return res.status(HTTP_STATUS.OK).json(
      createApiResponse({
        documents: formattedDocuments,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          pages: Math.ceil(totalCount / parseInt(limit)),
        },
      }, 'Public documents retrieved successfully')
    );

  } catch (error) {
    logger.error('Error in browsePublicDocuments:', error);
    return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
      createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'BROWSE_PUBLIC_DOCUMENTS_ERROR')
    );
  }
}
```

---

## Implementation Checklist

### Database & Migration
- [ ] Add `isPublic` field to `Document` model in `prisma/schema.prisma`
- [ ] Add index on `[isPublic, status]` for query optimization
- [ ] Create and run migration: `npx prisma migrate dev --name add_is_public_to_documents`
- [ ] Verify migration on production database

### Upload Endpoint
- [ ] Update `uploadDocuments()` to accept `isPublic` parameter
- [ ] Validate `isPublic` as boolean
- [ ] Store `isPublic` in document creation
- [ ] Include `isPublic` in response

### Get Documents Endpoint
- [ ] Update `getDocuments()` to include public documents
- [ ] Add `includePublic` query parameter (default: true)
- [ ] Update where clause with OR condition
- [ ] Add `isOwner` and `ownerId` to response
- [ ] Test filtering logic

### Get Single Document
- [ ] Update `getDocument()` to allow public document access
- [ ] Add ownership check for download URL
- [ ] Include ownership info in response
- [ ] Only owners can download files

### Link Documents
- [ ] Update `linkDocuments()` to allow linking public documents
- [ ] Update where clause to include public documents
- [ ] Update error messages
- [ ] Include ownership info in response

### Update Document
- [ ] Ensure only owners can update
- [ ] Allow updating `isPublic` status
- [ ] Validate ownership before update

### Delete Document
- [ ] Ensure only owners can delete
- [ ] Add warning if document is linked to chatbots
- [ ] Test cascade delete behavior

### Optional: Browse Public Documents
- [ ] Add new route `/api/v1/library/documents/public`
- [ ] Implement `browsePublicDocuments()` method
- [ ] Add search and filtering
- [ ] Include ownership indicators

### Testing
- [ ] Test uploading document with `isPublic: true`
- [ ] Test uploading document with `isPublic: false` (default)
- [ ] Test user can see their own documents
- [ ] Test user can see public documents from others
- [ ] Test user cannot see private documents from others
- [ ] Test linking own document to chatbot
- [ ] Test linking public document from another user to chatbot
- [ ] Test cannot link private document from another user
- [ ] Test updating `isPublic` status
- [ ] Test only owner can update/delete
- [ ] Test download URL only available to owner
- [ ] Test browse public documents endpoint (if implemented)

### Documentation
- [ ] Update API documentation (Swagger/OpenAPI)
- [ ] Update `KNOWLEDGE_BASE_FLOW.md`
- [ ] Add examples for public document sharing
- [ ] Document security considerations

---

## Security Considerations

### Access Control Rules

1. **View Documents**:
   - ✅ Users can view their own documents (public or private)
   - ✅ Users can view public documents from other users
   - ❌ Users cannot view private documents from other users

2. **Link Documents**:
   - ✅ Users can link their own documents (public or private)
   - ✅ Users can link public documents from other users
   - ❌ Users cannot link private documents from other users

3. **Modify Documents**:
   - ✅ Only owners can update documents
   - ✅ Only owners can delete documents
   - ✅ Only owners can change `isPublic` status

4. **Download Documents**:
   - ✅ Only owners can download files (get signed URLs)
   - ❌ Public document viewers cannot download

### Privacy Considerations

1. **Owner Information**: 
   - Show `ownerId` only for public documents
   - Consider privacy implications

2. **Usage Tracking**:
   - Consider tracking who links public documents
   - May want analytics on public document usage

3. **Content Moderation**:
   - Consider moderation for public documents
   - May need reporting/flagging mechanism

---

## API Changes Summary

### New Request Parameters

**Upload Document** (`POST /api/v1/library/documents/upload`):
```json
{
  "title": "Document Title",
  "description": "Description",
  "tags": ["tag1", "tag2"],
  "isPublic": true  // NEW: Boolean, default: false
}
```

**Get Documents** (`GET /api/v1/library/documents`):
```
?includePublic=true  // NEW: Include public documents (default: true)
```

### New Response Fields

**Document Object**:
```json
{
  "id": "doc_123...",
  "title": "Document Title",
  "isPublic": true,        // NEW
  "isOwner": false,        // NEW: true if current user owns it
  "ownerId": "user_456..." // NEW: Only for public documents
}
```

### New Endpoints (Optional)

**Browse Public Documents**:
```
GET /api/v1/library/documents/public
```

---

## Migration Strategy

### Step 1: Database Migration
```bash
# Development
npx prisma migrate dev --name add_is_public_to_documents

# Production
npx prisma migrate deploy
```

### Step 2: Code Deployment
1. Deploy updated code
2. All existing documents remain private (`isPublic = false`)
3. New uploads can specify `isPublic`

### Step 3: Gradual Rollout
1. Test with a few documents
2. Monitor performance (new index)
3. Monitor usage patterns
4. Gather user feedback

---

## Performance Considerations

### Database Indexes
- ✅ New index on `[isPublic, status]` optimizes public document queries
- ✅ Existing indexes on `userId` and `status` still useful

### Query Optimization
- Public document queries use `OR` condition - ensure indexes are used
- Consider separate queries if performance degrades:
  ```javascript
  const [ownDocs, publicDocs] = await Promise.all([
    prisma.document.findMany({ where: { userId } }),
    prisma.document.findMany({ where: { isPublic: true, status: 'COMPLETED', userId: { not: userId } } })
  ]);
  ```

---

## Future Enhancements

1. **Document Sharing Levels**:
   - `PRIVATE` (default)
   - `PUBLIC` (all users)
   - `SHARED` (specific users/groups)

2. **Usage Analytics**:
   - Track how many chatbots use each public document
   - Track views/downloads of public documents

3. **Document Ratings/Reviews**:
   - Allow users to rate public documents
   - Help users discover quality documents

4. **Categories/Topics**:
   - Organize public documents by category
   - Better discovery mechanism

5. **Document Versioning**:
   - Track document versions
   - Notify users when public documents are updated

