/**
 * Knowledge Base Controller
 * Handles linking documents to chatbots for knowledge base
 */

const prismaManager = require('../../../config/prisma');
const langchainManager = require('../../../config/langchain');
const logger = require('../../../utils/logger');
const { HTTP_STATUS, MESSAGES } = require('../../../utils/constants');
const { createApiResponse, createErrorResponse } = require('../../../utils/helpers');

class KnowledgeBaseController {
  /**
   * Link documents to chatbot's knowledge base
   * POST /api/v1/chatbots/:chatbotId/knowledge-base/link
   */
  async linkDocuments(req, res) {
    try {
      const { chatbotId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentIds, priority = 1, config = {} } = req.body;

      logger.info('Linking documents to chatbot', { 
        userId, 
        isAdmin,
        chatbotId,
        documentIds 
      });

      if (!documentIds || !Array.isArray(documentIds) || documentIds.length === 0) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Document IDs array is required', 'MISSING_DOCUMENT_IDS')
        );
      }

      // Build chatbot where clause - admins can link to any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Build document where clause
      // Admins can link any document, regular users can link: their own documents OR public documents
      let documentWhere = {
        id: { in: documentIds },
        status: 'COMPLETED', // Only allow linking processed documents
      };

      if (!isAdmin) {
        documentWhere.OR = [
          { userId }, // User owns it
          { isPublic: true } // Or it's public
        ];
      }

      // Verify all documents exist and are accessible
      const documents = await prismaManager.prisma.document.findMany({
        where: documentWhere,
      });

      if (documents.length !== documentIds.length) {
        const foundIds = documents.map(d => d.id);
        const missingIds = documentIds.filter(id => !foundIds.includes(id));
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(
            isAdmin
              ? `Some documents not found or not processed: ${missingIds.join(', ')}`
              : `Some documents not found, not processed, or not accessible: ${missingIds.join(', ')}`,
            'DOCUMENTS_NOT_FOUND'
          )
        );
      }

      // Check for existing links
      const existingLinks = await prismaManager.prisma.chatbotDocument.findMany({
        where: {
          chatbotId,
          documentId: { in: documentIds },
        },
      });

      const existingDocumentIds = existingLinks.map(link => link.documentId);
      const newDocumentIds = documentIds.filter(id => !existingDocumentIds.includes(id));

      if (newDocumentIds.length === 0) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('All documents are already linked to this chatbot', 'ALREADY_LINKED')
        );
      }

      // Create new links
      const newLinks = await Promise.all(
        newDocumentIds.map(documentId =>
          prismaManager.prisma.chatbotDocument.create({
            data: {
              chatbotId,
              documentId,
              addedBy: userId,
              priority: parseInt(priority),
              config,
            },
            include: {
              document: {
                select: {
                  id: true,
                  title: true,
                  originalName: true,
                  fileSize: true,
                  vectorCount: true,
                  isPublic: true,
                  userId: true,
                }
              }
            }
          })
        )
      );

      logger.info(`Linked ${newLinks.length} documents to chatbot ${chatbotId}`);

      return res.status(HTTP_STATUS.CREATED).json(
        createApiResponse({
          linkedDocuments: newLinks.map(link => ({
            linkId: link.id,
            documentId: link.documentId,
            document: {
              ...link.document,
              userId: link.document.userId, // Document owner's user ID
              ownerId: link.document.userId, // Alias for consistency
              isOwner: link.document.userId === userId,
            },
            priority: link.priority,
            isActive: link.isActive,
            linkedAt: link.createdAt,
          })),
          skippedDocuments: existingDocumentIds,
        }, `${newLinks.length} document(s) linked to chatbot successfully`)
      );

    } catch (error) {
      logger.error('Error in linkDocuments:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'LINK_DOCUMENTS_ERROR')
      );
    }
  }

  /**
   * Get chatbot's linked documents
   * GET /api/v1/chatbots/:chatbotId/knowledge-base
   */
  async getChatbotKnowledgeBase(req, res) {
    try {
      const { chatbotId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { includeInactive = false } = req.query;

      logger.info('Getting chatbot knowledge base', { 
        userId, 
        isAdmin,
        chatbotId 
      });

      // Build chatbot where clause - admins can view any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Build where clause
      const where = { chatbotId };
      if (!includeInactive) {
        where.isActive = true;
      }

      // Get linked documents
      const linkedDocuments = await prismaManager.prisma.chatbotDocument.findMany({
        where,
        include: {
          document: {
            select: {
              id: true,
              userId: true,
              title: true,
              description: true,
              originalName: true,
              fileSize: true,
              mimeType: true,
              status: true,
              tags: true,
              vectorCount: true,
              embeddingModel: true,
              createdAt: true,
            }
          }
        },
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'desc' }
        ]
      });

      // Calculate statistics
      const stats = {
        totalDocuments: linkedDocuments.length,
        activeDocuments: linkedDocuments.filter(ld => ld.isActive).length,
        totalVectors: linkedDocuments.reduce((sum, ld) => sum + (ld.document.vectorCount || 0), 0),
        totalFileSize: linkedDocuments.reduce((sum, ld) => sum + ld.document.fileSize, 0),
        statusBreakdown: linkedDocuments.reduce((acc, ld) => {
          acc[ld.document.status] = (acc[ld.document.status] || 0) + 1;
          return acc;
        }, {}),
      };

      const formattedDocuments = linkedDocuments.map(link => ({
        linkId: link.id,
        documentId: link.documentId,
        document: {
          ...link.document,
          userId: link.document.userId, // Document owner's user ID
          ownerId: link.document.userId, // Alias for consistency
        },
        priority: link.priority,
        isActive: link.isActive,
        config: link.config,
        linkedAt: link.createdAt,
        addedBy: link.addedBy,
      }));

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({
          chatbotId,
          chatbotTitle: chatbot.title,
          documents: formattedDocuments,
          stats,
        }, 'Knowledge base retrieved successfully')
      );

    } catch (error) {
      logger.error('Error in getChatbotKnowledgeBase:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'GET_KNOWLEDGE_BASE_ERROR')
      );
    }
  }

  /**
   * Update document link settings
   * PUT /api/v1/chatbots/:chatbotId/knowledge-base/:linkId
   */
  async updateDocumentLink(req, res) {
    try {
      const { chatbotId, linkId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { priority, isActive, config } = req.body;

      logger.info('Updating document link', { 
        userId, 
        isAdmin,
        chatbotId,
        linkId 
      });

      // Build chatbot where clause - admins can update links for any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Verify link exists
      const existingLink = await prismaManager.prisma.chatbotDocument.findFirst({
        where: {
          id: linkId,
          chatbotId,
        },
        include: {
          document: {
            select: { id: true, title: true, originalName: true }
          }
        }
      });

      if (!existingLink) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Document link not found', 'LINK_NOT_FOUND')
        );
      }

      // Update link
      const updatedLink = await prismaManager.prisma.chatbotDocument.update({
        where: { id: linkId },
        data: {
          priority: priority !== undefined ? parseInt(priority) : existingLink.priority,
          isActive: isActive !== undefined ? isActive : existingLink.isActive,
          config: config !== undefined ? config : existingLink.config,
        },
        include: {
          document: {
            select: {
              id: true,
              userId: true,
              title: true,
              originalName: true,
              fileSize: true,
              vectorCount: true,
            }
          }
        }
      });

      logger.info(`Updated document link ${linkId} for chatbot ${chatbotId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({
          linkId: updatedLink.id,
          documentId: updatedLink.documentId,
          document: {
            ...updatedLink.document,
            userId: updatedLink.document.userId, // Document owner's user ID
            ownerId: updatedLink.document.userId, // Alias for consistency
          },
          priority: updatedLink.priority,
          isActive: updatedLink.isActive,
          config: updatedLink.config,
        }, 'Document link updated successfully')
      );

    } catch (error) {
      logger.error('Error in updateDocumentLink:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'UPDATE_LINK_ERROR')
      );
    }
  }

  /**
   * Unlink documents from chatbot
   * DELETE /api/v1/chatbots/:chatbotId/knowledge-base/unlink
   */
  async unlinkDocuments(req, res) {
    try {
      const { chatbotId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { documentIds, linkIds } = req.body;

      logger.info('Unlinking documents from chatbot', { 
        userId, 
        isAdmin,
        chatbotId,
        documentIds,
        linkIds 
      });

      if ((!documentIds || documentIds.length === 0) && (!linkIds || linkIds.length === 0)) {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Either documentIds or linkIds array is required', 'MISSING_IDS')
        );
      }

      // Build chatbot where clause - admins can unlink from any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Build where clause for deletion
      const where = { chatbotId };
      
      if (linkIds && linkIds.length > 0) {
        where.id = { in: linkIds };
      } else if (documentIds && documentIds.length > 0) {
        where.documentId = { in: documentIds };
      }

      // Get links to be deleted for logging
      const linksToDelete = await prismaManager.prisma.chatbotDocument.findMany({
        where,
        include: {
          document: {
            select: { 
              id: true, 
              title: true, 
              originalName: true,
              isPublic: true,
              userId: true,
            }
          }
        }
      });

      if (linksToDelete.length === 0) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('No matching document links found', 'LINKS_NOT_FOUND')
        );
      }

      // Delete the links
      const deleteResult = await prismaManager.prisma.chatbotDocument.deleteMany({
        where,
      });

      logger.info(`Unlinked ${deleteResult.count} documents from chatbot ${chatbotId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({
          unlinkedCount: deleteResult.count,
          unlinkedDocuments: linksToDelete.map(link => ({
            linkId: link.id,
            documentId: link.documentId,
            documentTitle: link.document.title,
            userId: link.document.userId, // Document owner's user ID
            ownerId: link.document.userId, // Alias for consistency
            isPublic: link.document.isPublic,
            isOwner: link.document.userId === userId,
          })),
        }, `${deleteResult.count} document(s) unlinked successfully`)
      );

    } catch (error) {
      logger.error('Error in unlinkDocuments:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'UNLINK_DOCUMENTS_ERROR')
      );
    }
  }

  /**
   * Unlink single document from chatbot
   * DELETE /api/v1/chatbots/:chatbotId/knowledge-base/:documentId
   */
  async unlinkSingleDocument(req, res) {
    try {
      const { chatbotId, documentId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;

      logger.info('Unlinking single document from chatbot', { 
        userId, 
        isAdmin,
        chatbotId,
        documentId 
      });

      // Build chatbot where clause - admins can unlink from any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Find and delete the link
      const link = await prismaManager.prisma.chatbotDocument.findFirst({
        where: {
          chatbotId,
          documentId,
        },
        include: {
          document: {
            select: {
              id: true,
              title: true,
              isPublic: true,
              userId: true,
            }
          }
        }
      });

      if (!link) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse('Document link not found', 'LINK_NOT_FOUND')
        );
      }

      // Delete the link
      await prismaManager.prisma.chatbotDocument.delete({
        where: {
          id: link.id,
        },
      });

      logger.info(`Unlinked document ${documentId} from chatbot ${chatbotId}`);

      return res.status(HTTP_STATUS.OK).json(
        createApiResponse({
          chatbotId,
          documentId,
          documentTitle: link.document.title,
          userId: link.document.userId, // Document owner's user ID
          ownerId: link.document.userId, // Alias for consistency
          isPublic: link.document.isPublic,
          isOwner: link.document.userId === userId,
          unlinkedAt: new Date().toISOString(),
        }, 'Document unlinked successfully')
      );

    } catch (error) {
      logger.error('Error in unlinkSingleDocument:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'UNLINK_DOCUMENT_ERROR')
      );
    }
  }

  /**
   * Search within chatbot's knowledge base
   * POST /api/v1/chatbots/:chatbotId/knowledge-base/search
   */
  async searchKnowledgeBase(req, res) {
    try {
      const { chatbotId } = req.params;
      const userId = req.user.id;
      const isAdmin = req.user.isAdmin || false;
      const { query, limit = 5, threshold = 0.7 } = req.body;

      logger.info('Searching knowledge base', { 
        userId, 
        isAdmin,
        chatbotId,
        queryLength: query?.length 
      });

      if (!query || typeof query !== 'string') {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('Search query is required', 'MISSING_QUERY')
        );
      }

      // Build chatbot where clause - admins can search any chatbot, regular users only their own
      let chatbotWhere = { id: chatbotId };
      if (!isAdmin) {
        chatbotWhere.userId = userId;
      }

      // Verify chatbot exists (and belongs to user if not admin)
      const chatbot = await prismaManager.prisma.chatbot.findFirst({
        where: chatbotWhere,
      });

      if (!chatbot) {
        return res.status(HTTP_STATUS.NOT_FOUND).json(
          createErrorResponse(
            isAdmin ? 'Chatbot not found' : 'Chatbot not found or you do not have permission',
            'CHATBOT_NOT_FOUND'
          )
        );
      }

      // Get active linked documents
      const linkedDocuments = await prismaManager.prisma.chatbotDocument.findMany({
        where: {
          chatbotId,
          isActive: true,
          document: {
            status: 'COMPLETED',
          },
        },
        include: {
          document: {
            select: {
              id: true,
              title: true,
              originalName: true,
              vectorCount: true,
            }
          }
        },
      });

      if (linkedDocuments.length === 0) {
        return res.status(HTTP_STATUS.OK).json(
          createApiResponse({
            results: [],
            searchQuery: query,
            totalDocuments: 0,
          }, 'No documents found in knowledge base')
        );
      }

      // Perform actual vector search with Pinecone
      try {
        // Get embeddings for the search query
        const embeddings = await langchainManager.getEmbeddings();
        const queryVector = await embeddings.embedQuery(query);

        // Search across all linked documents
        const searchResults = [];
        const searchLimit = parseInt(limit);
        const searchThreshold = parseFloat(threshold);

        for (const link of linkedDocuments) {
          try {
            // Get vector store for this document
            const vectorStore = await langchainManager.getVectorStore(`doc_${link.documentId}`);
            
            // Perform similarity search
            const results = await vectorStore.similaritySearchVectorWithScore(
              queryVector,
              searchLimit,
              {
                // Filter by document metadata if needed
                documentId: link.documentId,
              }
            );

            // Process results and add document context
            for (const [doc, score] of results) {
              if (score >= searchThreshold) {
                searchResults.push({
                  documentId: link.documentId,
                  documentTitle: link.document.title,
                  similarity: score,
                  content: doc.pageContent,
                  metadata: {
                    linkId: link.id,
                    priority: link.priority,
                    vectorCount: link.document.vectorCount,
                    chunkMetadata: doc.metadata,
                  },
                });
              }
            }
          } catch (docError) {
            logger.warn(`Error searching document ${link.documentId}:`, docError.message);
            // Continue with other documents even if one fails
          }
        }

        // Sort by similarity score (descending) and apply limit
        searchResults.sort((a, b) => b.similarity - a.similarity);
        const limitedResults = searchResults.slice(0, searchLimit);

        return res.status(HTTP_STATUS.OK).json(
          createApiResponse({
            results: limitedResults,
            searchQuery: query,
            totalDocuments: linkedDocuments.length,
            searchParams: {
              limit: searchLimit,
              threshold: searchThreshold,
            },
          }, `Found ${limitedResults.length} relevant results`)
        );

      } catch (searchError) {
        logger.error('Error performing vector search:', searchError);
        
        // Fallback to basic response if vector search fails
        return res.status(HTTP_STATUS.OK).json(
          createApiResponse({
            results: [],
            searchQuery: query,
            totalDocuments: linkedDocuments.length,
            searchParams: {
              limit: parseInt(limit),
              threshold: parseFloat(threshold),
            },
            error: 'Vector search temporarily unavailable',
          }, 'Search completed with limited results')
        );
      }

    } catch (error) {
      logger.error('Error in searchKnowledgeBase:', error);
      return res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(
        createErrorResponse(MESSAGES.INTERNAL_SERVER_ERROR, 'SEARCH_ERROR')
      );
    }
  }
}

module.exports = new KnowledgeBaseController();
