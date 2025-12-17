/**
 * Job Queue Configuration
 * Setup for background job processing using Bull
 */

const Queue = require('bull');

const config = require('./app');
const logger = require('../utils/logger');

class QueueManager {
  constructor() {
    this.queues = new Map();
    this.isInitialized = false;
    this.bullBoard = null;
  }

  /**
   * Initialize job queues
   */
  initialize() {
    try {
      const redisConfig = {
        redis: {
          host: config.queue.redis.host,
          port: config.queue.redis.port,
          password: config.queue.redis.password,
          db: config.queue.redis.db,
        },
      };

      // Create document processing queue
      this.queues.set('document-processing', new Queue('document processing', redisConfig));
      
      // Create email notification queue (for future use)
      this.queues.set('notifications', new Queue('notifications', redisConfig));

      // Setup Bull Board for queue monitoring (disabled for now due to compatibility issues)
      // this.setupBullBoard();

      // Setup error handlers
      this.setupErrorHandlers();

      this.isInitialized = true;
      logger.info('✅ Job queues initialized successfully');

    } catch (error) {
      logger.error('❌ Failed to initialize job queues:', error);
      throw error;
    }
  }

  /**
   * Setup Bull Board for queue monitoring (disabled for compatibility)
   */
  setupBullBoard() {
    // Disabled due to compatibility issues with bull-board v2
    // TODO: Upgrade to @bull-board/api and @bull-board/express
    logger.info('Bull Board monitoring disabled (compatibility issues)');
  }

  /**
   * Setup error handlers for all queues
   */
  setupErrorHandlers() {
    this.queues.forEach((queue, name) => {
      queue.on('error', (error) => {
        logger.error(`Queue ${name} error:`, error);
      });

      queue.on('waiting', (jobId) => {
        logger.debug(`Job ${jobId} is waiting in queue ${name}`);
      });

      queue.on('active', (job, jobPromise) => {
        logger.info(`Job ${job.id} started in queue ${name}`);
      });

      queue.on('completed', (job, result) => {
        logger.info(`Job ${job.id} completed in queue ${name}`);
      });

      queue.on('failed', (job, err) => {
        logger.error(`Job ${job.id} failed in queue ${name}:`, err);
      });

      queue.on('stalled', (job) => {
        logger.warn(`Job ${job.id} stalled in queue ${name}`);
      });
    });
  }

  /**
   * Get a specific queue
   */
  getQueue(name) {
    if (!this.isInitialized) {
      throw new Error('Queue manager not initialized. Call initialize() first.');
    }

    const queue = this.queues.get(name);
    if (!queue) {
      throw new Error(`Queue '${name}' not found`);
    }

    return queue;
  }

  /**
   * Add job to document processing queue
   */
  async addDocumentProcessingJob(data, options = {}) {
    try {
      const queue = this.getQueue('document-processing');
      
      const defaultOptions = {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 10, // Keep last 10 completed jobs
        removeOnFail: 5, // Keep last 5 failed jobs
      };

      const job = await queue.add('process-document', data, {
        ...defaultOptions,
        ...options,
      });

      logger.info(`Document processing job added: ${job.id}`);
      return job;

    } catch (error) {
      logger.error('Error adding document processing job:', error);
      throw error;
    }
  }

  /**
   * Add notification job
   */
  async addNotificationJob(data, options = {}) {
    try {
      const queue = this.getQueue('notifications');
      
      const job = await queue.add('send-notification', data, {
        attempts: 2,
        backoff: 'fixed',
        delay: 1000,
        ...options,
      });

      logger.info(`Notification job added: ${job.id}`);
      return job;

    } catch (error) {
      logger.error('Error adding notification job:', error);
      throw error;
    }
  }

  /**
   * Get job statistics
   */
  async getQueueStats(queueName) {
    try {
      const queue = this.getQueue(queueName);
      
      const [waiting, active, completed, failed, delayed] = await Promise.all([
        queue.getWaiting(),
        queue.getActive(),
        queue.getCompleted(),
        queue.getFailed(),
        queue.getDelayed(),
      ]);

      return {
        name: queueName,
        counts: {
          waiting: waiting.length,
          active: active.length,
          completed: completed.length,
          failed: failed.length,
          delayed: delayed.length,
        },
        jobs: {
          waiting: waiting.slice(0, 5).map(job => ({ id: job.id, data: job.data })),
          active: active.slice(0, 5).map(job => ({ id: job.id, data: job.data })),
          failed: failed.slice(0, 5).map(job => ({ 
            id: job.id, 
            data: job.data, 
            error: job.failedReason 
          })),
        },
      };

    } catch (error) {
      logger.error(`Error getting stats for queue ${queueName}:`, error);
      throw error;
    }
  }

  /**
   * Get all queue statistics
   */
  async getAllQueueStats() {
    try {
      const stats = {};
      
      for (const queueName of this.queues.keys()) {
        stats[queueName] = await this.getQueueStats(queueName);
      }

      return stats;

    } catch (error) {
      logger.error('Error getting all queue stats:', error);
      throw error;
    }
  }

  /**
   * Clean old jobs from all queues
   */
  async cleanQueues() {
    try {
      for (const [name, queue] of this.queues) {
        // Clean completed jobs older than 24 hours
        await queue.clean(24 * 60 * 60 * 1000, 'completed');
        
        // Clean failed jobs older than 7 days
        await queue.clean(7 * 24 * 60 * 60 * 1000, 'failed');
        
        logger.info(`Cleaned old jobs from queue: ${name}`);
      }

    } catch (error) {
      logger.error('Error cleaning queues:', error);
      throw error;
    }
  }

  /**
   * Pause all queues
   */
  async pauseAll() {
    try {
      for (const [name, queue] of this.queues) {
        await queue.pause();
        logger.info(`Paused queue: ${name}`);
      }
    } catch (error) {
      logger.error('Error pausing queues:', error);
      throw error;
    }
  }

  /**
   * Resume all queues
   */
  async resumeAll() {
    try {
      for (const [name, queue] of this.queues) {
        await queue.resume();
        logger.info(`Resumed queue: ${name}`);
      }
    } catch (error) {
      logger.error('Error resuming queues:', error);
      throw error;
    }
  }

  /**
   * Close all queues
   */
  async close() {
    try {
      for (const [name, queue] of this.queues) {
        await queue.close();
        logger.info(`Closed queue: ${name}`);
      }
      
      this.queues.clear();
      this.isInitialized = false;
      
    } catch (error) {
      logger.error('Error closing queues:', error);
      throw error;
    }
  }

  /**
   * Health check for job queues
   */
  async healthCheck() {
    const health = {
      queue: {
        initialized: this.isInitialized,
        queues: {},
      },
    };

    if (this.isInitialized) {
      try {
        for (const queueName of this.queues.keys()) {
          const stats = await this.getQueueStats(queueName);
          health.queue.queues[queueName] = {
            status: 'healthy',
            counts: stats.counts,
          };
        }
      } catch (error) {
        health.queue.status = 'error';
        health.queue.error = error.message;
      }
    }

    return health;
  }

  /**
   * Get Bull Board router (for Express integration)
   */
  getBullBoardRouter() {
    throw new Error('Bull Board disabled due to compatibility issues');
  }
}

// Create singleton instance
const queueManager = new QueueManager();

module.exports = queueManager;
