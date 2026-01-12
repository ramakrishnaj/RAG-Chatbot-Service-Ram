/**
 * Conversation Cleanup Worker
 * Automatically ends stale conversations based on each chatbot's inactivity timeout
 * 
 * This worker runs periodically to check for inactive conversations and end them
 * gracefully with proper status (ABANDONED) and webhook notifications.
 */

const logger = require('../utils/logger');

class ConversationCleanupWorker {
  constructor() {
    this.intervalId = null;
    this.isRunning = false;
    this.runIntervalMinutes = 5; // Run every 5 minutes
    this.isProcessing = false; // Prevent concurrent runs
  }

  /**
   * Start the cleanup worker
   */
  start() {
    if (this.isRunning) {
      logger.warn('Conversation cleanup worker is already running');
      return;
    }

    logger.info(`🤖 Starting conversation cleanup worker (runs every ${this.runIntervalMinutes} minutes)`);

    // Run immediately on start
    this.runCleanup();

    // Schedule recurring runs
    this.intervalId = setInterval(() => {
      this.runCleanup();
    }, this.runIntervalMinutes * 60 * 1000);

    this.isRunning = true;
  }

  /**
   * Stop the cleanup worker
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.isRunning = false;
      logger.info('🛑 Conversation cleanup worker stopped');
    }
  }

  /**
   * Run the cleanup process
   */
  async runCleanup() {
    // Prevent concurrent runs
    if (this.isProcessing) {
      logger.warn('Cleanup already in progress, skipping this run');
      return;
    }

    this.isProcessing = true;

    try {
      logger.info('🧹 Running conversation cleanup check...');

      // Require chatService dynamically to avoid circular dependency during module load
      const chatService = require('../modules/chat/services/chatService');
      const result = await chatService.autoEndStaleConversations();

      logger.info('✅ Conversation cleanup completed', {
        totalChecked: result.totalChecked,
        staleFound: result.staleFound,
        endedCount: result.endedCount,
        failedCount: result.failedCount,
        duration: `${result.duration}ms`,
      });

      // If any conversations were ended, log the IDs
      if (result.endedCount > 0) {
        logger.info(`Auto-ended ${result.endedCount} stale conversations`, {
          conversationIds: result.conversationIds.slice(0, 10), // Log first 10 IDs
          totalEnded: result.endedCount,
        });
      }

    } catch (error) {
      logger.error('❌ Error in conversation cleanup worker:', error);
      // Don't throw - let the worker continue running
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Force run cleanup immediately (for manual triggers)
   */
  async forceRun() {
    logger.info('🔄 Forcing immediate cleanup run...');
    await this.runCleanup();
  }

  /**
   * Get worker status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      isProcessing: this.isProcessing,
      runIntervalMinutes: this.runIntervalMinutes,
      nextRunIn: this.isRunning 
        ? `~${this.runIntervalMinutes} minutes` 
        : 'Not scheduled',
    };
  }

  /**
   * Update run interval (in minutes)
   * @param {number} minutes - New interval in minutes
   */
  setRunInterval(minutes) {
    if (minutes < 1) {
      logger.warn('Run interval must be at least 1 minute');
      return;
    }

    this.runIntervalMinutes = minutes;
    
    // If running, restart with new interval
    if (this.isRunning) {
      this.stop();
      this.start();
      logger.info(`Conversation cleanup worker restarted with new interval: ${minutes} minutes`);
    }
  }
}

module.exports = new ConversationCleanupWorker();

