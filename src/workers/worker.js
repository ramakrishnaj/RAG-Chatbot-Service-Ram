/**
 * Standalone Background Worker Entry Point
 * This script runs the document processing worker independently
 * Used for deployment on Render or other platforms
 */

require('dotenv').config();

const prismaManager = require('../config/prisma');
const redisManager = require('../config/redis');
const queueManager = require('../config/queue');
const documentWorker = require('./documentWorker');
const logger = require('../utils/logger');

class WorkerService {
  constructor() {
    this.isInitialized = false;
  }

  /**
   * Initialize all required services
   */
  async initialize() {
    try {
      logger.info('🔄 Initializing Background Worker Service...');

      // Initialize database connection (required for document processing)
      await prismaManager.connect();
      logger.info('✅ Database connected');

      // Initialize Redis (required for Bull queues)
      await redisManager.connect();
      logger.info('✅ Redis connected');

      // Initialize job queues
      await queueManager.initialize();
      logger.info('✅ Job queues initialized');

      // Start document worker
      await documentWorker.start();
      logger.info('✅ Document worker started');

      this.isInitialized = true;
      logger.info('✅ Background Worker Service initialized successfully');

    } catch (error) {
      logger.error('❌ Failed to initialize worker service:', error);
      throw error;
    }
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('🛑 Shutting down Background Worker Service...');

      // Stop document worker
      if (documentWorker.isRunning) {
        await documentWorker.stop();
        logger.info('✅ Document worker stopped');
      }

      // Close job queues
      if (queueManager.isInitialized) {
        await queueManager.close();
        logger.info('✅ Job queues closed');
      }

      // Close Redis connection
      await redisManager.disconnect();
      logger.info('✅ Redis disconnected');

      // Close database connection
      await prismaManager.disconnect();
      logger.info('✅ Database disconnected');

      logger.info('✅ Background Worker Service shutdown complete');
      process.exit(0);

    } catch (error) {
      logger.error('❌ Error during worker shutdown:', error);
      process.exit(1);
    }
  }
}

// Create and start worker service
const workerService = new WorkerService();

// Initialize and start
workerService.initialize().catch((error) => {
  logger.error('Failed to start worker service:', error);
  process.exit(1);
});

// Graceful shutdown handlers
process.on('SIGTERM', () => {
  logger.info('Received SIGTERM signal');
  workerService.shutdown();
});

process.on('SIGINT', () => {
  logger.info('Received SIGINT signal');
  workerService.shutdown();
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception in worker:', error);
  workerService.shutdown();
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection in worker:', { reason, promise });
  workerService.shutdown();
});

