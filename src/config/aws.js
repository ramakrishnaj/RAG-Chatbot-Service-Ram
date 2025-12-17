/**
 * AWS S3 Configuration
 * Setup for file uploads and document storage
 */

const AWS = require('aws-sdk');
const multer = require('multer');
const multerS3 = require('multer-s3');

const config = require('./app');
const logger = require('../utils/logger');

class AWSManager {
  constructor() {
    this.s3 = null;
    this.isInitialized = false;
  }

  /**
   * Initialize AWS S3
   */
  initialize() {
    try {
      if (!config.aws.accessKeyId || !config.aws.secretAccessKey) {
        throw new Error('AWS credentials are required for S3 integration');
      }

      // Configure AWS
      AWS.config.update({
        accessKeyId: config.aws.accessKeyId,
        secretAccessKey: config.aws.secretAccessKey,
        region: config.aws.region,
      });

      // Initialize S3
      this.s3 = new AWS.S3({
        apiVersion: '2006-03-01',
        region: config.aws.region,
      });

      this.isInitialized = true;
      logger.info('✅ AWS S3 initialized successfully');

    } catch (error) {
      logger.error('❌ Failed to initialize AWS S3:', error);
      throw error;
    }
  }

  /**
   * Get S3 instance
   */
  getS3() {
    if (!this.isInitialized) {
      throw new Error('AWS S3 not initialized. Call initialize() first.');
    }
    return this.s3;
  }

  /**
   * Create multer upload middleware for S3
   */
  createUploadMiddleware() {
    if (!this.isInitialized) {
      throw new Error('AWS S3 not initialized. Call initialize() first.');
    }

    const upload = multer({
      storage: multerS3({
        s3: this.s3,
        bucket: config.aws.s3.bucketName,
        key: (req, file, cb) => {
          // Generate unique filename with timestamp and original name
          const timestamp = Date.now();
          const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
          const key = `documents/${req.headers['x-user-id']}/${timestamp}_${sanitizedName}`;
          cb(null, key);
        },
        contentType: multerS3.AUTO_CONTENT_TYPE,
        metadata: (req, file, cb) => {
          cb(null, {
            uploadedBy: req.headers['x-user-id'] || 'anonymous',
            uploadedAt: new Date().toISOString(),
            originalName: file.originalname,
          });
        },
      }),
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB limit
        files: 5, // Max 5 files per upload
      },
      fileFilter: (req, file, cb) => {
        // Only allow PDF files
        if (file.mimetype === 'application/pdf') {
          cb(null, true);
        } else {
          cb(new Error('Only PDF files are allowed'), false);
        }
      },
    });

    return upload;
  }

  /**
   * Upload file buffer to S3
   */
  async uploadBuffer(buffer, key, contentType = 'application/pdf', metadata = {}) {
    try {
      const params = {
        Bucket: config.aws.s3.bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        Metadata: {
          ...metadata,
          uploadedAt: new Date().toISOString(),
        },
      };

      const result = await this.s3.upload(params).promise();
      
      logger.info(`File uploaded to S3: ${result.Location}`);
      
      return {
        location: result.Location,
        bucket: result.Bucket,
        key: result.Key,
        etag: result.ETag,
      };

    } catch (error) {
      logger.error('Error uploading to S3:', error);
      throw error;
    }
  }

  /**
   * Download file from S3
   */
  async downloadFile(key) {
    try {
      const params = {
        Bucket: config.aws.s3.bucketName,
        Key: key,
      };

      const result = await this.s3.getObject(params).promise();
      
      return {
        body: result.Body,
        contentType: result.ContentType,
        metadata: result.Metadata,
        lastModified: result.LastModified,
      };

    } catch (error) {
      logger.error('Error downloading from S3:', error);
      throw error;
    }
  }

  /**
   * Delete file from S3
   */
  async deleteFile(key) {
    try {
      const params = {
        Bucket: config.aws.s3.bucketName,
        Key: key,
      };

      await this.s3.deleteObject(params).promise();
      logger.info(`File deleted from S3: ${key}`);
      
      return true;

    } catch (error) {
      logger.error('Error deleting from S3:', error);
      throw error;
    }
  }

  /**
   * Generate presigned URL for file access
   */
  async getPresignedUrl(key, expiresIn = 3600) {
    try {
      const params = {
        Bucket: config.aws.s3.bucketName,
        Key: key,
        Expires: expiresIn, // URL expires in seconds
      };

      const url = await this.s3.getSignedUrlPromise('getObject', params);
      return url;

    } catch (error) {
      logger.error('Error generating presigned URL:', error);
      throw error;
    }
  }

  /**
   * List files in a directory
   */
  async listFiles(prefix = '', maxKeys = 100) {
    try {
      const params = {
        Bucket: config.aws.s3.bucketName,
        Prefix: prefix,
        MaxKeys: maxKeys,
      };

      const result = await this.s3.listObjectsV2(params).promise();
      
      return {
        files: result.Contents || [],
        isTruncated: result.IsTruncated,
        nextContinuationToken: result.NextContinuationToken,
      };

    } catch (error) {
      logger.error('Error listing S3 files:', error);
      throw error;
    }
  }

  /**
   * Check if bucket exists and is accessible
   */
  async healthCheck() {
    const health = {
      aws: {
        initialized: this.isInitialized,
        s3: !!this.s3,
      },
    };

    if (this.isInitialized && this.s3) {
      try {
        // Test S3 connection by checking bucket
        await this.s3.headBucket({ Bucket: config.aws.s3.bucketName }).promise();
        health.aws.s3Connection = 'healthy';
        health.aws.bucketName = config.aws.s3.bucketName;
      } catch (error) {
        health.aws.s3Connection = 'error';
        health.aws.s3Error = error.message;
      }
    }

    return health;
  }
}

// Create singleton instance
const awsManager = new AWSManager();

module.exports = awsManager;
