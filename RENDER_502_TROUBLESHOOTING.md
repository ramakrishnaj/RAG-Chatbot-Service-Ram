# 502 Error Troubleshooting Guide for Render

## Common Causes & Solutions

### 1. ⏱️ **REQUEST TIMEOUT (Most Common)**

**Problem**: Render's default HTTP timeout is **30 seconds**. Your application might be timing out on:
- Long-running LangChain/OpenAI API calls
- RAG document retrieval operations
- Tool execution
- Streaming responses with complex processing

**Solutions**:

#### A. Add Request Timeout Configuration
Add to `src/app.js` in `setupExpress()`:

```javascript
// Set server timeout (Render max is 100s for paid plans, 30s for free)
this.app.use((req, res, next) => {
  req.setTimeout(95000); // 95 seconds
  res.setTimeout(95000);
  next();
});
```

#### B. Implement Response Timeouts in Long Operations
In `chatService.js`, add timeouts to LangChain calls:

```javascript
// Wrap with timeout
const responsePromise = agentExecutor.invoke(input);
const timeoutPromise = new Promise((_, reject) => 
  setTimeout(() => reject(new Error('Response timeout')), 25000)
);

const response = await Promise.race([responsePromise, timeoutPromise]);
```

#### C. For Streaming: Send Keep-Alive Headers
Already implemented, but ensure:
```javascript
res.setHeader('X-Accel-Buffering', 'no');
res.setHeader('Connection', 'keep-alive');
```

---

### 2. 💾 **MEMORY ISSUES**

**Problem**: Node.js default memory limit is 512MB on free tier. Your app might crash due to:
- Large document processing
- Prisma query results
- LangChain embeddings in memory

**Solutions**:

#### A. Add to `package.json`:
```json
{
  "scripts": {
    "start": "node --max-old-space-size=1024 src/app.js"
  }
}
```

#### B. Implement Memory Monitoring
Add to `src/app.js`:

```javascript
// Monitor memory usage
setInterval(() => {
  const usage = process.memoryUsage();
  if (usage.heapUsed / usage.heapTotal > 0.9) {
    logger.warn('High memory usage detected', {
      heapUsed: Math.round(usage.heapUsed / 1024 / 1024) + 'MB',
      heapTotal: Math.round(usage.heapTotal / 1024 / 1024) + 'MB',
    });
  }
}, 60000); // Check every minute
```

---

### 3. 🗄️ **DATABASE CONNECTION ISSUES**

**Problem**: 
- Prisma connection pool exhaustion
- Database connection timeout
- Long-running queries

**Solutions**:

#### A. Update `prisma/schema.prisma`:
```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  // Add connection pooling
  relationMode = "prisma"
}

generator client {
  provider = "prisma-client-js"
  // Optimize for serverless
  previewFeatures = ["fullTextSearch", "fullTextIndex"]
  binaryTargets = ["native", "linux-musl-openssl-3.0.x"]
}
```

#### B. Add Connection Timeout in `src/config/prisma.js`:
```javascript
this.prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL + '?connection_limit=5&pool_timeout=10',
    },
  },
  // ... rest of config
});
```

#### C. Add Query Timeout
```javascript
await this.prisma.$queryRaw`SET statement_timeout = 25000`; // 25 seconds
```

---

### 4. 🚨 **APPLICATION CRASHES**

**Problem**: Unhandled errors causing app to crash and restart, showing 502 during restart.

**Solutions**:

#### A. Check Render Logs
```bash
# Look for these patterns:
- "Uncaught Exception"
- "Unhandled Rejection"
- "SIGTERM"
- "Out of memory"
- "Database connection failed"
```

#### B. Add Comprehensive Error Handling
Already implemented in `app.js`, but verify:
```javascript
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  // Don't exit immediately - try to handle gracefully
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection:', { reason, promise });
  // Log but continue
});
```

#### C. Add Try-Catch to All Async Routes
Check `src/modules/*/controllers/*.js` for missing try-catch blocks.

---

### 5. 🔌 **EXTERNAL API FAILURES**

**Problem**: 
- OpenAI API timeout
- Webhook calls timing out
- Pinecone connection failures

**Solutions**:

#### A. Add Timeout to All External Calls
```javascript
// OpenAI
const model = new ChatOpenAI({
  timeout: 25000, // 25 seconds
  maxRetries: 1,
});

// Webhook
const response = await fetch(webhookUrl, {
  method: 'GET',
  timeout: 5000, // 5 seconds
  signal: AbortSignal.timeout(5000),
});
```

#### B. Implement Circuit Breaker Pattern
```javascript
let openAIFailures = 0;
const MAX_FAILURES = 3;

if (openAIFailures >= MAX_FAILURES) {
  throw new Error('OpenAI service temporarily unavailable');
}

try {
  const result = await openAI.call();
  openAIFailures = 0; // Reset on success
} catch (error) {
  openAIFailures++;
  throw error;
}
```

---

### 6. ⚙️ **ENVIRONMENT VARIABLES MISSING**

**Problem**: Missing critical env vars cause initialization failures.

**Solutions**:

#### A. Add Validation at Startup
Create `src/utils/validateEnv.js`:
```javascript
const requiredEnvVars = [
  'DATABASE_URL',
  'OPENAI_API_KEY',
  'BASE_URL',
];

const optionalEnvVars = [
  'REDIS_HOST',
  'PINECONE_API_KEY',
  'SUPABASE_URL',
];

function validateEnv() {
  const missing = requiredEnvVars.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    throw new Error(`Missing required env vars: ${missing.join(', ')}`);
  }
  
  const missingOptional = optionalEnvVars.filter(key => !process.env[key]);
  if (missingOptional.length > 0) {
    console.warn(`⚠️  Missing optional env vars: ${missingOptional.join(', ')}`);
  }
}

module.exports = { validateEnv };
```

Import and call in `src/app.js`:
```javascript
const { validateEnv } = require('./utils/validateEnv');

// In constructor or initialize()
validateEnv();
```

#### B. Check Render Dashboard
1. Go to Render Dashboard
2. Click your service
3. Go to **Environment** tab
4. Verify all required variables are set
5. Check for typos in variable names

---

### 7. 🔄 **HEALTH CHECK FAILURES**

**Problem**: Render's health check endpoint timing out or failing.

**Solutions**:

#### A. Verify Health Check Endpoint
Your current health check at `/health` should be fast. Ensure it doesn't query heavy resources:

```javascript
healthCheck(req, res) {
  // Keep it simple and fast
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    // Don't check DB/Redis here - too slow
  };
  res.json(health);
}
```

#### B. Set Health Check Path in Render
In Render Dashboard:
- **Health Check Path**: `/health`
- **Health Check Protocol**: HTTP

---

### 8. 📦 **BUILD/DEPLOYMENT ISSUES**

**Problem**: 
- Missing dependencies
- Prisma client not generated
- Wrong Node version

**Solutions**:

#### A. Ensure Build Command in Render
```bash
# Build Command:
npm install && npx prisma generate && npx prisma migrate deploy
```

#### B. Verify `package.json` engines:
```json
{
  "engines": {
    "node": ">=18.0.0",
    "npm": ">=8.0.0"
  }
}
```

#### C. Check for Native Dependencies
If using `pdf-parse` or other native modules, ensure they're compiled for Linux:
```json
{
  "prisma": {
    "seed": "node prisma/seed.js"
  }
}
```

---

## 🔍 How to Debug on Render

### 1. **View Real-Time Logs**
```bash
# In Render Dashboard:
- Go to your service
- Click "Logs" tab
- Look for errors during:
  * Startup ([INIT], [PRISMA], [REDIS])
  * Request handling
  * Before 502 errors
```

### 2. **Check for Common Error Patterns**

| Log Pattern | Likely Cause | Solution |
|------------|--------------|----------|
| `ECONNREFUSED` | Database connection failed | Check DATABASE_URL |
| `Timeout of 30000ms exceeded` | Request timeout | Implement timeouts |
| `JavaScript heap out of memory` | Memory limit | Increase memory or optimize |
| `Port 3000 is already in use` | Multiple instances | Render auto-manages this |
| `PRISMA_CLIENT_INIT_ERROR` | Prisma not generated | Fix build command |

### 3. **Test Locally with Production Settings**
```bash
# Set env vars to match Render
export NODE_ENV=production
export DATABASE_URL="your_render_db_url"
export OPENAI_API_KEY="your_key"

# Run with same memory limit as Render
node --max-old-space-size=512 src/app.js
```

### 4. **Monitor Service Metrics**
In Render Dashboard:
- **Metrics** tab shows:
  * CPU usage
  * Memory usage
  * Request latency
  * Error rates

---

## 🚀 Quick Fixes to Try Now

### Option 1: Increase Timeout (Immediate)
Add to `src/app.js` after `this.app = express()`:

```javascript
// Increase timeouts
this.app.use((req, res, next) => {
  req.setTimeout(95000);
  res.setTimeout(95000);
  next();
});
```

### Option 2: Add Graceful Timeout Handler
In `src/modules/chat/controllers/chatController.js` and `widgetController.js`:

```javascript
async processMessage(req, res) {
  // Set timeout for this specific endpoint
  req.setTimeout(90000); // 90 seconds for chat
  
  try {
    // ... existing code
  } catch (error) {
    if (error.code === 'ETIMEDOUT') {
      return res.status(504).json({
        success: false,
        message: 'Request timeout - please try again',
      });
    }
    throw error;
  }
}
```

### Option 3: Optimize Streaming Response
In `chatService.js` `streamResponse()`:

```javascript
// Add timeout per chunk
const CHUNK_TIMEOUT = 30000;
let lastChunkTime = Date.now();

for await (const chunk of stream) {
  if (Date.now() - lastChunkTime > CHUNK_TIMEOUT) {
    logger.error('Stream chunk timeout');
    break;
  }
  
  // ... process chunk
  lastChunkTime = Date.now();
}
```

---

## ✅ Recommended Steps (In Order)

1. **Check Render Logs** - Identify the exact error
2. **Verify Environment Variables** - Ensure all required vars are set
3. **Increase Timeouts** - Add timeout configuration
4. **Optimize Database Queries** - Add indexes, limit results
5. **Monitor Memory** - Add memory monitoring
6. **Test External APIs** - Verify OpenAI, Pinecone connectivity
7. **Implement Graceful Degradation** - Handle failures without crashing

---

## 📞 Next Steps

If 502 errors persist:

1. **Check Render Status**: https://status.render.com/
2. **Upgrade Render Plan**: Free tier has limitations
3. **Contact Render Support**: Share logs and service ID
4. **Enable Render Metrics**: For detailed performance data

---

## 🎯 Most Likely Culprits (Based on Your Code)

1. ✅ **LangChain streaming timeout** - Long AI responses
2. ✅ **Database query timeout** - Complex conversation history queries
3. ✅ **Memory exhaustion** - Document processing + embeddings
4. ✅ **Webhook timeout** - External API calls blocking response
5. ✅ **OpenAI API timeout** - Slow AI model responses

**Recommended Immediate Action**: Add comprehensive timeout handling and monitor Render logs to pinpoint the exact failure.

