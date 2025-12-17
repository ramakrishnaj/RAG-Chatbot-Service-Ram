/**
 * Supabase Storage Configuration
 * Setup for file uploads and document storage using Supabase
 */

const { createClient } = require('@supabase/supabase-js');
const multer = require('multer');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const config = require('./app');
const logger = require('../utils/logger');

class SupabaseManager {
  constructor() {
    this.supabase = null;
    this.isInitialized = false;
  }

  /**
   * Initialize Supabase client
   */
  initialize() {
    try {
      if (!config.supabase.url || !config.supabase.serviceRoleKey) {
        throw new Error('Supabase URL and Service Role Key are required for storage integration');
      }

      // Initialize Supabase client with service role key for admin operations
      this.supabase = createClient(
        config.supabase.url,
        config.supabase.serviceRoleKey,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false
          }
        }
      );

      this.isInitialized = true;
      logger.info('✅ Supabase Storage initialized successfully');

    } catch (error) {
      logger.error('❌ Failed to initialize Supabase Storage:', error);
      throw error;
    }
  }

  /**
   * Get Supabase client
   */
  getClient() {
    if (!this.isInitialized) {
      throw new Error('Supabase not initialized. Call initialize() first.');
    }
    return this.supabase;
  }

  /**
   * Create multer upload middleware for memory storage (we'll upload to Supabase manually)
   */
  createUploadMiddleware() {
    if (!this.isInitialized) {
      throw new Error('Supabase not initialized. Call initialize() first.');
    }

    const upload = multer({
      storage: multer.memoryStorage(),
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
        files: 5, // Max 5 files per upload
      },
      fileFilter: (req, file, cb) => {
        // Allow PDF, TXT, and DOC/DOCX files
        const allowedMimeTypes = [
          'application/pdf',                                           // PDF files
          'text/plain',                                               // TXT files
          'application/msword',                                       // DOC files
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document' // DOCX files
        ];
        
        if (allowedMimeTypes.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new Error('Only PDF, TXT, DOC, and DOCX files are allowed'), false);
        }
      },
    });

    return upload;
  }

  /**
   * Upload file buffer to Supabase Storage
   */
  async uploadFile(buffer, originalName, userId, metadata = {}) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      // Generate unique filename
      const timestamp = Date.now();
      const sanitizedName = originalName.replace(/[^a-zA-Z0-9.-]/g, '_');
      const fileName = `${timestamp}_${sanitizedName}`;
      const filePath = `documents/${userId}/${fileName}`;

      // Upload file to Supabase Storage
      const { data, error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .upload(filePath, buffer, {
          contentType: 'application/pdf',
          metadata: {
            uploadedBy: userId,
            uploadedAt: new Date().toISOString(),
            originalName,
            ...metadata,
          },
        });

      if (error) {
        throw error;
      }

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .getPublicUrl(filePath);

      logger.info(`File uploaded to Supabase: ${filePath}`);

      return {
        path: data.path,
        fullPath: data.fullPath,
        publicUrl: urlData.publicUrl,
        bucket: config.supabase.storage.bucketName,
        key: filePath,
        size: buffer.length,
      };

    } catch (error) {
      logger.error('Error uploading to Supabase Storage:', error);
      throw error;
    }
  }

  /**
   * Download file from Supabase Storage
   */
  async downloadFile(filePath) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      const { data, error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .download(filePath);

      if (error) {
        throw error;
      }

      // Convert blob to buffer
      const arrayBuffer = await data.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      return {
        body: buffer,
        contentType: 'application/pdf',
        size: buffer.length,
      };

    } catch (error) {
      logger.error('Error downloading from Supabase Storage:', error);
      throw error;
    }
  }

  /**
   * Delete file from Supabase Storage
   */
  async deleteFile(filePath) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      const { error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .remove([filePath]);

      if (error) {
        throw error;
      }

      logger.info(`File deleted from Supabase: ${filePath}`);
      return true;

    } catch (error) {
      logger.error('Error deleting from Supabase Storage:', error);
      throw error;
    }
  }

  /**
   * Generate signed URL for file access
   */
  async getSignedUrl(filePath, expiresIn = 3600) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      const { data, error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .createSignedUrl(filePath, expiresIn);

      if (error) {
        throw error;
      }

      return data.signedUrl;

    } catch (error) {
      logger.error('Error generating signed URL:', error);
      throw error;
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(prefix = '', limit = 100) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      const { data, error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .list(prefix, {
          limit,
          sortBy: { column: 'created_at', order: 'desc' },
        });

      if (error) {
        throw error;
      }

      return {
        files: data || [],
        count: data ? data.length : 0,
      };

    } catch (error) {
      logger.error('Error listing Supabase files:', error);
      throw error;
    }
  }

  /**
   * Get file metadata
   */
  async getFileInfo(filePath) {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .getPublicUrl(filePath);

      // List the specific file to get metadata
      const pathParts = filePath.split('/');
      const fileName = pathParts.pop();
      const directory = pathParts.join('/');

      const { data, error } = await this.supabase.storage
        .from(config.supabase.storage.bucketName)
        .list(directory, {
          search: fileName,
        });

      if (error) {
        throw error;
      }

      const fileInfo = data && data.length > 0 ? data[0] : null;

      return {
        exists: !!fileInfo,
        publicUrl: urlData.publicUrl,
        metadata: fileInfo ? {
          name: fileInfo.name,
          size: fileInfo.metadata?.size,
          lastModified: fileInfo.updated_at,
          contentType: fileInfo.metadata?.mimetype,
        } : null,
      };

    } catch (error) {
      logger.error('Error getting file info:', error);
      throw error;
    }
  }

  /**
   * Create storage bucket if it doesn't exist
   */
  async createBucketIfNotExists() {
    try {
      if (!this.isInitialized) {
        throw new Error('Supabase not initialized');
      }

      // Check if bucket exists
      const { data: buckets, error: listError } = await this.supabase.storage.listBuckets();

      if (listError) {
        throw listError;
      }

      const bucketExists = buckets.some(bucket => bucket.name === config.supabase.storage.bucketName);

      if (!bucketExists) {
        // Create bucket
        const { data, error } = await this.supabase.storage.createBucket(
          config.supabase.storage.bucketName,
          {
            public: false, // Private bucket
            fileSizeLimit: 10 * 1024 * 1024, // 10MB limit
            allowedMimeTypes: ['application/pdf'],
          }
        );

        if (error) {
          throw error;
        }

        logger.info(`Created Supabase storage bucket: ${config.supabase.storage.bucketName}`);
      }

      return true;

    } catch (error) {
      logger.error('Error creating storage bucket:', error);
      throw error;
    }
  }

  /**
   * Health check for Supabase Storage
   */
  async healthCheck() {
    const health = {
      supabase: {
        initialized: this.isInitialized,
        client: !!this.supabase,
      },
    };

    if (this.isInitialized && this.supabase) {
      try {
        // Test connection by listing buckets
        const { data, error } = await this.supabase.storage.listBuckets();

        if (error) {
          health.supabase.connection = 'error';
          health.supabase.error = error.message;
        } else {
          health.supabase.connection = 'healthy';
          health.supabase.bucketName = config.supabase.storage.bucketName;
          health.supabase.bucketsCount = data ? data.length : 0;
        }
      } catch (error) {
        health.supabase.connection = 'error';
        health.supabase.error = error.message;
      }
    }

    return health;
  }
}

// Create singleton instance
const supabaseManager = new SupabaseManager();

module.exports = supabaseManager;
