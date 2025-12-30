# Multipart Form Data Fix - Summary

## Problem Statement

A tool was created to check appointment availability that required sending `multipart/form-data` requests, but it was failing with a 403 Forbidden error.

### Original Issue:
- Tool config had `bodyFormat: "form"` which creates `application/x-www-form-urlencoded`
- The API endpoint required `multipart/form-data` format
- The `form-data` package's FormData wasn't compatible with Node.js's native `fetch`

### Postman Test (Working):
```bash
curl --location 'https://voicemail.atrium.app/autoopsdemo/appt-availability.php' \
--form 'date="2026-01-20"' \
--form 'service_check="Oil change"'
```

---

## Solution Implemented

### 1. Fixed Tool Configuration

**Changed:**
```json
{
  "config": {
    "bodyFormat": "form",  // ❌ Wrong - creates URL-encoded
    "contentType": "multipart/form-data"
  }
}
```

**To:**
```json
{
  "config": {
    "bodyFormat": "multipart"  // ✅ Correct - creates multipart/form-data
  }
}
```

**Key Difference:**
- `bodyFormat: "form"` → `application/x-www-form-urlencoded` (URLSearchParams)
- `bodyFormat: "multipart"` → `multipart/form-data` (FormData with boundary)

---

### 2. Fixed FormData Implementation

**Problem:**
- The `form-data` npm package creates a FormData object that isn't compatible with Node.js's native `fetch` API
- Native `fetch` (Node.js 18+) expects native FormData or compatible formats

**Solution:**
Updated `src/services/externalToolExecutor.js` to use native FormData when available:

```javascript
// Before: Always used form-data package
const FormData = require('form-data');

// After: Use native FormData (Node.js 18+) with fallback
let FormData;
if (globalThis.FormData) {
  // Use native FormData (Node.js 18+)
  FormData = globalThis.FormData;
} else {
  // Fallback to form-data package (older Node.js versions)
  try {
    FormData = require('form-data');
  } catch (e) {
    logger.warn('FormData not available, multipart support may be limited');
    FormData = null;
  }
}
```

**Why This Matters:**
- Native FormData works seamlessly with `fetch`
- Automatically sets `Content-Type` header with boundary
- No manual header manipulation needed
- Better performance and compatibility

---

### 3. Updated Multipart Serialization Logic

**Before:**
```javascript
serializeMultipartBody(bodyParams, contentType) {
  const formData = new FormData(); // form-data package
  this.flattenToMultipart(bodyParams, formData);
  const headers = formData.getHeaders(); // Only works with form-data package
  
  return {
    body: formData,
    headers: {
      ...headers,
      'Content-Type': contentType || headers['content-type']
    }
  };
}
```

**After:**
```javascript
serializeMultipartBody(bodyParams, contentType) {
  if (!FormData) {
    throw new Error('FormData is not available. Node.js 18+ required for multipart support.');
  }
  
  const formData = new FormData();
  this.flattenToMultipart(bodyParams, formData);
  
  // Check if using native FormData (Node.js 18+) or form-data package
  const isNativeFormData = typeof formData.getHeaders !== 'function';
  
  if (isNativeFormData) {
    // Native FormData - fetch will automatically set Content-Type with boundary
    // Don't set Content-Type manually, let fetch handle it
    return {
      body: formData,
      headers: {} // fetch will set Content-Type automatically
    };
  } else {
    // form-data package - get headers with boundary
    const headers = formData.getHeaders();
    return {
      body: formData,
      headers: {
        ...headers,
        'Content-Type': contentType || headers['content-type']
      }
    };
  }
}
```

**Key Changes:**
1. Detects whether using native FormData or form-data package
2. For native FormData: Let `fetch` handle Content-Type automatically
3. For form-data package: Manually set headers with boundary
4. Better error handling

---

### 4. Enhanced Error Handling

Added better error logging to capture 403 and other error responses:

```javascript
// For error responses, capture error text first before parsing
if (!success) {
  try {
    // Clone response to read error text without consuming the stream
    const responseClone = response.clone();
    errorText = await responseClone.text();
  } catch (e) {
    // Fallback if cloning fails
    try {
      errorText = await response.text();
    } catch (e2) {
      errorText = null;
    }
  }
  
  logger.error('Tool execution failed', {
    toolId: tool.id,
    toolName: tool.name,
    status: response.status,
    statusText: response.statusText,
    errorText: errorText ? errorText.substring(0, 500) : 'Unable to read error response',
    contentType: responseContentType
  });
}
```

**Benefits:**
- Captures actual error messages from API responses
- Helps debug 403, 400, and other error codes
- Logs full error details for troubleshooting

---

## Technical Details

### How Multipart Form Data Works

1. **FormData Creation:**
   ```javascript
   const formData = new FormData();
   formData.append('date', '2026-01-20');
   formData.append('service_check', 'Oil Change');
   ```

2. **Request Headers:**
   - Native FormData: `fetch` automatically sets:
     ```
     Content-Type: multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW
     ```
   - form-data package: Must manually get headers:
     ```javascript
     const headers = formData.getHeaders();
     // Returns: { 'content-type': 'multipart/form-data; boundary=...' }
     ```

3. **Request Body:**
   ```
   ------WebKitFormBoundary7MA4YWxkTrZu0gW
   Content-Disposition: form-data; name="date"

   2026-01-20
   ------WebKitFormBoundary7MA4YWxkTrZu0gW
   Content-Disposition: form-data; name="service_check"

   Oil Change
   ------WebKitFormBoundary7MA4YWxkTrZu0gW--
   ```

### Body Format Comparison

| Format | `bodyFormat` | Content-Type | Serialization Method |
|--------|--------------|--------------|---------------------|
| JSON | `"json"` | `application/json` | `JSON.stringify()` |
| Form URL-encoded | `"form"` | `application/x-www-form-urlencoded` | `URLSearchParams` |
| **Multipart** | **`"multipart"`** | **`multipart/form-data`** | **`FormData`** |
| Raw text | `"raw"` | `text/plain` (or custom) | String conversion |
| XML | `"xml"` | `application/xml` | XML string generation |

---

## Results

### Before Fix:
```
❌ Status: 403 Forbidden
❌ Error: undefined
❌ Request format: application/x-www-form-urlencoded
```

### After Fix:
```
✅ Status: 200 OK
✅ Success: true
✅ Response: Full appointment availability data
✅ Request format: multipart/form-data (matches Postman curl)
```

### Logs Confirmation:
```json
{
  "isNativeFormData": true,  // ✅ Using native FormData
  "success": true,
  "status": 200,
  "duration": 1411
}
```

---

## Files Modified

1. **`src/services/externalToolExecutor.js`**
   - Updated FormData initialization to use native FormData
   - Enhanced `serializeMultipartBody()` to handle both native and package FormData
   - Improved error handling and logging

---

## Key Takeaways

1. **Body Format Matters:**
   - `bodyFormat: "form"` ≠ `multipart/form-data`
   - Use `bodyFormat: "multipart"` for multipart requests

2. **Native FormData is Better:**
   - Works seamlessly with `fetch`
   - Automatically handles Content-Type headers
   - Better performance
   - Requires Node.js 18+

3. **Error Handling:**
   - Always capture error response bodies for debugging
   - Log full error details including status codes and messages

4. **Testing:**
   - Compare with working Postman/curl requests
   - Verify Content-Type headers match
   - Check request body format matches API expectations

---

## Current Status

✅ **Tool is now working correctly**
- Sends multipart/form-data requests
- Receives 200 OK responses
- Returns appointment availability data
- LLM generates proper responses

The appointment availability tool is fully functional and ready for production use!

