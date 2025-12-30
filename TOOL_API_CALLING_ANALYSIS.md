# Tool API Calling - Current Implementation Analysis

## Overview

This document analyzes how our tools (external API endpoints) are currently handled and what's missing for comprehensive API support.

---

## ✅ What We Currently Support

### 1. **HTTP Methods**
- ✅ GET
- ✅ POST
- ✅ PUT
- ✅ PATCH
- ✅ DELETE

**Implementation:** Line 63 in `externalToolExecutor.js`
```javascript
method: tool.method || 'POST',
```

### 2. **Parameter Locations**

#### ✅ Query Parameters
- **Location:** URL query string
- **Example:** `?city=London&units=metric`
- **Implementation:** Lines 88-89, 125-132
- **How it works:**
  - Parameters with `x-parameter-location: "query"` go to query string
  - Auto-detected for GET/DELETE methods
  - Properly URL-encoded

#### ✅ Path Parameters
- **Location:** URL path segments
- **Example:** `/users/{userId}/profile` → `/users/123/profile`
- **Implementation:** Lines 94-95, 114-123
- **How it works:**
  - Supports `{key}` and `:key` patterns
  - Parameters with `x-parameter-location: "path"` are substituted
  - Properly URL-encoded

#### ✅ Header Parameters
- **Location:** HTTP headers
- **Example:** `X-API-Key: value`
- **Implementation:** Lines 97-98, 139-145
- **How it works:**
  - Parameters with `x-parameter-location: "header"` go to headers
  - Merged with tool's default headers

#### ✅ Body Parameters
- **Location:** Request body
- **Implementation:** Lines 91-92, 134-137
- **How it works:**
  - Parameters with `x-parameter-location: "body"` go to body
  - Auto-detected for POST/PUT/PATCH methods

### 3. **Content-Type Handling**

#### ✅ JSON (application/json) - CURRENTLY HARDCODED
- **Request:** Always sends `Content-Type: application/json`
- **Body:** Always `JSON.stringify(bodyParams)`
- **Response:** Parses JSON if `content-type` includes `application/json`
- **Implementation:** Lines 65, 136, 162-163

**Current Code:**
```javascript
// Line 65: Hardcoded Content-Type
headers: {
  'Content-Type': 'application/json',
  ...tool.headers  // Can override, but default is JSON
}

// Line 136: Always JSON stringify
if (Object.keys(bodyParams).length > 0 && ['POST', 'PUT', 'PATCH'].includes(requestConfig.method)) {
  requestConfig.body = JSON.stringify(bodyParams);
}
```

### 4. **Response Parsing**

#### ✅ JSON Response
- Parses if `content-type` includes `application/json`
- **Implementation:** Lines 162-163

#### ✅ Text Response (Fallback)
- Falls back to text if not JSON
- **Implementation:** Lines 164-169

---

## ❌ What's Missing

### 1. **Form Data (application/x-www-form-urlencoded)**

**Not Supported:**
- Cannot send form-encoded data
- No support for `application/x-www-form-urlencoded`

**What's Needed:**
```javascript
// Should support:
Content-Type: application/x-www-form-urlencoded
Body: key1=value1&key2=value2
```

**Use Cases:**
- Legacy APIs that only accept form data
- OAuth token endpoints
- Traditional web forms

### 2. **Multipart Form Data (multipart/form-data)**

**Not Supported:**
- Cannot send multipart form data
- No file upload support in tools
- No support for `multipart/form-data`

**What's Needed:**
```javascript
// Should support:
Content-Type: multipart/form-data; boundary=----WebKitFormBoundary
Body: 
------WebKitFormBoundary
Content-Disposition: form-data; name="field1"

value1
------WebKitFormBoundary
Content-Disposition: form-data; name="file"; filename="test.txt"
Content-Type: text/plain

file content
------WebKitFormBoundary--
```

**Use Cases:**
- File upload APIs
- APIs requiring file attachments
- Image upload endpoints

### 3. **Raw Text/XML/Other Content Types**

**Not Supported:**
- Cannot send raw text body
- Cannot send XML
- Cannot send custom content types
- Body is always JSON stringified

**What's Needed:**
```javascript
// Should support:
Content-Type: text/plain
Body: "raw text content"

Content-Type: application/xml
Body: "<xml>...</xml>"

Content-Type: text/csv
Body: "col1,col2\nval1,val2"
```

### 4. **Content-Type Configuration**

**Current Limitation:**
- Content-Type is hardcoded to `application/json`
- Can override via `tool.headers`, but body is still JSON stringified
- No way to specify body format in tool config

**What's Needed:**
- Tool config field for `bodyFormat` or `contentType`
- Automatic Content-Type header based on format
- Proper body serialization based on format

### 5. **Nested Objects in Form Data**

**Not Supported:**
- Form data doesn't handle nested objects/arrays
- Only flat key-value pairs

**What's Needed:**
```javascript
// Should support:
{
  "user": {
    "name": "John",
    "email": "john@example.com"
  }
}
// Converted to: user[name]=John&user[email]=john@example.com
```

### 6. **Array Parameters**

**Partially Supported:**
- Arrays can be in JSON body
- Arrays in query params might not work correctly
- Arrays in form data not supported

**What's Needed:**
```javascript
// Query params: ?tags[]=tag1&tags[]=tag2
// Form data: tags[]=tag1&tags[]=tag2
```

---

## Current Implementation Details

### Request Building Flow

```javascript
1. Initialize request config
   ├─ Method: tool.method || 'POST'
   ├─ Headers: { 'Content-Type': 'application/json', ...tool.headers }
   └─ Timeout: tool.timeout * 1000

2. Categorize parameters
   ├─ Check x-parameter-location in schema
   ├─ query → queryParams
   ├─ body → bodyParams
   ├─ path → pathParams
   └─ header → headerParams

3. Build URL
   ├─ Replace path parameters: {key} or :key
   └─ Append query parameters: ?key=value

4. Build body (if POST/PUT/PATCH)
   └─ JSON.stringify(bodyParams)  // ALWAYS JSON

5. Add header parameters
   └─ Merge into requestConfig.headers

6. Make request
   └─ fetch(requestUrl, requestConfig)
```

### Response Parsing Flow

```javascript
1. Get response content-type
   └─ response.headers.get('content-type')

2. Parse response
   ├─ If includes 'application/json' → JSON.parse()
   └─ Otherwise → response.text()

3. Return result
   └─ { success, result, status, duration }
```

---

## Code Analysis

### Key File: `src/services/externalToolExecutor.js`

#### Line 62-69: Request Config Setup
```javascript
const requestConfig = {
  method: tool.method || 'POST',
  headers: {
    'Content-Type': 'application/json',  // ❌ HARDCODED
    ...tool.headers
  },
  timeout: (tool.timeout || 30) * 1000
};
```

**Issue:** Content-Type is hardcoded. Even if you override in `tool.headers`, the body is still JSON.

#### Line 134-137: Body Building
```javascript
// Handle body parameters
if (Object.keys(bodyParams).length > 0 && ['POST', 'PUT', 'PATCH'].includes(requestConfig.method)) {
  requestConfig.body = JSON.stringify(bodyParams);  // ❌ ALWAYS JSON
}
```

**Issue:** Body is always JSON stringified, regardless of Content-Type.

#### Line 160-169: Response Parsing
```javascript
const contentType = response.headers.get('content-type');

if (contentType && contentType.includes('application/json')) {
  result = await response.json();
} else {
  result = { 
    text: await response.text(),
    statusText: response.statusText 
  };
}
```

**Issue:** Only handles JSON or text. No XML, binary, or other formats.

---

## Tool Schema Example (Current)

```json
{
  "name": "get_weather",
  "endpoint": "https://api.weather.com/v1/weather",
  "method": "GET",
  "headers": {
    "Authorization": "Bearer token"
  },
  "schema": {
    "type": "object",
    "properties": {
      "city": {
        "type": "string",
        "description": "City name",
        "x-parameter-location": "query"
      },
      "data": {
        "type": "object",
        "description": "Request data",
        "x-parameter-location": "body"
      }
    },
    "required": ["city"]
  }
}
```

**Current Behavior:**
- `city` → Query param: `?city=London`
- `data` → Body: `{"data": {...}}` (JSON stringified)
- Content-Type: `application/json`

**Cannot Do:**
- Send form data: `city=London&data=...`
- Send XML: `<request><city>London</city></request>`
- Send raw text: `London`

---

## What Needs to Be Added

### 1. **Body Format Configuration**

Add to Tool model/config:
```javascript
{
  bodyFormat: 'json' | 'form' | 'multipart' | 'raw' | 'xml',
  contentType: 'application/json' | 'application/x-www-form-urlencoded' | 'multipart/form-data' | 'text/plain' | 'application/xml'
}
```

### 2. **Form Data Serialization**

```javascript
if (bodyFormat === 'form') {
  const formData = new URLSearchParams();
  Object.entries(bodyParams).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach(v => formData.append(`${key}[]`, String(v)));
    } else if (typeof value === 'object') {
      // Handle nested objects: user[name]=John
      flattenObject(value, key, formData);
    } else {
      formData.append(key, String(value));
    }
  });
  requestConfig.body = formData.toString();
  requestConfig.headers['Content-Type'] = 'application/x-www-form-urlencoded';
}
```

### 3. **Multipart Form Data**

```javascript
if (bodyFormat === 'multipart') {
  const formData = new FormData();
  Object.entries(bodyParams).forEach(([key, value]) => {
    if (value instanceof File || value instanceof Blob) {
      formData.append(key, value);
    } else {
      formData.append(key, String(value));
    }
  });
  requestConfig.body = formData;
  // Don't set Content-Type - browser/fetch will set it with boundary
  delete requestConfig.headers['Content-Type'];
}
```

### 4. **Raw Text/XML**

```javascript
if (bodyFormat === 'raw' || bodyFormat === 'xml') {
  requestConfig.body = typeof bodyParams === 'string' 
    ? bodyParams 
    : JSON.stringify(bodyParams);
  requestConfig.headers['Content-Type'] = contentType || 
    (bodyFormat === 'xml' ? 'application/xml' : 'text/plain');
}
```

### 5. **Enhanced Response Parsing**

```javascript
const contentType = response.headers.get('content-type');

if (contentType?.includes('application/json')) {
  result = await response.json();
} else if (contentType?.includes('application/xml') || contentType?.includes('text/xml')) {
  result = { xml: await response.text() };
} else if (contentType?.includes('text/')) {
  result = await response.text();
} else if (contentType?.includes('multipart/')) {
  // Handle multipart response
  result = await response.formData();
} else {
  // Binary or unknown
  result = {
    buffer: await response.arrayBuffer(),
    contentType: contentType
  };
}
```

---

## Summary

### ✅ Currently Supported
- All HTTP methods (GET, POST, PUT, PATCH, DELETE)
- Query parameters
- Path parameters
- Header parameters
- Body parameters (JSON only)
- JSON response parsing
- Text response fallback
- Timeout handling
- Error handling

### ❌ Missing Support
- Form data (application/x-www-form-urlencoded)
- Multipart form data (multipart/form-data)
- Raw text/XML bodies
- Custom Content-Type configuration
- Nested objects in form data
- Array parameters in query/form
- Binary response handling
- XML response parsing

### 🔧 Required Changes
1. Add `bodyFormat` or `contentType` to Tool config
2. Implement form data serialization
3. Implement multipart form data handling
4. Implement raw text/XML body support
5. Enhance response parsing for different content types
6. Update tool schema to support body format specification

---

## Recommendations

1. **Add `bodyFormat` field to Tool model:**
   - `json` (default, current behavior)
   - `form` (application/x-www-form-urlencoded)
   - `multipart` (multipart/form-data)
   - `raw` (text/plain or custom)
   - `xml` (application/xml)

2. **Add `contentType` field to Tool model:**
   - Allow explicit Content-Type specification
   - Auto-set based on `bodyFormat` if not specified

3. **Update `externalToolExecutor.js`:**
   - Add body serialization logic based on `bodyFormat`
   - Enhance response parsing
   - Support file uploads for multipart

4. **Update Swagger documentation:**
   - Document new `bodyFormat` field
   - Add examples for different formats

5. **Backward Compatibility:**
   - Default `bodyFormat` to `json` (current behavior)
   - Existing tools continue to work

