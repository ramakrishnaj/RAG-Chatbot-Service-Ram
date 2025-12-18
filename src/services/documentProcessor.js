/**
 * Document Processing Service
 * Handles PDF, TXT, DOC, and DOCX text extraction, chunking, and embedding generation
 */

const fs = require('fs');
const path = require('path');
const { Document } = require('@langchain/core/documents');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const { PDFLoader } = require('@langchain/community/document_loaders/fs/pdf');
const { DocxLoader } = require('@langchain/community/document_loaders/fs/docx');

// TextLoader is not available in the fs exports, let's create a simple one
class TextLoader {
  constructor(filePath) {
    this.filePath = filePath;
  }
  
  async load() {
    const fs = require('fs').promises;
    const content = await fs.readFile(this.filePath, 'utf8');
    return [{ pageContent: content, metadata: { source: this.filePath } }];
  }
}

const supabaseManager = require('../config/supabase');
const langchainManager = require('../config/langchain');
const prismaManager = require('../config/prisma');
const logger = require('../utils/logger');

class DocumentProcessor {
  constructor() {
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
      separators: ['\n\n', '\n', '. ', ' ', ''],
    });
  }

  /**
   * Process uploaded PDF document
   */
  async processDocument(jobData) {
    const { 
      documentId, 
      chatbotId, 
      userId, 
      s3Key, 
      storageKey, // For library documents using Supabase
      originalName, 
      fileSize,
      isLibraryDocument = false 
    } = jobData;

    try {
      logger.info(`Starting document processing for document ${documentId}`);

      // Update document status to processing
      await this.updateDocumentStatus(documentId, 'PROCESSING');

      // Step 1: Get document metadata to determine file type
      const document = await prismaManager.prisma.document.findUnique({
        where: { id: documentId },
        select: { mimeType: true, fileName: true }
      });

      if (!document) {
        throw new Error(`Document ${documentId} not found`);
      }

      // Step 2: Download file from Supabase Storage
      const fileKey = storageKey || s3Key; // Use storageKey for library documents, s3Key for legacy
      logger.info(`Downloading file from Supabase: ${fileKey}`);
      const fileData = await supabaseManager.downloadFile(fileKey);

      // Step 3: Extract text based on file type
      logger.info(`Extracting text from ${document.mimeType} file`);
      const extractedText = await this.extractTextFromFile(fileData.body, document.mimeType, document.fileName);

      if (!extractedText || extractedText.trim().length === 0) {
        throw new Error(`No text content found in ${document.mimeType} file`);
      }

      // Step 4: Split text into chunks
      logger.info('Splitting text into chunks');
      const textChunks = await this.textSplitter.splitText(extractedText);

      if (textChunks.length === 0) {
        throw new Error('No text chunks generated from document');
      }

      // Step 5: Create LangChain documents
      const documents = textChunks.map((chunk, index) => new Document({
        pageContent: chunk,
        metadata: {
          documentId,
          userId,
          source: originalName,
          storageKey: fileKey,
          chunkIndex: index,
          totalChunks: textChunks.length,
          fileSize,
          processedAt: new Date().toISOString(),
          isLibraryDocument,
          ...(chatbotId && { chatbotId }), // Only include chatbotId if provided (legacy documents)
        },
      }));

      // Step 6: Add documents to vector store (Pinecone)
      logger.info(`Adding ${documents.length} document chunks to vector store`);
      
      if (isLibraryDocument) {
        // For library documents, use documentId as namespace
        await langchainManager.addDocuments(`doc_${documentId}`, documents);
      } else {
        // Legacy: use chatbotId as namespace
        await langchainManager.addDocuments(chatbotId, documents);
      }

      // Step 7: Update document status and metadata
      await this.updateDocumentStatus(documentId, 'COMPLETED', {
        textLength: extractedText.length,
        chunkCount: textChunks.length,
        processedAt: new Date().toISOString(),
        vectorsCreated: documents.length,
        embeddingModel: 'text-embedding-ada-002', // OpenAI default
      });

      // Step 8: Update chatbot stats (only for legacy documents)
      if (chatbotId && !isLibraryDocument) {
        await this.updateChatbotStats(chatbotId);
      }

      logger.info(`Document processing completed for document ${documentId}`);

      return {
        success: true,
        documentId,
        textLength: extractedText.length,
        chunkCount: textChunks.length,
        vectorsCreated: documents.length,
      };

    } catch (error) {
      logger.error(`Document processing failed for document ${documentId}:`, error);

      // Update document status to failed
      await this.updateDocumentStatus(documentId, 'FAILED', {
        error: error.message,
        failedAt: new Date().toISOString(),
      });

      throw error;
    }
  }

  /**
   * Update document processing status
   */
  async updateDocumentStatus(documentId, status, metadata = {}) {
    try {
      const updateData = {
        status,
        processingMetadata: {
          ...metadata,
          updatedAt: new Date().toISOString(),
        },
      };

      // Add vector-related fields if provided
      if (metadata.vectorsCreated) {
        updateData.vectorCount = metadata.vectorsCreated;
      }
      if (metadata.embeddingModel) {
        updateData.embeddingModel = metadata.embeddingModel;
      }

      await prismaManager.prisma.document.update({
        where: { id: documentId },
        data: updateData,
      });

      logger.info(`Document ${documentId} status updated to ${status}`);

    } catch (error) {
      logger.error(`Error updating document status for ${documentId}:`, error);
      // Don't throw here to avoid breaking the main processing flow
    }
  }

  /**
   * Update chatbot statistics after document processing
   */
  async updateChatbotStats(chatbotId) {
    try {
      // Count total documents for this chatbot
      const documentCount = await prismaManager.prisma.document.count({
        where: {
          chatbotId,
          status: 'COMPLETED',
        },
      });

      // Get total chunks/vectors
      const documents = await prismaManager.prisma.document.findMany({
        where: {
          chatbotId,
          status: 'COMPLETED',
        },
        select: {
          processingMetadata: true,
        },
      });

      const totalVectors = documents.reduce((sum, doc) => {
        const metadata = doc.processingMetadata || {};
        return sum + (metadata.vectorsCreated || 0);
      }, 0);

      // Update chatbot stats
      await prismaManager.prisma.chatbot.update({
        where: { id: chatbotId },
        data: {
          stats: {
            ...{}, // Preserve existing stats
            knowledgeBase: {
              documentCount,
              totalVectors,
              lastUpdated: new Date().toISOString(),
            },
          },
        },
      });

      logger.info(`Updated stats for chatbot ${chatbotId}: ${documentCount} documents, ${totalVectors} vectors`);

    } catch (error) {
      logger.error(`Error updating chatbot stats for ${chatbotId}:`, error);
      // Don't throw here to avoid breaking the main processing flow
    }
  }

  /**
   * Delete document from vector store
   */
  async deleteDocumentFromVectorStore(chatbotId, documentId) {
    try {
      // Note: Pinecone doesn't have a direct way to delete by metadata
      // We would need to implement a custom solution or store vector IDs
      // For now, we'll log this as a TODO
      logger.warn(`TODO: Implement vector deletion for document ${documentId} in chatbot ${chatbotId}`);

      // Alternative: Clear entire chatbot namespace and re-add remaining documents
      // This is expensive but ensures consistency
      
      return true;

    } catch (error) {
      logger.error(`Error deleting document vectors for ${documentId}:`, error);
      throw error;
    }
  }

  /**
   * Reprocess document (useful for failed documents)
   */
  async reprocessDocument(documentId) {
    try {
      const document = await prismaManager.prisma.document.findUnique({
        where: { id: documentId },
      });

      if (!document) {
        throw new Error(`Document ${documentId} not found`);
      }

      const jobData = {
        documentId: document.id,
        chatbotId: document.chatbotId,
        userId: document.userId,
        s3Key: document.s3Key,
        originalName: document.originalName,
        fileSize: document.fileSize,
      };

      return await this.processDocument(jobData);

    } catch (error) {
      logger.error(`Error reprocessing document ${documentId}:`, error);
      throw error;
    }
  }

  /**
   * Extract text from file based on MIME type using LangChain loaders
   */
  async extractTextFromFile(fileBuffer, mimeType, fileName) {
    try {
      // Create a temporary file for LangChain loaders
      const tempDir = path.join(__dirname, '../temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }

      const tempFilePath = path.join(tempDir, `temp_${Date.now()}_${fileName}`);
      fs.writeFileSync(tempFilePath, fileBuffer);

      let loader;
      let documents;

      try {
        switch (mimeType) {
          case 'application/pdf':
            loader = new PDFLoader(tempFilePath);
            documents = await loader.load();
            break;

          case 'text/plain':
            loader = new TextLoader(tempFilePath);
            documents = await loader.load();
            break;

          case 'application/msword':
          case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
            loader = new DocxLoader(tempFilePath);
            documents = await loader.load();
            break;

          default:
            throw new Error(`Unsupported file type: ${mimeType}`);
        }

        // Combine all document pages/sections into one text
        const extractedText = documents.map(doc => doc.pageContent).join('\n\n');
        
        logger.info(`Extracted ${extractedText.length} characters from ${mimeType} file`);
        return extractedText;

      } finally {
        // Clean up temporary file
        if (fs.existsSync(tempFilePath)) {
          fs.unlinkSync(tempFilePath);
        }
      }

    } catch (error) {
      logger.error(`Error extracting text from ${mimeType} file:`, error);
      throw error;
    }
  }

  /**
   * Get processing statistics
   */
  async getProcessingStats() {
    try {
      const stats = await prismaManager.prisma.document.groupBy({
        by: ['status'],
        _count: {
          status: true,
        },
      });

      const totalSize = await prismaManager.prisma.document.aggregate({
        _sum: {
          fileSize: true,
        },
      });

      return {
        statusCounts: stats.reduce((acc, stat) => {
          acc[stat.status] = stat._count.status;
          return acc;
        }, {}),
        totalFileSize: totalSize._sum.fileSize || 0,
        lastUpdated: new Date().toISOString(),
      };

    } catch (error) {
      logger.error('Error getting processing stats:', error);
      throw error;
    }
  }
}

module.exports = new DocumentProcessor();
