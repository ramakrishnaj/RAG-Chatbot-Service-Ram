/**
 * Redis Configuration and Connection Management
 * Redis client for caching, sessions, and real-time features
 */

const redis = require('redis');
const config = require('./app');
const logger = require('../utils/logger');

class RedisManager {
  constructor() {
    this.client = null;
    this.subscriber = null;
    this.publisher = null;
    this.isConnected = false;
  }

  /**
   * Initialize Redis connections
   */
  async connect() {
    try {
      // Main Redis client
      this.client = redis.createClient({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        db: config.redis.db,
        retryDelayOnFailover: config.redis.retryDelayOnFailover,
        maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
      });

      // Pub/Sub clients (separate connections for pub/sub)
      this.subscriber = this.client.duplicate();
      this.publisher = this.client.duplicate();

      // Setup event handlers
      this.setupEventHandlers();

      // Connect all clients
      await Promise.all([
        this.client.connect(),
        this.subscriber.connect(),
        this.publisher.connect(),
      ]);

      this.isConnected = true;
      
      logger.info('✅ Redis connections established successfully', {
        host: config.redis.host,
        port: config.redis.port,
        db: config.redis.db,
      });

      // Test connection
      await this.ping();

      return {
        client: this.client,
        subscriber: this.subscriber,
        publisher: this.publisher,
      };
    } catch (error) {
      logger.error('❌ Unable to connect to Redis:', error);
      // Don't throw error - Redis is optional for basic functionality
      return null;
    }
  }

  /**
   * Setup Redis event handlers
   */
  setupEventHandlers() {
    const clients = [this.client, this.subscriber, this.publisher];
    
    clients.forEach((client, index) => {
      const clientName = ['main', 'subscriber', 'publisher'][index];
      
      client.on('error', (error) => {
        logger.error(`Redis ${clientName} client error:`, error);
        this.isConnected = false;
      });

      client.on('connect', () => {
        logger.info(`Redis ${clientName} client connected`);
      });

      client.on('ready', () => {
        logger.info(`Redis ${clientName} client ready`);
        this.isConnected = true;
      });

      client.on('end', () => {
        logger.warn(`Redis ${clientName} client disconnected`);
        this.isConnected = false;
      });

      client.on('reconnecting', () => {
        logger.info(`Redis ${clientName} client reconnecting...`);
      });
    });
  }

  /**
   * Test Redis connection
   */
  async ping() {
    try {
      const result = await this.client.ping();
      logger.info('✅ Redis ping successful:', result);
      return result;
    } catch (error) {
      logger.error('❌ Redis ping failed:', error);
      throw error;
    }
  }

  /**
   * Disconnect all Redis clients
   */
  async disconnect() {
    try {
      const disconnectPromises = [];
      
      if (this.client) {
        disconnectPromises.push(this.client.disconnect());
      }
      if (this.subscriber) {
        disconnectPromises.push(this.subscriber.disconnect());
      }
      if (this.publisher) {
        disconnectPromises.push(this.publisher.disconnect());
      }

      await Promise.all(disconnectPromises);
      
      this.isConnected = false;
      logger.info('✅ Redis connections closed successfully');
    } catch (error) {
      logger.error('❌ Error closing Redis connections:', error);
      throw error;
    }
  }

  /**
   * Get Redis client instances
   */
  getClients() {
    return {
      client: this.client,
      subscriber: this.subscriber,
      publisher: this.publisher,
    };
  }

  /**
   * Check if Redis is connected and healthy
   */
  isHealthy() {
    return this.isConnected && this.client !== null;
  }

  /**
   * Cache operations wrapper
   */
  async get(key) {
    if (!this.isHealthy()) return null;
    
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error('Redis GET error:', error);
      return null;
    }
  }

  async set(key, value, ttl = null) {
    if (!this.isHealthy()) return false;
    
    try {
      if (ttl) {
        await this.client.setEx(key, ttl, value);
      } else {
        await this.client.set(key, value);
      }
      return true;
    } catch (error) {
      logger.error('Redis SET error:', error);
      return false;
    }
  }

  async del(key) {
    if (!this.isHealthy()) return false;
    
    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      logger.error('Redis DEL error:', error);
      return false;
    }
  }

  async exists(key) {
    if (!this.isHealthy()) return false;
    
    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS error:', error);
      return false;
    }
  }

  /**
   * Hash operations
   */
  async hget(key, field) {
    if (!this.isHealthy()) return null;
    
    try {
      return await this.client.hGet(key, field);
    } catch (error) {
      logger.error('Redis HGET error:', error);
      return null;
    }
  }

  async hset(key, field, value) {
    if (!this.isHealthy()) return false;
    
    try {
      await this.client.hSet(key, field, value);
      return true;
    } catch (error) {
      logger.error('Redis HSET error:', error);
      return false;
    }
  }

  /**
   * List operations
   */
  async lpush(key, ...values) {
    if (!this.isHealthy()) return false;
    
    try {
      await this.client.lPush(key, values);
      return true;
    } catch (error) {
      logger.error('Redis LPUSH error:', error);
      return false;
    }
  }

  async rpop(key) {
    if (!this.isHealthy()) return null;
    
    try {
      return await this.client.rPop(key);
    } catch (error) {
      logger.error('Redis RPOP error:', error);
      return null;
    }
  }

  /**
   * Pub/Sub operations
   */
  async publish(channel, message) {
    if (!this.isHealthy()) return false;
    
    try {
      await this.publisher.publish(channel, message);
      return true;
    } catch (error) {
      logger.error('Redis PUBLISH error:', error);
      return false;
    }
  }

  async subscribe(channel, callback) {
    if (!this.isHealthy()) return false;
    
    try {
      await this.subscriber.subscribe(channel, callback);
      return true;
    } catch (error) {
      logger.error('Redis SUBSCRIBE error:', error);
      return false;
    }
  }

  /**
   * Get Redis statistics
   */
  async getStats() {
    if (!this.isHealthy()) return null;
    
    try {
      const info = await this.client.info();
      return {
        connected: this.isConnected,
        info: info,
      };
    } catch (error) {
      logger.error('Error getting Redis stats:', error);
      return null;
    }
  }
}

// Create singleton instance
const redisManager = new RedisManager();

// Graceful shutdown handling
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, closing Redis connections...');
  await redisManager.disconnect();
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, closing Redis connections...');
  await redisManager.disconnect();
});

module.exports = redisManager;
