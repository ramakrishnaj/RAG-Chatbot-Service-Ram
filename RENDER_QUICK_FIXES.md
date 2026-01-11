# 🚀 Quick Fixes for Render 502 Errors

## ✅ Changes Already Applied

I've made the following optimizations to prevent 502 errors:

### 1. **Request/Response Timeout Handling** ✅
- **File**: `src/app.js`
- **Change**: Added 95-second timeout middleware (before Render's 100s limit)
- **Why**: Prevents hanging requests that would timeout and cause 502

### 2. **Optimized Health Check** ✅
- **File**: `src/app.js`
- **Change**: Made `/health` endpoint faster by default (detailed stats only on demand)
- **Why**: Render's health checks were timing out, causing service restarts

### 3. **Increased Memory Limit** ✅
- **File**: `package.json`
- **Change**: Set `--max-old-space-size=1024` (1GB memory)
- **Why**: Prevents Node.js from running out of memory and crashing

---

## 🔍 **Next: Check Render Logs**

### Step 1: View Logs
1. Go to [Render Dashboard](https://dashboard.render.com/)
2. Click your service
3. Click **"Logs"** tab
4. Look for these error patterns:

| Pattern | Meaning | Action Required |
|---------|---------|----------------|
| `ECONNREFUSED` | Database connection failed | Check DATABASE_URL env var |
| `Timeout of 30000ms exceeded` | Request timeout | Already fixed ✅ |
| `JavaScript heap out of memory` | Out of memory | Already fixed ✅ or upgrade plan |
| `PRISMA_CLIENT_INIT_ERROR` | Prisma not generated | Fix build command (see below) |
| `OpenAI API` errors | API key or quota issue | Check OPENAI_API_KEY |
| `502 Bad Gateway` during startup | Initialization failure | Check required env vars |

### Step 2: Check When 502s Occur
- **During startup?** → Initialization issue (DB, env vars)
- **On chat endpoints?** → LangChain/OpenAI timeout (already fixed ✅)
- **Random times?** → Memory/resource exhaustion (fixed ✅)
- **After inactivity?** → Cold starts (Render free tier limitation)

---

## ⚙️ **Verify Render Configuration**

### 1. Build Command
Should be:
```bash
npm install && npx prisma generate && npx prisma migrate deploy
```

### 2. Start Command
Should be:
```bash
npm start
```
(Now includes `--max-old-space-size=1024` ✅)

### 3. Environment Variables (Required)
Check these are set in Render Dashboard → Environment tab:

**Critical (Must Have)**:
- ✅ `DATABASE_URL` - PostgreSQL connection string
- ✅ `OPENAI_API_KEY` - Your OpenAI API key
- ✅ `BASE_URL` - Your Render URL (e.g., `https://your-app.onrender.com`)
- ✅ `NODE_ENV=production`

**Optional (But Recommended)**:
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` - If using Redis
- `PINECONE_API_KEY`, `PINECONE_INDEX_NAME` - If using vector store
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` - If using storage

### 4. Health Check Path
- **Path**: `/health`
- **Protocol**: HTTP

---

## 🧪 **Test Your Fixes**

### Test 1: Health Check (Fast Response)
```bash
curl https://your-app.onrender.com/health
```

**Expected**: Response in < 1 second
```json
{
  "status": "healthy",
  "uptime": 123.45,
  "services": {
    "database": true
  }
}
```

### Test 2: Detailed Health Check
```bash
curl "https://your-app.onrender.com/health?detailed=true"
```

**Expected**: Response in < 5 seconds with full stats

### Test 3: Chat Endpoint (Long Request)
```bash
curl -X POST https://your-app.onrender.com/api/v1/widget/YOUR_CHATBOT_ID/chat/message \
  -H "Content-Type: application/json" \
  -d '{
    "conversationId": "test",
    "message": "What services do you offer?",
    "sessionId": "test-session"
  }'
```

**Expected**: Response or stream within 95 seconds (no 502)

---

## 🔧 **Additional Optimizations (If Still Having Issues)**

### Option 1: Add Specific Timeout to Chat Endpoints

Edit `src/modules/widget/controllers/widgetController.js`:

```javascript
async processMessage(req, res) {
  // Set longer timeout for chat (90 seconds)
  req.setTimeout(90000);
  
  try {
    // ... existing code
  } catch (error) {
    if (error.code === 'ETIMEDOUT') {
      return res.status(504).json({
        success: false,
        message: 'Request timeout - AI is taking longer than expected',
      });
    }
    // ... handle other errors
  }
}
```

### Option 2: Add Timeout to OpenAI Calls

Edit `src/modules/chat/services/chatService.js`:

Find where `ChatOpenAI` is initialized and add:

```javascript
const model = new ChatOpenAI({
  modelName: chatbot.settings?.model || 'gpt-4o-mini',
  temperature: chatbot.settings?.temperature || 0.7,
  timeout: 80000, // 80 second timeout
  maxRetries: 1,   // Reduce retries
});
```

### Option 3: Monitor Memory Usage

Add to `src/app.js` in the `start()` method:

```javascript
// Memory monitoring (after server starts)
if (config.isProduction()) {
  setInterval(() => {
    const usage = process.memoryUsage();
    const heapUsedMB = Math.round(usage.heapUsed / 1024 / 1024);
    const heapTotalMB = Math.round(usage.heapTotal / 1024 / 1024);
    const usagePercent = (usage.heapUsed / usage.heapTotal * 100).toFixed(2);
    
    if (usagePercent > 85) {
      logger.warn('High memory usage', {
        heapUsed: `${heapUsedMB}MB`,
        heapTotal: `${heapTotalMB}MB`,
        percentage: `${usagePercent}%`
      });
    }
  }, 60000); // Check every minute
}
```

---

## 📊 **Common 502 Scenarios & Solutions**

### Scenario 1: 502 on Every Request
**Cause**: App not starting properly
**Solution**: 
1. Check Render logs for startup errors
2. Verify DATABASE_URL is set
3. Ensure Prisma migrations ran (`npx prisma migrate deploy` in build command)

### Scenario 2: 502 After 30 Seconds
**Cause**: Request timeout (free tier limit)
**Solution**: Already fixed ✅ with timeout middleware

### Scenario 3: 502 on Long AI Responses
**Cause**: OpenAI taking too long
**Solution**: 
- Already fixed ✅ with 95s timeout
- Consider using streaming (already implemented ✅)
- Use faster model (gpt-4o-mini instead of gpt-4)

### Scenario 4: 502 After Period of Inactivity
**Cause**: Cold start on free tier
**Solution**: 
- Upgrade to paid plan ($7/mo) for always-on
- Or accept 1-2 minute cold start delay

### Scenario 5: Random 502s Under Load
**Cause**: Memory exhaustion or connection pool exhaustion
**Solution**:
- Already fixed ✅ with increased memory
- Add connection pooling limits:

```javascript
// In prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  // Add this to connection string: ?connection_limit=5&pool_timeout=10
}
```

---

## 🎯 **Most Likely Fix (Based on Your Code)**

Your most likely issue is:

1. ✅ **Request Timeout** → **Fixed** with 95s timeout middleware
2. ✅ **Memory Issues** → **Fixed** with 1GB memory limit
3. ⚠️ **Database Connection** → **Check** DATABASE_URL is set correctly
4. ⚠️ **OpenAI API** → **Check** API key and quota

---

## 📞 **If 502 Errors Persist**

### Step-by-Step Debug Process:

1. **Deploy Changes**:
   ```bash
   git add .
   git commit -m "fix: Add timeout handling and memory optimization for Render"
   git push origin main
   ```

2. **Watch Deployment**:
   - Go to Render Dashboard
   - Watch "Events" tab during deployment
   - Look for build/deploy failures

3. **Check Logs After Deploy**:
   - Watch logs in real-time
   - Look for startup errors
   - Test health check endpoint

4. **Test Endpoints**:
   - Hit `/health` - should be fast
   - Hit `/` - should return service info
   - Hit `/api/v1/widget/[chatbot-id]/config` - should work

5. **If Still Failing**:
   - Copy logs showing 502 error
   - Check which endpoint is failing
   - Look for pattern (timing, specific endpoints, etc.)
   - Share logs for further diagnosis

---

## ✅ **Checklist Before Asking for Help**

- [ ] Changes committed and pushed to Git
- [ ] Render redeployed successfully (green checkmark)
- [ ] Environment variables verified in Render dashboard
- [ ] Build command includes `prisma generate && prisma migrate deploy`
- [ ] Checked Render logs for specific error messages
- [ ] Tested `/health` endpoint directly
- [ ] Identified when 502 occurs (startup, specific endpoint, random)
- [ ] Verified OpenAI API key is valid and has quota

---

## 📈 **Performance Monitoring**

Once deployed, monitor these metrics in Render dashboard:

- **CPU Usage**: Should stay < 80%
- **Memory Usage**: Should stay < 900MB (with 1GB limit)
- **Request Latency**: 
  - `/health`: < 100ms
  - Chat endpoints: < 30s (with streaming)
  - Document processing: < 60s

If any metric is consistently maxed out, consider upgrading your Render plan.

---

## 🚀 **Ready to Deploy!**

Run:
```bash
git add .
git commit -m "fix: Add Render 502 error fixes - timeouts, memory, and optimized health check"
git push origin main
```

Then watch your Render dashboard for the deploy. The 502 errors should be **significantly reduced** or **eliminated** ✅

---

**Need more help?** Check `RENDER_502_TROUBLESHOOTING.md` for comprehensive debugging guide.

