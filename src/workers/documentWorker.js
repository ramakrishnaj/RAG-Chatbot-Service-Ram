/**
 * Document Processing Worker
 * Background worker for processing PDF documents
 */

const queueManager = require('../config/queue');
const documentProcessor = require('../services/documentProcessor');
const logger = require('../utils/logger');

class DocumentWorker {
  constructor() {
    this.isRunning = false;
  }

  /**
   * Start the document processing worker
   */
  async start() {
    try {
      if (this.isRunning) {
        logger.warn('Document worker is already running');
        return;
      }

      // Initialize queue manager if not already done
      if (!queueManager.isInitialized) {
        await queueManager.initialize();
      }

      // Get the document processing queue
      const documentQueue = queueManager.getQueue('document-processing');

      // Process document jobs
      documentQueue.process('process-document', this.processDocumentJob.bind(this));

      // Setup job event handlers
      this.setupJobEventHandlers(documentQueue);

      this.isRunning = true;
      logger.info('🔄 Document processing worker started');

    } catch (error) {
      logger.error('❌ Failed to start document worker:', error);
      throw error;
    }
  }

  /**
   * Stop the document processing worker
   */
  async stop() {
    try {
      if (!this.isRunning) {
        logger.warn('Document worker is not running');
        return;
      }

      // Close all queues
      await queueManager.close();

      this.isRunning = false;
      logger.info('⏹️  Document processing worker stopped');

    } catch (error) {
      logger.error('Error stopping document worker:', error);
      throw error;
    }
  }

  /**
   * Process a document job
   */
  async processDocumentJob(job) {
    const { data } = job;
    const { documentId, chatbotId, userId, s3Key, originalName } = data;

    try {
      logger.info(`Processing document job ${job.id} for document ${documentId}`);

      // Update job progress
      await job.progress(10);

      // Process the document
      const result = await documentProcessor.processDocument(data);

      // Update job progress
      await job.progress(100);

      logger.info(`Document processing completed for job ${job.id}: ${result.chunkCount} chunks created`);

      return {
        success: true,
        documentId,
        ...result,
      };

    } catch (error) {
      logger.error(`Document processing failed for job ${job.id}:`, error);

      // Re-throw the error so Bull can handle retries
      throw error;
    }
  }

  /**
   * Setup event handlers for job monitoring
   */
  setupJobEventHandlers(queue) {
    queue.on('waiting', (jobId) => {
      logger.debug(`Document job ${jobId} is waiting`);
    });

    queue.on('active', (job) => {
      logger.info(`Document job ${job.id} started processing document ${job.data.documentId}`);
    });

    queue.on('progress', (job, progress) => {
      logger.debug(`Document job ${job.id} progress: ${progress}%`);
    });

    queue.on('completed', (job, result) => {
      logger.info(`Document job ${job.id} completed successfully`, {
        documentId: result.documentId,
        chunkCount: result.chunkCount,
        processingTime: Date.now() - job.timestamp,
      });
    });

    queue.on('failed', (job, err) => {
      logger.error(`Document job ${job.id} failed:`, {
        documentId: job.data.documentId,
        error: err.message,
        attempts: job.attemptsMade,
        maxAttempts: job.opts.attempts,
      });

      // If this was the final attempt, we could send a notification
      if (job.attemptsMade >= job.opts.attempts) {
        logger.error(`Document job ${job.id} exhausted all retry attempts`);
        // TODO: Send notification to user about failed processing
      }
    });

    queue.on('stalled', (job) => {
      logger.warn(`Document job ${job.id} stalled`, {
        documentId: job.data.documentId,
        stalledAt: new Date().toISOString(),
      });
    });

    queue.on('removed', (job) => {
      logger.debug(`Document job ${job.id} removed from queue`);
    });

    queue.on('cleaned', (jobs, type) => {
      logger.info(`Cleaned ${jobs.length} ${type} document jobs from queue`);
    });
  }

  /**
   * Get worker status and statistics
   */
  async getStatus() {
    try {
      if (!this.isRunning) {
        return {
          status: 'stopped',
          isRunning: false,
        };
      }

      const queueStats = await queueManager.getQueueStats('document-processing');

      return {
        status: 'running',
        isRunning: true,
        queue: queueStats,
        startedAt: this.startedAt,
      };

    } catch (error) {
      logger.error('Error getting worker status:', error);
      return {
        status: 'error',
        isRunning: this.isRunning,
        error: error.message,
      };
    }
  }

  /**
   * Pause document processing
   */
  async pause() {
    try {
      if (!this.isRunning) {
        throw new Error('Worker is not running');
      }

      const queue = queueManager.getQueue('document-processing');
      await queue.pause();

      logger.info('Document processing paused');

    } catch (error) {
      logger.error('Error pausing document processing:', error);
      throw error;
    }
  }

  /**
   * Resume document processing
   */
  async resume() {
    try {
      if (!this.isRunning) {
        throw new Error('Worker is not running');
      }

      const queue = queueManager.getQueue('document-processing');
      await queue.resume();

      logger.info('Document processing resumed');

    } catch (error) {
      logger.error('Error resuming document processing:', error);
      throw error;
    }
  }

  /**
   * Clean old jobs from the queue
   */
  async cleanJobs() {
    try {
      if (!this.isRunning) {
        throw new Error('Worker is not running');
      }

      await queueManager.cleanQueues();
      logger.info('Document processing queue cleaned');

    } catch (error) {
      logger.error('Error cleaning document processing queue:', error);
      throw error;
    }
  }
}

// Create singleton instance
const documentWorker = new DocumentWorker();

// Graceful shutdown handling
process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down document worker gracefully...');
  await documentWorker.stop();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down document worker gracefully...');
  await documentWorker.stop();
  process.exit(0);
});

module.exports = documentWorker;
