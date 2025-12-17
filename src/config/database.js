/**
 * Database Configuration and Connection Management
 * PostgreSQL connection using Sequelize ORM
 */

const { Sequelize } = require('sequelize');
const config = require('./app');
const logger = require('../utils/logger');

class DatabaseManager {
  constructor() {
    this.sequelize = null;
    this.isConnected = false;
  }

  /**
   * Initialize database connection
   */
  async connect() {
    try {
      this.sequelize = new Sequelize({
        host: config.database.host,
        port: config.database.port,
        database: config.database.name,
        username: config.database.username,
        password: config.database.password,
        dialect: config.database.dialect,
        logging: config.database.logging,
        pool: config.database.pool,
        
        // Additional Sequelize options
        define: {
          timestamps: true,
          underscored: true,
          freezeTableName: true,
        },
        
        // Timezone configuration
        timezone: '+00:00',
        
        // Retry configuration
        retry: {
          max: 3,
          timeout: 5000,
        },
      });

      // Test the connection
      await this.sequelize.authenticate();
      this.isConnected = true;
      
      logger.info('✅ Database connection established successfully', {
        host: config.database.host,
        port: config.database.port,
        database: config.database.name,
      });

      // Setup connection event handlers
      this.setupEventHandlers();

      return this.sequelize;
    } catch (error) {
      logger.error('❌ Unable to connect to database:', error);
      throw error;
    }
  }

  /**
   * Setup database connection event handlers
   */
  setupEventHandlers() {
    // In newer versions of Sequelize, connection events are handled differently
    // We'll use hooks instead of direct connection manager events
    
    this.sequelize.addHook('afterConnect', (connection, config) => {
      logger.info('Database connection established');
      this.isConnected = true;
    });

    this.sequelize.addHook('beforeDisconnect', (connection) => {
      logger.info('Database disconnecting');
      this.isConnected = false;
    });

    // Handle validation errors
    this.sequelize.addHook('beforeValidate', (instance, options) => {
      // Custom validation logic can be added here
    });
  }

  /**
   * Sync database models
   * @param {Object} options - Sequelize sync options
   */
  async syncModels(options = {}) {
    try {
      const defaultOptions = {
        force: false, // Don't drop tables
        alter: config.isDevelopment(), // Alter tables in development
        logging: config.database.logging,
      };

      const syncOptions = { ...defaultOptions, ...options };
      
      await this.sequelize.sync(syncOptions);
      
      logger.info('✅ Database models synchronized successfully', syncOptions);
    } catch (error) {
      logger.error('❌ Failed to sync database models:', error);
      throw error;
    }
  }

  /**
   * Close database connection
   */
  async disconnect() {
    try {
      if (this.sequelize) {
        await this.sequelize.close();
        this.isConnected = false;
        logger.info('✅ Database connection closed successfully');
      }
    } catch (error) {
      logger.error('❌ Error closing database connection:', error);
      throw error;
    }
  }

  /**
   * Get database connection instance
   */
  getConnection() {
    if (!this.sequelize) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return this.sequelize;
  }

  /**
   * Check if database is connected
   */
  isHealthy() {
    return this.isConnected && this.sequelize !== null;
  }

  /**
   * Execute raw SQL query
   * @param {string} query - SQL query
   * @param {Object} options - Query options
   */
  async executeQuery(query, options = {}) {
    try {
      const result = await this.sequelize.query(query, {
        type: Sequelize.QueryTypes.SELECT,
        ...options,
      });
      return result;
    } catch (error) {
      logger.error('Database query error:', error);
      throw error;
    }
  }

  /**
   * Start a database transaction
   */
  async startTransaction() {
    return await this.sequelize.transaction();
  }

  /**
   * Get database statistics
   */
  async getStats() {
    try {
      const stats = await this.executeQuery(`
        SELECT 
          schemaname,
          tablename,
          attname,
          n_distinct,
          correlation
        FROM pg_stats 
        WHERE schemaname = 'public'
        LIMIT 10
      `);

      return {
        connectionPool: {
          total: this.sequelize.connectionManager.pool.size,
          used: this.sequelize.connectionManager.pool.used,
          waiting: this.sequelize.connectionManager.pool.pending,
        },
        tableStats: stats,
      };
    } catch (error) {
      logger.error('Error getting database stats:', error);
      return null;
    }
  }
}

// Create singleton instance
const databaseManager = new DatabaseManager();

// Graceful shutdown handling
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, closing database connection...');
  await databaseManager.disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, closing database connection...');
  await databaseManager.disconnect();
  process.exit(0);
});

module.exports = databaseManager;
