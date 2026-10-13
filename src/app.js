/**
 * Main Application Entry Point
 * Chatbot Microservice with Express.js
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const { createServer } = require('http');
const { Server } = require('socket.io');

// Import configurations and utilities
const config = require('./config/app');
const prismaManager = require('./config/prisma');
const redisManager = require('./config/redis');
const langchainManager = require('./config/langchain');
const supabaseManager = require('./config/supabase');
const queueManager = require('./config/queue');
const documentWorker = require('./workers/documentWorker');
const conversationCleanupWorker = require('./workers/conversationCleanupWorker');
const { swaggerSpec, swaggerUi, swaggerUiOptions } = require('./config/swagger');
const logger = require('./utils/logger');
const { HTTP_STATUS, MESSAGES } = require('./utils/constants');
const { createApiResponse, createErrorResponse } = require('./utils/helpers');

// Import middleware
const { requestLogger } = require('./gateway/middleware/requestLogger');
const { corsHandler } = require('./gateway/middleware/corsHandler');
const { rateLimiter } = require('./gateway/middleware/rateLimiter');

class ChatbotMicroservice {
  constructor() {
    this.app = express();
    this.server = null;
    this.io = null;
    this.isInitialized = false;
  }

  /**
   * Initialize the microservice
   */
  async initialize() {
    try {
      console.log('[INIT] Starting Chatbot Microservice initialization...');
      logger.info('🚀 Starting Chatbot Microservice...');
      
      console.log('[INIT] Step 1: Initializing Prisma (PostgreSQL)...');
      // Initialize database connections
      await this.initializePrisma();
      console.log('[INIT] ✅ Prisma initialized');
      
      console.log('[INIT] Step 2: Initializing Redis (optional)...');
      // Initialize Redis (optional)
      await this.initializeRedis();
      console.log('[INIT] ✅ Redis initialization complete');
      
      console.log('[INIT] Step 3: Initializing LangChain (optional)...');
      // Initialize LangChain
      await this.initializeLangChain();
      console.log('[INIT] ✅ LangChain initialization complete');
      
      console.log('[INIT] Step 4: Initializing Supabase (optional)...');
      // Initialize Supabase Storage
      await this.initializeSupabase();
      console.log('[INIT] ✅ Supabase initialization complete');
      
      console.log('[INIT] Step 5: Initializing Job Queues (optional)...');
      // Initialize Job Queues
      await this.initializeQueues();
      console.log('[INIT] ✅ Job queues initialization complete');
      
      console.log('[INIT] Step 6: Starting Background Workers (optional)...');
      // Start Background Workers
      await this.startWorkers();
      console.log('[INIT] ✅ Background workers started');
      
      console.log('[INIT] Step 7: Setting up Express...');
      // Setup Express application
      this.setupExpress();
      console.log('[INIT] ✅ Express setup complete');
      
      console.log('[INIT] Step 8: Setting up Socket.IO...');
      // Setup Socket.IO
      this.setupSocketIO();
      console.log('[INIT] ✅ Socket.IO setup complete');
      
      console.log('[INIT] Step 9: Setting up routes...');
      // Setup routes
      this.setupRoutes();
      console.log('[INIT] ✅ Routes setup complete');
      
      console.log('[INIT] Step 10: Setting up error handling...');
      // Setup error handling
      this.setupErrorHandling();
      console.log('[INIT] ✅ Error handling setup complete');
      
      this.isInitialized = true;
      console.log('[INIT] ✅✅✅ Microservice initialized successfully!');
      logger.info('✅ Microservice initialized successfully');
      
    } catch (error) {
      console.error('[INIT ERROR] Failed to initialize microservice:', error);
      console.error('[INIT ERROR] Error message:', error.message);
      console.error('[INIT ERROR] Error stack:', error.stack);
      try {
        logger.error('❌ Failed to initialize microservice:', error);
      } catch (logError) {
        console.error('[INIT ERROR] Logger also failed:', logError);
      }
      throw error;
    }
  }

  /**
   * Initialize Prisma database connection
   */
  async initializePrisma() {
    try {
      console.log('[PRISMA] Attempting to connect to database...');
      console.log('[PRISMA] DATABASE_URL exists:', !!process.env.DATABASE_URL);
      await prismaManager.connect();
      console.log('[PRISMA] ✅ Database connection established');
      
      // Run health check
      console.log('[PRISMA] Running health check...');
      const healthCheck = await prismaManager.healthCheck();
      if (!healthCheck.healthy) {
        console.error('[PRISMA] ❌ Health check failed:', healthCheck.error);
        throw new Error(`Database health check failed: ${healthCheck.error}`);
      }
      console.log('[PRISMA] ✅ Health check passed');
      
    } catch (error) {
      console.error('[PRISMA] ❌ Initialization failed:', error.message);
      console.error('[PRISMA] Error stack:', error.stack);
      logger.error('Prisma initialization failed:', error);
      throw error;
    }
  }

  /**
   * Initialize Redis connection (optional)
   */
  async initializeRedis() {
    try {
      console.log('[REDIS] Attempting to connect to Redis...');
      console.log('[REDIS] REDIS_HOST:', process.env.REDIS_HOST || 'not set');
      console.log('[REDIS] REDIS_PORT:', process.env.REDIS_PORT || 'not set');
      console.log('[REDIS] REDIS_PASSWORD:', process.env.REDIS_PASSWORD ? '***set***' : 'not set');
      
      await redisManager.connect();
      console.log('[REDIS] ✅ Redis connection established');
    } catch (error) {
      console.error('[REDIS] ❌ Redis initialization failed:', error.message);
      console.error('[REDIS] Error details:', error);
      logger.warn('Redis initialization failed, continuing without Redis:', error);
      // Don't throw error - Redis is optional, but log the error for debugging
    }
  }

  /**
   * Initialize LangChain components
   */
  async initializeLangChain() {
    try {
      await langchainManager.initialize();
      logger.info('✅ LangChain initialized successfully');
    } catch (error) {
      logger.warn('⚠️  LangChain initialization failed:', error.message);
      logger.warn('⚠️  Continuing without LangChain - AI features will be limited');
      // Don't throw error - continue without AI features
    }
  }

  /**
   * Initialize Supabase Storage
   */
  async initializeSupabase() {
    try {
      supabaseManager.initialize();
      
      // Create bucket if it doesn't exist
      await supabaseManager.createBucketIfNotExists();
      
      logger.info('✅ Supabase Storage initialized successfully');
    } catch (error) {
      logger.warn('⚠️  Supabase Storage initialization failed:', error.message);
      logger.warn('⚠️  Continuing without Supabase - document upload will be disabled');
      // Don't throw error - continue without storage features
    }
  }

  /**
   * Initialize Job Queues
   */
  async initializeQueues() {
    try {
      await queueManager.initialize();
      logger.info('✅ Job queues initialized successfully');
    } catch (error) {
      logger.warn('⚠️  Job queue initialization failed:', error.message);
      logger.warn('⚠️  Continuing without job queues - background processing will be disabled');
      // Don't throw error - continue without background processing
    }
  }

  /**
   * Start Background Workers
   */
  async startWorkers() {
    try {
      // Start document processing worker
      await documentWorker.start();
      logger.info('✅ Document worker started');
      
      // Start conversation cleanup worker
      conversationCleanupWorker.start();
      logger.info('✅ Conversation cleanup worker started');
      
      logger.info('✅ All background workers started successfully');
    } catch (error) {
      logger.warn('⚠️  Worker initialization failed:', error.message);
      logger.warn('⚠️  Continuing without workers - some background processing may be unavailable');
      // Don't throw error - continue without background processing
    }
  }

  /**
   * Setup Express application middleware
   */
  setupExpress() {
    // Trust proxy for accurate IP addresses
    this.app.set('trust proxy', 1);

    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: false, // Disable for widget embedding
      crossOriginEmbedderPolicy: false, // Allow embedding
    }));

    // CORS configuration
    this.app.use(corsHandler);

    // Compression middleware
    this.app.use(compression());

    // Request logging
    if (config.isDevelopment()) {
      this.app.use(morgan('dev'));
    }
    this.app.use(requestLogger);

    // Body parsing middleware with error handling
    this.app.use(express.json({ 
      limit: '10mb',
      verify: (req, res, buf) => {
        req.rawBody = buf;
      }
    }));
    this.app.use(express.urlencoded({ 
      extended: true, 
      limit: '10mb' 
    }));

    // JSON parsing error handler
    this.app.use((error, req, res, next) => {
      if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        logger.error('JSON Parsing Error:', {
          message: error.message,
          method: req.method,
          url: req.url,
          contentType: req.get('Content-Type'),
          contentLength: req.get('Content-Length')
        });
        
        return res.status(400).json({
          success: false,
          message: 'Invalid JSON format. Please check for unescaped characters, newlines, or special characters in your request.',
          code: 'INVALID_JSON',
          details: {
            error: 'JSON parsing failed',
            hint: 'Make sure to escape newlines (\\n), quotes (\"), and other special characters in JSON strings'
          },
          timestamp: new Date().toISOString()
        });
      }
      next(error);
    });

    // Rate limiting (applied to API routes only)
    this.app.use('/api', rateLimiter);

    // **RENDER 502 FIX: Increase request/response timeouts**
    // Render's max timeout is 100s (paid) or 30s (free)
    // Set to 95s to be safe
    this.app.use((req, res, next) => {
      req.setTimeout(95000, () => {
        logger.warn('Request timeout', { 
          url: req.originalUrl, 
          method: req.method 
        });
        if (!res.headersSent) {
          res.status(504).json({
            success: false,
            message: 'Request timeout - please try again',
            code: 'REQUEST_TIMEOUT'
          });
        }
      });
      
      res.setTimeout(95000, () => {
        logger.warn('Response timeout', { 
          url: req.originalUrl, 
          method: req.method 
        });
      });
      
      next();
    });

    // Static files for widget assets
    // Serve widget files from public/widget directory
    // Add CORS headers for widget script to allow cross-origin embedding
    this.app.use('/widget', (req, res, next) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
      next();
    }, express.static('public/widget', {
      maxAge: config.widget.cacheTtl * 1000,
      etag: true,
    }));

    // Serve test HTML files from public directory
    this.app.use(express.static('public', {
      index: false, // Don't serve index.html automatically
      setHeaders: (res, path) => {
        if (path.endsWith('.html')) {
          res.setHeader('Content-Type', 'text/html; charset=UTF-8');
        }
      }
    }));

    logger.info('✅ Express middleware configured');
  }

  /**
   * Setup Socket.IO for real-time communication
   */
  setupSocketIO() {
    this.server = createServer(this.app);
    
    this.io = new Server(this.server, {
      cors: {
        origin: config.security.allowedOrigins,
        methods: ['GET', 'POST'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    // Socket.IO connection handling will be added later
    this.io.on('connection', (socket) => {
      logger.info('Socket.IO client connected:', socket.id);
      
      socket.on('disconnect', () => {
        logger.info('Socket.IO client disconnected:', socket.id);
      });
    });

    logger.info('✅ Socket.IO configured');
  }

  /**
   * Setup application routes
   */
  setupRoutes() {
    // API Documentation with dynamic server URL
    this.app.use('/api/docs', swaggerUi.serve);
    this.app.use('/api/docs', (req, res, next) => {
      // Dynamically set server URL based on request
      // Handle Render's proxy (X-Forwarded-Proto header)
      const protocol = req.get('X-Forwarded-Proto') || req.protocol || 'https';
      const host = req.get('host') || req.get('X-Forwarded-Host') || `chatbot-api-whu5.onrender.com`;
      const baseUrl = `${protocol}://${host}`;
      
      console.log('[SWAGGER] Setting server URL to:', baseUrl);
      
      // Clone swagger spec and update server URL
      const dynamicSwaggerSpec = {
        ...swaggerSpec,
        servers: [
          {
            url: baseUrl,
            description: 'Current server'
          },
          {
            url: `http://localhost:${config.server.port}`,
            description: 'Local development'
          }
        ]
      };
      
      swaggerUi.setup(dynamicSwaggerSpec, swaggerUiOptions)(req, res, next);
    });
    
    this.app.get('/api/docs.json', (req, res) => {
      // Return dynamic swagger spec with correct server URL
      const protocol = req.get('X-Forwarded-Proto') || req.protocol || 'https';
      const host = req.get('host') || req.get('X-Forwarded-Host') || `chatbot-api-whu5.onrender.com`;
      const baseUrl = `${protocol}://${host}`;
      
      const dynamicSwaggerSpec = {
        ...swaggerSpec,
        servers: [
          {
            url: baseUrl,
            description: 'Current server'
          },
          {
            url: `http://localhost:${config.server.port}`,
            description: 'Local development'
          }
        ]
      };
      
      res.setHeader('Content-Type', 'application/json');
      res.send(dynamicSwaggerSpec);
    });

    // Health check endpoint
    this.app.get('/health', this.healthCheck.bind(this));
    
    // API version endpoint
    this.app.get('/version', this.versionInfo.bind(this));
    
    // API routes
    const chatbotRoutes = require('./modules/chatbot/routes/chatbotRoutes');
    this.app.use('/api/v1/chatbots', chatbotRoutes);
    
    const chatRoutes = require('./modules/chat/routes/chatRoutes');
    this.app.use('/api/v1/chat', chatRoutes);

    // Global prompt routes (reusable system prompts)
    const globalPromptRoutes = require('./modules/globalPrompts/routes/globalPromptRoutes');
    this.app.use('/api/v1/global-prompts', globalPromptRoutes);
    
    // Document Library routes
    const libraryRoutes = require('./modules/library/routes/libraryRoutes');
    this.app.use('/api/v1/library', libraryRoutes);
    
    // Knowledge Base routes (for linking documents to chatbots)
    const knowledgeBaseRoutes = require('./modules/library/routes/knowledgeBaseRoutes');
    this.app.use('/api/v1/chatbots', knowledgeBaseRoutes);
    
    // Widget routes (public API for embedded chatbots)
    const widgetRoutes = require('./modules/widget/routes/widgetRoutes');
    this.app.use('/api/v1/widget', widgetRoutes);
    
    // Tool management routes
    const toolRoutes = require('./modules/tools/routes/toolRoutes');
    this.app.use('/api/v1/tools', toolRoutes);
    
    // Chatbot-tool integration routes
    const chatbotToolRoutes = require('./modules/tools/routes/chatbotToolRoutes');
    this.app.use('/api/v1/chatbots', chatbotToolRoutes);
    
    // Chatbot-extraction config integration routes
    const chatbotExtractionRoutes = require('./modules/extraction/routes/chatbotExtractionRoutes');
    this.app.use('/api/v1/chatbots', chatbotExtractionRoutes);
    
    // Webhook management routes
    const webhookRoutes = require('./modules/webhook/routes/webhookRoutes');
    this.app.use('/api/v1/webhooks', webhookRoutes);
    
    // Extraction config management routes
    const extractionRoutes = require('./modules/extraction/routes/extractionRoutes');
    this.app.use('/api/v1/extraction', extractionRoutes);

    // Live chat routes (staff reply to customers as a human agent)
    const liveChatRoutes = require('./modules/liveChat/routes/liveChatRoutes');
    this.app.use('/api/v1/live-chat', liveChatRoutes);
    
    // Additional routes will be added here as we build modules
    // this.app.use('/api/v1/analytics', analyticsRoutes);

    // 404 handler for API routes
    this.app.use('/api/*', (req, res) => {
      res.status(HTTP_STATUS.NOT_FOUND).json(
        createErrorResponse(MESSAGES.NOT_FOUND, 'ROUTE_NOT_FOUND')
      );
    });

    /**
     * @swagger
     * /:
     *   get:
     *     summary: Service status endpoint
     *     description: Returns basic information about the running microservice
     *     tags: [System]
     *     security: []
     *     responses:
     *       200:
     *         description: Service information retrieved successfully
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       type: object
     *                       properties:
     *                         service:
     *                           type: string
     *                           example: chatbot-microservice
     *                         version:
     *                           type: string
     *                           example: "1.0.0"
     *                         environment:
     *                           type: string
     *                           example: development
     *                         documentation:
     *                           type: string
     *                           example: http://localhost:3000/api/docs
     */
    this.app.get('/', (req, res) => {
      res.json(createApiResponse(true, 'Chatbot Microservice is running', {
        service: 'chatbot-microservice',
        version: '1.0.0',
        environment: config.server.env,
        timestamp: new Date().toISOString(),
        documentation: `http://localhost:${config.server.port}/api/docs`,
      }));
    });

    logger.info('✅ Routes configured');
  }

  /**
   * Setup error handling middleware
   */
  setupErrorHandling() {
    // Handle 404 for non-API routes
    this.app.use('*', (req, res) => {
      res.status(HTTP_STATUS.NOT_FOUND).json(
        createErrorResponse(MESSAGES.NOT_FOUND, 'ROUTE_NOT_FOUND')
      );
    });

    // Global error handler
    this.app.use((error, req, res, next) => {
      logger.logError(error, {
        method: req.method,
        url: req.originalUrl,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });

      // Handle specific error types
      if (error.name === 'ValidationError') {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse(MESSAGES.VALIDATION_ERROR, 'VALIDATION_ERROR', error.details)
        );
      }

      if (error.name === 'UnauthorizedError') {
        return res.status(HTTP_STATUS.UNAUTHORIZED).json(
          createErrorResponse(MESSAGES.UNAUTHORIZED, 'UNAUTHORIZED_ERROR')
        );
      }

      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(HTTP_STATUS.BAD_REQUEST).json(
          createErrorResponse('File too large', 'FILE_TOO_LARGE')
        );
      }

      // Default error response
      const statusCode = error.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      const message = config.isProduction() ? MESSAGES.INTERNAL_ERROR : error.message;
      
      res.status(statusCode).json(
        createErrorResponse(message, 'INTERNAL_ERROR')
      );
    });

    logger.info('✅ Error handling configured');
  }

  /**
   * @swagger
   * /health:
   *   get:
   *     summary: Health check endpoint
   *     description: Returns the health status of the microservice and all connected services
   *     tags: [System]
   *     security: []
   *     responses:
   *       200:
   *         description: Service is healthy
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 status:
   *                   type: string
   *                   example: healthy
   *                 timestamp:
   *                   type: string
   *                   format: date-time
   *                 uptime:
   *                   type: number
   *                   example: 3600.5
   *                 version:
   *                   type: string
   *                   example: "1.0.0"
   *                 environment:
   *                   type: string
   *                   example: development
   *                 services:
   *                   type: object
   *                   properties:
   *                     database:
   *                       type: boolean
   *                       example: true
   *                     redis:
   *                       type: boolean
   *                       example: true
   *                     databaseStats:
   *                       type: object
   *                       properties:
   *                         connected:
   *                           type: boolean
   *                         connectionInfo:
   *                           type: object
   *                         tableCount:
   *                           type: number
   *       503:
   *         description: Service is unhealthy
   *         content:
   *           application/json:
   *             schema:
   *               $ref: '#/components/schemas/ErrorResponse'
   */
  async healthCheck(req, res) {
    try {
      // **RENDER 502 FIX: Simplified health check for faster response**
      // Use ?detailed=true query param for full health check
      const isDetailed = req.query.detailed === 'true';

      const health = {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: '1.0.0',
        environment: config.server.env,
        services: {
          database: prismaManager.isHealthy(),
          redis: redisManager.isHealthy(),
          langchain: langchainManager.isInitialized,
          supabase: supabaseManager.isInitialized,
          queues: queueManager.isInitialized,
          workers: {
            document: documentWorker.isRunning,
            conversationCleanup: conversationCleanupWorker.isRunning,
          },
        },
      };

      // Only add detailed service information if requested (slower)
      if (isDetailed) {
        if (prismaManager.isHealthy()) {
          const dbStats = await prismaManager.getStats();
          health.services.databaseStats = dbStats;
        }

        if (redisManager.isHealthy()) {
          const redisStats = await redisManager.getStats();
          health.services.redisStats = redisStats;
        }

        if (langchainManager.isInitialized) {
          const langchainHealth = await langchainManager.healthCheck();
          health.services.langchainStats = langchainHealth;
        }

        if (supabaseManager.isInitialized) {
          const supabaseHealth = await supabaseManager.healthCheck();
          health.services.supabaseStats = supabaseHealth;
        }

        if (queueManager.isInitialized) {
          const queueHealth = await queueManager.healthCheck();
          health.services.queueStats = queueHealth;
        }

        if (documentWorker.isRunning || conversationCleanupWorker.isRunning) {
          health.services.workerStats = {};
          
          if (documentWorker.isRunning) {
            const documentWorkerStatus = await documentWorker.getStatus();
            health.services.workerStats.document = documentWorkerStatus;
          }
          
          if (conversationCleanupWorker.isRunning) {
            const cleanupWorkerStatus = conversationCleanupWorker.getStatus();
            health.services.workerStats.conversationCleanup = cleanupWorkerStatus;
          }
        }
      }

      // Determine overall health status
      const isHealthy = health.services.database; // Redis is optional
      health.status = isHealthy ? 'healthy' : 'unhealthy';

      const statusCode = isHealthy ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE;
      
      res.status(statusCode).json(health);
      
    } catch (error) {
      logger.error('Health check error:', error);
      res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: 'Health check failed',
      });
    }
  }

  /**
   * @swagger
   * /version:
   *   get:
   *     summary: Get service version information
   *     description: Returns version details of the microservice and runtime environment
   *     tags: [System]
   *     security: []
   *     responses:
   *       200:
   *         description: Version information retrieved successfully
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 service:
   *                   type: string
   *                   example: chatbot-microservice
   *                 version:
   *                   type: string
   *                   example: "1.0.0"
   *                 apiVersion:
   *                   type: string
   *                   example: v1
   *                 environment:
   *                   type: string
   *                   example: development
   *                 nodeVersion:
   *                   type: string
   *                   example: v22.16.0
   *                 timestamp:
   *                   type: string
   *                   format: date-time
   */
  versionInfo(req, res) {
    res.json({
      service: 'chatbot-microservice',
      version: '1.0.0',
      apiVersion: config.server.apiVersion,
      environment: config.server.env,
      nodeVersion: process.version,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Start the server
   */
  async start() {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      // Ensure server is created (should be created in setupSocketIO during initialize)
      if (!this.server) {
        throw new Error('Server not initialized. setupSocketIO() must be called before start().');
      }

      const port = config.server.port || process.env.PORT || 3000;
      console.log(`[SERVER] Starting server on port ${port}...`);
      console.log(`[SERVER] Server object exists:`, !!this.server);
      logger.info(`Starting server on port ${port}...`);
      
      // Listen on 0.0.0.0 to accept connections from all network interfaces (required for Render)
      this.server.listen(port, '0.0.0.0', () => {
        console.log(`[SERVER] ✅✅✅ Server is now listening on port ${port}!`);
        console.log(`[SERVER] Server address:`, this.server.address());
        logger.info(`🚀 Chatbot Microservice started successfully`);
        logger.info(`📊 Environment: ${config.server.env}`);
        logger.info(`🌐 Server running on port ${port}`);
        logger.info(`🔗 Health check: http://localhost:${port}/health`);
        logger.info(`📖 API docs: http://localhost:${port}/api/docs`);
        
        if (config.widget.cdnUrl) {
          logger.info(`🎨 Widget CDN: ${config.widget.cdnUrl}`);
        }
      });
      
      // Handle server errors
      this.server.on('error', (error) => {
        logger.error('Server error:', error);
        if (error.code === 'EADDRINUSE') {
          logger.error(`Port ${port} is already in use`);
        }
        process.exit(1);
      });

      // Graceful shutdown handling
      this.setupGracefulShutdown();
      
    } catch (error) {
      logger.error('❌ Failed to start server:', error);
      process.exit(1);
    }
  }

  /**
   * Setup graceful shutdown handling
   */
  setupGracefulShutdown() {
    const gracefulShutdown = async (signal) => {
      logger.info(`Received ${signal}, starting graceful shutdown...`);
      
      try {
        // Close server
        if (this.server) {
          await new Promise((resolve) => {
            this.server.close(resolve);
          });
          logger.info('✅ HTTP server closed');
        }

        // Close Socket.IO
        if (this.io) {
          this.io.close();
          logger.info('✅ Socket.IO server closed');
        }

        // Close database connection
        await prismaManager.disconnect();
        
        // Close Redis connection
        await redisManager.disconnect();

        // Stop background workers
        if (documentWorker.isRunning) {
          await documentWorker.stop();
          logger.info('✅ Document worker stopped');
        }
        
        if (conversationCleanupWorker.isRunning) {
          conversationCleanupWorker.stop();
          logger.info('✅ Conversation cleanup worker stopped');
        }
        
        logger.info('✅ All background workers stopped');

        // Close job queues
        if (queueManager.isInitialized) {
          await queueManager.close();
          logger.info('✅ Job queues closed');
        }
        
        logger.info('✅ Graceful shutdown completed');
        process.exit(0);
        
      } catch (error) {
        logger.error('❌ Error during graceful shutdown:', error);
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    
    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      gracefulShutdown('unhandledRejection');
    });
  }

  /**
   * Get Express app instance
   */
  getApp() {
    return this.app;
  }

  /**
   * Get Socket.IO instance
   */
  getIO() {
    return this.io;
  }
}

// Create and export microservice instance
const microservice = new ChatbotMicroservice();

// Start the microservice if this file is run directly
if (require.main === module) {
  // Use console.log for critical startup messages (works even if logger fails)
  console.log('[STARTUP] Starting application...');
  console.log('[STARTUP] NODE_ENV:', process.env.NODE_ENV || 'not set');
  console.log('[STARTUP] PORT:', process.env.PORT || 'not set');
  
  microservice.start().catch((error) => {
    console.error('[STARTUP ERROR] Failed to start microservice:', error);
    console.error('[STARTUP ERROR] Stack:', error.stack);
    try {
      logger.error('Failed to start microservice:', error);
    } catch (logError) {
      console.error('[STARTUP ERROR] Logger also failed:', logError);
    }
    process.exit(1);
  });
}

module.exports = microservice;
