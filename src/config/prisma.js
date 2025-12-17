/**
 * Prisma Client Configuration
 * Centralized Prisma client management with connection pooling and logging
 */

const { PrismaClient } = require('@prisma/client');
const config = require('./app');
const logger = require('../utils/logger');

class PrismaManager {
  constructor() {
    this.prisma = null;
    this.isConnected = false;
  }

  /**
   * Initialize Prisma client
   */
  async connect() {
    try {
      this.prisma = new PrismaClient({
        log: [
          {
            emit: 'event',
            level: 'query',
          },
          {
            emit: 'event',
            level: 'error',
          },
          {
            emit: 'event',
            level: 'info',
          },
          {
            emit: 'event',
            level: 'warn',
          },
        ],
        errorFormat: 'pretty',
      });

      // Setup event handlers
      this.setupEventHandlers();

      // Test connection
      await this.prisma.$connect();
      this.isConnected = true;

      logger.info('✅ Prisma client connected successfully', {
        database: 'chatbot_microservice',
        provider: 'postgresql',
      });

      return this.prisma;
    } catch (error) {
      logger.error('❌ Unable to connect to database via Prisma:', error);
      throw error;
    }
  }

  /**
   * Setup Prisma event handlers
   */
  setupEventHandlers() {
    // Query logging
    this.prisma.$on('query', (e) => {
      if (config.isDevelopment()) {
        logger.debug('Database Query', {
          query: e.query,
          params: e.params,
          duration: `${e.duration}ms`,
        });
      }

      // Log slow queries
      if (e.duration > 1000) {
        logger.warn('Slow Database Query', {
          query: e.query.substring(0, 200),
          duration: `${e.duration}ms`,
        });
      }
    });

    // Error logging
    this.prisma.$on('error', (e) => {
      logger.error('Prisma Error', {
        message: e.message,
        target: e.target,
      });
    });

    // Info logging
    this.prisma.$on('info', (e) => {
      logger.info('Prisma Info', {
        message: e.message,
        target: e.target,
      });
    });

    // Warning logging
    this.prisma.$on('warn', (e) => {
      logger.warn('Prisma Warning', {
        message: e.message,
        target: e.target,
      });
    });
  }

  /**
   * Disconnect Prisma client
   */
  async disconnect() {
    try {
      if (this.prisma) {
        await this.prisma.$disconnect();
        this.isConnected = false;
        logger.info('✅ Prisma client disconnected successfully');
      }
    } catch (error) {
      logger.error('❌ Error disconnecting Prisma client:', error);
      throw error;
    }
  }

  /**
   * Get Prisma client instance
   */
  getClient() {
    if (!this.prisma) {
      throw new Error('Prisma client not connected. Call connect() first.');
    }
    return this.prisma;
  }

  /**
   * Check if Prisma is connected and healthy
   */
  isHealthy() {
    return this.isConnected && this.prisma !== null;
  }

  /**
   * Execute raw SQL query
   */
  async executeRaw(query, ...params) {
    try {
      const result = await this.prisma.$queryRaw`${query}`;
      return result;
    } catch (error) {
      logger.error('Raw query error:', error);
      throw error;
    }
  }

  /**
   * Start a database transaction
   */
  async transaction(callback) {
    try {
      return await this.prisma.$transaction(callback);
    } catch (error) {
      logger.error('Transaction error:', error);
      throw error;
    }
  }

  /**
   * Get database statistics
   */
  async getStats() {
    try {
      // Get basic connection info without BigInt issues
      const connectionInfo = await this.prisma.$queryRaw`
        SELECT 
          count(*)::int as total_connections,
          count(*) FILTER (WHERE state = 'active')::int as active_connections,
          count(*) FILTER (WHERE state = 'idle')::int as idle_connections
        FROM pg_stat_activity 
        WHERE datname = current_database()
      `;

      // Get table count
      const tableCount = await this.prisma.$queryRaw`
        SELECT count(*)::int as table_count
        FROM information_schema.tables 
        WHERE table_schema = 'public'
      `;

      return {
        connected: this.isConnected,
        connectionInfo: connectionInfo[0],
        tableCount: tableCount[0]?.table_count || 0,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('Error getting database stats:', error);
      return {
        connected: this.isConnected,
        error: error.message,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Health check for the database
   */
  async healthCheck() {
    try {
      await this.prisma.$queryRaw`SELECT 1 as health_check`;
      return { healthy: true, timestamp: new Date().toISOString() };
    } catch (error) {
      logger.error('Database health check failed:', error);
      return { 
        healthy: false, 
        error: error.message,
        timestamp: new Date().toISOString() 
      };
    }
  }

  /**
   * Seed database with initial data
   */
  async seed() {
    try {
      logger.info('🌱 Starting database seed...');
      
      // Add any initial data seeding here
      // For example, default chatbot configurations, etc.
      
      logger.info('✅ Database seeding completed');
    } catch (error) {
      logger.error('❌ Database seeding failed:', error);
      throw error;
    }
  }
}

// Create singleton instance
const prismaManager = new PrismaManager();

// Graceful shutdown handling
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, closing Prisma connection...');
  await prismaManager.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, closing Prisma connection...');
  await prismaManager.disconnect();
  process.exit(0);
});

module.exports = prismaManager;
