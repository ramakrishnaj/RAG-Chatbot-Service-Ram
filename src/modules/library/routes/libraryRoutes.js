/**
 * Document Library Routes
 * API routes for user's shared document library
 */

const express = require('express');
const libraryController = require('../controllers/libraryController');
const { validateApiKey } = require('../../../gateway/middleware/apiKeyValidator');
const supabaseManager = require('../../../config/supabase');

const router = express.Router();

// Apply API key validation to all routes
router.use(validateApiKey);

/**
 * @swagger
 * tags:
 *   name: Document Library
 *   description: User's shared document library management
 */

/**
 * Upload documents to library
 * POST /api/v1/library/documents/upload
 */
router.post('/documents/upload',
  (req, res, next) => {
    // Create Supabase upload middleware
    const upload = supabaseManager.createUploadMiddleware();
    
    // Handle multiple files (max 10 for library)
    upload.array('documents', 10)(req, res, (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'File size too large. Maximum size is 10MB per file.',
            code: 'FILE_TOO_LARGE',
            timestamp: new Date().toISOString(),
          });
        }
        
        if (err.code === 'LIMIT_FILE_COUNT') {
          return res.status(400).json({
            success: false,
            message: 'Too many files. Maximum 10 files per upload.',
            code: 'TOO_MANY_FILES',
            timestamp: new Date().toISOString(),
          });
        }

        if (err.message === 'Only PDF, TXT, DOC, and DOCX files are allowed') {
          return res.status(400).json({
            success: false,
            message: 'Only PDF, TXT, DOC, and DOCX files are allowed.',
            code: 'INVALID_FILE_TYPE',
            timestamp: new Date().toISOString(),
          });
        }

        return res.status(400).json({
          success: false,
          message: err.message || 'File upload error',
          code: 'UPLOAD_ERROR',
          timestamp: new Date().toISOString(),
        });
      }
      
      next();
    });
  },
  libraryController.uploadDocuments
);

/**
 * Get user's document library
 * GET /api/v1/library/documents
 */
router.get('/documents',
  libraryController.getDocuments
);

/**
 * Browse public documents from all users
 * GET /api/v1/library/documents/public
 */
router.get('/documents/public',
  libraryController.browsePublicDocuments
);

/**
 * Get specific document details
 * GET /api/v1/library/documents/:documentId
 */
router.get('/documents/:documentId',
  libraryController.getDocument
);

/**
 * Update document details
 * PUT /api/v1/library/documents/:documentId
 */
router.put('/documents/:documentId',
  libraryController.updateDocument
);

/**
 * Delete document from library
 * DELETE /api/v1/library/documents/:documentId
 */
router.delete('/documents/:documentId',
  libraryController.deleteDocument
);

/**
 * Reprocess document (regenerate embeddings)
 * POST /api/v1/library/documents/:documentId/reprocess
 */
router.post('/documents/:documentId/reprocess',
  libraryController.reprocessDocument
);

module.exports = router;
