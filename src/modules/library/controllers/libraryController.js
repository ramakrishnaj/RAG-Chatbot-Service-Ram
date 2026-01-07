/**
 * Document Library Controller
 * Handles user's shared document library management
 */

const { v4: uuidv4 } = require('uuid');
const supabaseManager = require('../../../config/supabase');
const queueManager = require('../../../config/queue');
const prismaManager = require('../../../config/prisma');
const langchainManager = require('../../../config/langchain');
const logger = require('../../../utils/logger');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');

class LibraryController {
  /**
   * Upload documents to user's library
   * POST /api/v1/library/documents/upload
   */
  async uploadDocuments(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const files = req.files;
      const { title, description, tags, isPublic = false } = req.body;
      
      // Validate isPublic is boolean
      const isPublicBool = isPublic === true || isPublic === 'true' || isPublic === '1';

      if (!files || files.length === 0) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('No files uploaded', 'NO_FILES_UPLOADED')
        );
      }

      const uploadedDocuments = [];

      // Process each uploaded file
      for (const file of files) {
        let uploadResult = null;
        try {
          // Upload file to Supabase Storage
          uploadResult = await supabaseManager.uploadFile(
            file.buffer,
            file.originalname,
            userId,
            {
              mimeType: file.mimetype,
              uploadType: 'library',
            }
          );

          // Parse tags if provided
          let parsedTags = [];
          if (tags) {
            try {
              parsedTags = typeof tags === 'string' ? JSON.parse(tags) : tags;
            } catch (e) {
              parsedTags = [];
            }
          }

          // Create document record in database
          const document = await prismaManager.prisma.document.create({
            data: {
              id: uuidv4(),
              userId,
              isPublic: isPublicBool,
              title: title || file.originalname.replace(/\.[^/.]+$/, ""), // Remove extension for title
              description: description || null,
              filename: uploadResult.key.split('/').pop(), // Required field from schema
              originalName: file.originalname,
              fileName: uploadResult.key.split('/').pop(),
              size: uploadResult.size, // Required field from schema
              fileSize: uploadResult.size,
              mimeType: file.mimetype,
              storageKey: uploadResult.key,
              storageBucket: uploadResult.bucket,
              storageUrl: uploadResult.publicUrl,
              storagePath: uploadResult.key, // Required field from schema
              status: 'UPLOADED',
              tags: parsedTags,
              processingMetadata: {
                uploadedAt: new Date().toISOString(),
                uploadedBy: userId,
                supabasePath: uploadResult.path,
              },
            },
          });

          // Queue document for processing (embeddings generation)
          await queueManager.addDocumentProcessingJob({
            documentId: document.id,
            userId,
            storageKey: uploadResult.key,
            originalName: file.originalname,
            fileSize: uploadResult.size,
            isLibraryDocument: true, // Flag to indicate this is a library document
          });

          uploadedDocuments.push({
            id: document.id,
            title: document.title,
            originalName: document.originalName,
            fileSize: document.fileSize,
            status: document.status,
            isPublic: document.isPublic,
            storageUrl: document.storageUrl,
            tags: document.tags,
            uploadedAt: document.createdAt,
          });

          logger.info(`Library document uploaded and queued: ${document.id}`);

        } catch (error) {
          logger.error(`Error uploading file ${file.originalname}:`, error);
          
          // Try to clean up Supabase file if database operation failed
          try {
            if (uploadResult && uploadResult.key) {
              await supabaseManager.deleteFile(uploadResult.key);
            }
          } catch (cleanupError) {
            logger.error('Error cleaning up Supabase file:', cleanupError);
          }

          throw error;
        }
      }

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse(
          { documents: uploadedDocuments },
          `${uploadedDocuments.length} document(s) uploaded successfully`
        )
      );

    } catch (error) {
      logger.error('Error in uploadDocuments:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'UPLOAD_ERROR')
      );
    }
  }

  /**
   * Get user's document library
   * GET /api/v1/library/documents
   */
  async getDocuments(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { 
        page = 1, 
        limit = 20, 
        search, 
        status, 
        tags,
        includePublic = true, // Include public documents from other users
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const take = parseInt(limit);

      logger.info('Listing documents', { 
        userId, 
        isAdmin,
        includePublic,
        page,
        limit 
      });

      // Build base where clause
      // Admins can see all documents, regular users see: their own documents OR public documents from others
      let baseFilter;
      if (isAdmin) {
        // Admin can see all documents from all users
        baseFilter = {};
      } else if (includePublic === 'false' || includePublic === false) {
        // Only user's own documents
        baseFilter = { userId };
      } else {
        // User's documents + public documents from others
        baseFilter = {
          OR: [
            { userId }, // User's own documents (public or private)
            { 
              isPublic: true, 
              status: 'COMPLETED', // Only show completed public documents
              userId: { not: userId } // Exclude user's own (already in first condition)
            }
          ]
        };
      }

      // Build additional filters
      const additionalFilters = {};

      // Search filter - searches in title, filename, or description
      if (search) {
        additionalFilters.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { originalName: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
      }

      // Status filter
      if (status) {
        additionalFilters.status = status;
      }

      // Tags filter
      if (tags) {
        const tagArray = Array.isArray(tags) ? tags : [tags];
        // Use Prisma's JSON filtering - check if any of the provided tags exist in the document's tags array
        additionalFilters.tags = {
          hasSome: tagArray,
        };
      }

      // Combine base filter with additional filters using AND
      // This ensures all conditions must be met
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

      // Get documents with pagination
      const [documents, totalCount] = await Promise.all([
        prismaManager.prisma.document.findMany({
          where,
          skip,
          take,
          orderBy: { [sortBy]: sortOrder },
          include: {
            chatbotDocuments: {
              include: {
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
        status: doc.status,
        tags: doc.tags,
        isPublic: doc.isPublic,
        userId: doc.userId, // Document owner's user ID
        isOwner: doc.userId === userId,
        ownerId: doc.isPublic ? doc.userId : undefined, // Show owner for public docs (deprecated, use userId instead)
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

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({
          documents: formattedDocuments,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: totalCount,
            pages: Math.ceil(totalCount / parseInt(limit)),
          },
        }, 'Documents retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getDocuments:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'GET_DOCUMENTS_ERROR')
      );
    }
  }

  /**
   * Get specific document details
   * GET /api/v1/library/documents/:documentId
   */
  async getDocument(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentId } = req.params;

      logger.info('Getting document details', { 
        userId, 
        isAdmin,
        documentId 
      });

      // Build where clause - admins can access any document, regular users can access their own or public ones
      let where = { id: documentId };
      if (!isAdmin) {
        where.OR = [
          { userId }, // User owns it
          { isPublic: true, status: 'COMPLETED' } // Or it's public
        ];
      }

      const document = await prismaManager.prisma.document.findFirst({
        where,
        include: {
          chatbotDocuments: {
            include: {
              chatbot: {
                select: { id: true, title: true, agentName: true }
              }
            }
          }
        }
      });

      if (!document) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Document not found', 'DOCUMENT_NOT_FOUND')
        );
      }

      const isOwner = document.userId === userId;
      const canDownload = isOwner || isAdmin; // Owners and admins can download

      // Generate signed URL for download only for owners
      let downloadUrl = null;
      if (canDownload) {
        try {
          downloadUrl = await supabaseManager.getSignedUrl(document.storageKey, 3600);
        } catch (error) {
          logger.warn(`Could not generate signed URL for document ${documentId}:`, error.message);
        }
      }

      const formattedDocument = {
        id: document.id,
        title: document.title,
        description: document.description,
        originalName: document.originalName,
        fileName: document.fileName,
        fileSize: document.fileSize,
        mimeType: document.mimeType,
        status: document.status,
        tags: document.tags,
        isPublic: document.isPublic,
        userId: document.userId, // Document owner's user ID
        ownerId: document.userId, // Alias for consistency
        isOwner: isOwner,
        vectorCount: document.vectorCount,
        embeddingModel: document.embeddingModel,
        processingMetadata: document.processingMetadata,
        documentMetadata: document.documentMetadata,
        downloadUrl: canDownload ? downloadUrl : null, // Only for owners
        linkedChatbots: document.chatbotDocuments.map(cd => ({
          chatbotId: cd.chatbot.id,
          chatbotTitle: cd.chatbot.title,
          chatbotAgentName: cd.chatbot.agentName,
          isActive: cd.isActive,
          priority: cd.priority,
          config: cd.config,
          linkedAt: cd.createdAt,
        })),
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
      };

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({ document: formattedDocument }, 'Document retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getDocument:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'GET_DOCUMENT_ERROR')
      );
    }
  }

  /**
   * Update document details
   * PUT /api/v1/library/documents/:documentId
   */
  async updateDocument(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentId } = req.params;
      const { title, description, tags, isPublic } = req.body;

      logger.info('Updating document', { 
        userId, 
        isAdmin,
        documentId 
      });

      // Build where clause - admins can update any document, regular users can only update their own
      let where = { id: documentId };
      if (!isAdmin) {
        where.userId = userId; // Must be owner to update
      }

      const existingDocument = await prismaManager.prisma.document.findFirst({
        where,
      });

      if (!existingDocument) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin 
              ? 'Document not found' 
              : 'Document not found or you do not have permission to update it', 
            'DOCUMENT_NOT_FOUND'
          )
        );
      }

      // Build update data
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
      
      // Allow updating isPublic status
      if (isPublic !== undefined) {
        const isPublicBool = isPublic === true || isPublic === 'true' || isPublic === '1';
        updateData.isPublic = isPublicBool;
      }

      // Update document
      const updatedDocument = await prismaManager.prisma.document.update({
        where: { id: documentId },
        data: updateData,
      });

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({ document: updatedDocument }, 'Document updated successfully')
      );

    } catch (error) {
      logger.error('Error in updateDocument:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'UPDATE_DOCUMENT_ERROR')
      );
    }
  }

  /**
   * Delete document from library
   * DELETE /api/v1/library/documents/:documentId
   */
  async deleteDocument(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentId } = req.params;

      logger.info('Deleting document', { 
        userId, 
        isAdmin,
        documentId 
      });

      // Build where clause - admins can delete any document, regular users can only delete their own
      let where = { id: documentId };
      if (!isAdmin) {
        where.userId = userId; // Must be owner to delete
      }

      const document = await prismaManager.prisma.document.findFirst({
        where,
        include: {
          chatbotDocuments: true,
        },
      });

      if (!document) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin 
              ? 'Document not found' 
              : 'Document not found or you do not have permission to delete it', 
            'DOCUMENT_NOT_FOUND'
          )
        );
      }

      // Check if document is linked to any chatbots (warn but allow deletion)
      if (document.chatbotDocuments.length > 0) {
        const linkCount = document.chatbotDocuments.length;
        logger.warn(`Deleting document ${documentId} that is linked to ${linkCount} chatbot(s). Cascade delete will handle ChatbotDocument records.`);
        // Note: Cascade delete will handle ChatbotDocument records automatically
      }

      // Delete from Supabase Storage
      try {
        await supabaseManager.deleteFile(document.storageKey);
        logger.info(`Deleted Supabase file: ${document.storageKey}`);
      } catch (error) {
        logger.warn(`Could not delete Supabase file ${document.storageKey}:`, error.message);
        // Continue with database deletion even if Supabase deletion fails
      }

      // Delete vectors from Pinecone
      try {
        // The namespace in Pinecone is actually "chatbot_doc_{documentId}" due to getVectorStore logic
        const namespace = `chatbot_doc_${documentId}`;
        await langchainManager.deleteNamespace(namespace);
        logger.info(`Deleted Pinecone vectors for document: ${documentId}`);
      } catch (error) {
        logger.warn(`Could not delete Pinecone vectors for document ${documentId}:`, error.message);
        // Continue with database deletion even if Pinecone deletion fails
      }

      // Delete from database
      await prismaManager.prisma.document.delete({
        where: { id: documentId },
      });

      logger.info(`Document deleted: ${documentId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({ documentId }, 'Document deleted successfully')
      );

    } catch (error) {
      logger.error('Error in deleteDocument:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'DELETE_DOCUMENT_ERROR')
      );
    }
  }

  /**
   * Reprocess document (regenerate embeddings)
   * POST /api/v1/library/documents/:documentId/reprocess
   */
  async reprocessDocument(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentId } = req.params;

      logger.info('Reprocessing document', { 
        userId, 
        isAdmin,
        documentId 
      });

      // Build where clause - admins can reprocess any document, regular users can only reprocess their own
      let where = { id: documentId };
      if (!isAdmin) {
        where.userId = userId; // Must be owner to reprocess
      }

      // Verify document exists (and belongs to user if not admin)
      const document = await prismaManager.prisma.document.findFirst({
        where,
      });

      if (!document) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Document not found', 'DOCUMENT_NOT_FOUND')
        );
      }

      // Update status to processing
      await prismaManager.prisma.document.update({
        where: { id: documentId },
        data: {
          status: 'PROCESSING',
          processingMetadata: {
            ...document.processingMetadata,
            reprocessedAt: new Date().toISOString(),
            reprocessedBy: userId,
          },
        },
      });

      // Queue for reprocessing
      await queueManager.addDocumentProcessingJob({
        documentId: document.id,
        userId,
        storageKey: document.storageKey,
        originalName: document.originalName,
        fileSize: document.fileSize,
        isReprocessing: true,
        isLibraryDocument: true,
      });

      logger.info(`Document queued for reprocessing: ${documentId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse(
          { documentId, status: 'PROCESSING' },
          'Document queued for reprocessing'
        )
      );

    } catch (error) {
      logger.error('Error in reprocessDocument:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'REPROCESS_ERROR')
      );
    }
  }

  /**
   * Browse public documents from all users
   * GET /api/v1/library/documents/public
   */
  async browsePublicDocuments(req, res) {
    try {
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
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
        userId: doc.userId, // Document owner's user ID
        ownerId: doc.userId, // Alias for consistency
        isOwner: doc.userId === userId, // Indicate if current user owns it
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
}

module.exports = new LibraryController();
