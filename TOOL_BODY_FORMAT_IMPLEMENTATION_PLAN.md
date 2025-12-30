# Tool Body Format Implementation Plan

## Overview
Add support for multiple body formats (JSON, form data, multipart, raw text, XML) to the tool execution system.

---

## Phase 1: Analysis & Planning

### Current State
- **Body Format:** Hardcoded to JSON only
- **Content-Type:** Hardcoded to `application/json`
- **Body Serialization:** Always `JSON.stringify()`
- **Response Parsing:** JSON or text fallback only

### Target State
- **Body Format:** Configurable (json, form, multipart, raw, xml)
- **Content-Type:** Auto-set based on format or explicitly configurable
- **Body Serialization:** Format-specific serialization
- **Response Parsing:** Support for JSON, XML, text, binary, multipart

---

## Phase 2: Database Schema Changes

### Option 1: Add to Tool.config (Recommended - No Migration)
Store in existing `config` JSON field:
```json
{
  "bodyFormat": "json" | "form" | "multipart" | "raw" | "xml",
  "contentType": "application/json" | "application/x-www-form-urlencoded" | "multipart/form-data" | "text/plain" | "application/xml" | "custom/type",
  "rawBodyKey": "data" // For raw format, which parameter key contains the raw body
}
```

**Pros:**
- No database migration needed
- Backward compatible (defaults to JSON)
- Flexible for future formats

**Cons:**
- Not queryable directly
- Validation happens in application layer

### Option 2: Add New Columns (Requires Migration)
Add to Tool model:
```prisma
bodyFormat String? @default("json") @map("body_format")
contentType String? @map("content_type")
```

**Pros:**
- Queryable
- Type-safe
- Better for analytics

**Cons:**
- Requires migration
- Less flexible

**Decision: Use Option 1 (config field)** - No migration needed, backward compatible

---

## Phase 3: Implementation Steps

### Step 1: Update Tool Validator
**File:** `src/gateway/validators/toolValidator.js`

Add validation for config.bodyFormat:
```javascript
config: Joi.object({
  bodyFormat: Joi.string().valid('json', 'form', 'multipart', 'raw', 'xml').default('json'),
  contentType: Joi.string().optional(),
  rawBodyKey: Joi.string().optional(), // For raw format
  // ... existing config fields
}).default({}),
```

### Step 2: Update External Tool Executor
**File:** `src/services/externalToolExecutor.js`

#### 2.1: Add Body Format Detection
```javascript
// Get body format from tool config
const bodyFormat = tool.config?.bodyFormat || 'json';
const contentType = tool.config?.contentType;
```

#### 2.2: Create Body Serialization Functions
```javascript
// Serialize body based on format
function serializeBody(bodyParams, bodyFormat, contentType) {
  switch (bodyFormat) {
    case 'json':
      return serializeJsonBody(bodyParams, contentType);
    case 'form':
      return serializeFormBody(bodyParams, contentType);
    case 'multipart':
      return serializeMultipartBody(bodyParams, contentType);
    case 'raw':
      return serializeRawBody(bodyParams, contentType);
    case 'xml':
      return serializeXmlBody(bodyParams, contentType);
    default:
      return serializeJsonBody(bodyParams, contentType);
  }
}
```

#### 2.3: Implement Each Serialization Method
- `serializeJsonBody()` - Current behavior
- `serializeFormBody()` - URLSearchParams
- `serializeMultipartBody()` - FormData (Node.js)
- `serializeRawBody()` - Raw string
- `serializeXmlBody()` - XML string

#### 2.4: Update Request Config Building
```javascript
// Build body based on format
const { body, headers } = serializeBody(bodyParams, bodyFormat, contentType);
requestConfig.body = body;
requestConfig.headers = { ...requestConfig.headers, ...headers };
```

#### 2.5: Enhance Response Parsing
```javascript
// Parse response based on content-type
function parseResponse(response) {
  const contentType = response.headers.get('content-type');
  
  if (contentType?.includes('application/json')) {
    return response.json();
  } else if (contentType?.includes('application/xml') || contentType?.includes('text/xml')) {
    return { xml: await response.text() };
  } else if (contentType?.includes('multipart/')) {
    return response.formData();
  } else if (contentType?.includes('text/')) {
    return response.text();
  } else {
    // Binary or unknown
    return {
      buffer: await response.arrayBuffer(),
      contentType: contentType
    };
  }
}
```

### Step 3: Update Swagger Documentation
**File:** `docs/api/tool-endpoints.yaml`

Add `bodyFormat` and `contentType` to Tool schema examples:
```yaml
config:
  type: object
  properties:
    bodyFormat:
      type: string
      enum: [json, form, multipart, raw, xml]
      default: json
      description: Body serialization format
    contentType:
      type: string
      description: Explicit Content-Type header (overrides format default)
    rawBodyKey:
      type: string
      description: Parameter key containing raw body (for raw format)
```

### Step 4: Update Tool Service (if needed)
**File:** `src/services/toolService.js`

Ensure config is properly saved/retrieved:
- Already handled (config is JSON field)
- No changes needed

### Step 5: Testing
- Test JSON (backward compatibility)
- Test form data
- Test multipart
- Test raw text
- Test XML
- Test response parsing for each

---

## Phase 4: Implementation Details

### 4.1: JSON Body (Default - Current Behavior)
```javascript
function serializeJsonBody(bodyParams, contentType) {
  return {
    body: JSON.stringify(bodyParams),
    headers: {
      'Content-Type': contentType || 'application/json'
    }
  };
}
```

### 4.2: Form Data Body
```javascript
function serializeFormBody(bodyParams, contentType) {
  const formData = new URLSearchParams();
  
  // Flatten nested objects
  flattenToFormData(bodyParams, formData);
  
  return {
    body: formData.toString(),
    headers: {
      'Content-Type': contentType || 'application/x-www-form-urlencoded'
    }
  };
}

function flattenToFormData(obj, formData, prefix = '') {
  for (const [key, value] of Object.entries(obj)) {
    const formKey = prefix ? `${prefix}[${key}]` : key;
    
    if (value === null || value === undefined) {
      continue;
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === 'object' && !Array.isArray(item)) {
          flattenToFormData(item, formData, `${formKey}[${index}]`);
        } else {
          formData.append(`${formKey}[]`, String(item));
        }
      });
    } else if (typeof value === 'object') {
      flattenToFormData(value, formData, formKey);
    } else {
      formData.append(formKey, String(value));
    }
  }
}
```

### 4.3: Multipart Form Data
```javascript
// Note: Node.js doesn't have FormData built-in, need form-data package
const FormData = require('form-data');

function serializeMultipartBody(bodyParams, contentType) {
  const formData = new FormData();
  
  // Flatten and add to FormData
  flattenToMultipart(bodyParams, formData);
  
  // Get headers from FormData (includes boundary)
  const headers = formData.getHeaders();
  
  return {
    body: formData,
    headers: {
      ...headers,
      'Content-Type': contentType || headers['content-type']
    }
  };
}

function flattenToMultipart(obj, formData, prefix = '') {
  for (const [key, value] of Object.entries(obj)) {
    const formKey = prefix ? `${prefix}[${key}]` : key;
    
    if (value === null || value === undefined) {
      continue;
    } else if (value instanceof Buffer || value instanceof Stream) {
      // File upload
      formData.append(formKey, value);
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === 'object' && !Array.isArray(item) && !(item instanceof Buffer)) {
          flattenToMultipart(item, formData, `${formKey}[${index}]`);
        } else {
          formData.append(`${formKey}[]`, item);
        }
      });
    } else if (typeof value === 'object') {
      flattenToMultipart(value, formData, formKey);
    } else {
      formData.append(formKey, String(value));
    }
  }
}
```

### 4.4: Raw Text Body
```javascript
function serializeRawBody(bodyParams, contentType, rawBodyKey = 'data') {
  // For raw format, use a specific key or the entire params as string
  const rawContent = bodyParams[rawBodyKey] || 
                     (Object.keys(bodyParams).length === 1 ? Object.values(bodyParams)[0] : JSON.stringify(bodyParams));
  
  return {
    body: typeof rawContent === 'string' ? rawContent : String(rawContent),
    headers: {
      'Content-Type': contentType || 'text/plain'
    }
  };
}
```

### 4.5: XML Body
```javascript
function serializeXmlBody(bodyParams, contentType) {
  // Simple XML serialization (can be enhanced with xml2js or similar)
  // For now, expect bodyParams to have xml structure or use a template
  let xmlContent;
  
  if (bodyParams.xml) {
    xmlContent = bodyParams.xml;
  } else if (bodyParams.root) {
    // Convert object to XML
    xmlContent = objectToXml(bodyParams.root, bodyParams.rootName || 'root');
  } else {
    xmlContent = objectToXml(bodyParams);
  }
  
  return {
    body: xmlContent,
    headers: {
      'Content-Type': contentType || 'application/xml'
    }
  };
}

function objectToXml(obj, rootName = 'root') {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>`;
  
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'object' && !Array.isArray(value)) {
      xml += `\n  <${key}>${objectToXml(value, key)}</${key}>`;
    } else if (Array.isArray(value)) {
      value.forEach(item => {
        xml += `\n  <${key}>${escapeXml(String(item))}</${key}>`;
      });
    } else {
      xml += `\n  <${key}>${escapeXml(String(value))}</${key}>`;
    }
  }
  
  xml += `\n</${rootName}>`;
  return xml;
}

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
```

---

## Phase 5: Backward Compatibility

### Default Behavior
- If `bodyFormat` not specified → defaults to `json`
- If `contentType` not specified → auto-set based on format
- Existing tools continue to work without changes

### Migration Path
1. All existing tools work as-is (JSON default)
2. Users can gradually update tools to use new formats
3. No breaking changes

---

## Phase 6: Error Handling

### Validation Errors
- Invalid `bodyFormat` → default to JSON with warning
- Missing required fields for format → clear error message
- Invalid body structure → validation error

### Execution Errors
- Serialization errors → caught and logged
- Network errors → existing error handling
- Timeout errors → existing error handling

---

## Phase 7: Testing Strategy

### Unit Tests
- Test each serialization function
- Test parameter flattening
- Test response parsing

### Integration Tests
- Test tool creation with different formats
- Test tool execution with real endpoints
- Test backward compatibility

### Manual Testing
- Test with real APIs (form data, multipart, etc.)
- Verify response parsing
- Test edge cases

---

## Implementation Order

1. ✅ **Update Validator** - Add bodyFormat validation
2. ✅ **Create Serialization Functions** - Implement all formats
3. ✅ **Update External Tool Executor** - Integrate serialization
4. ✅ **Enhance Response Parsing** - Support multiple content types
5. ✅ **Update Swagger Docs** - Document new fields
6. ✅ **Test Backward Compatibility** - Ensure existing tools work
7. ✅ **Add Examples** - Update Swagger examples

---

## Dependencies

### New Packages Needed
- `form-data` - For multipart form data in Node.js
  ```bash
  npm install form-data
  ```

### Optional Packages (for better XML support)
- `xml2js` - For XML parsing (if needed)
- `fast-xml-parser` - Alternative XML parser

---

## Files to Modify

1. `src/services/externalToolExecutor.js` - Main implementation
2. `src/gateway/validators/toolValidator.js` - Add validation
3. `docs/api/tool-endpoints.yaml` - Update documentation
4. `package.json` - Add form-data dependency (if needed)

---

## Success Criteria

- ✅ JSON format works (backward compatible)
- ✅ Form data format works
- ✅ Multipart format works
- ✅ Raw text format works
- ✅ XML format works
- ✅ Response parsing handles all content types
- ✅ Existing tools continue to work
- ✅ Swagger documentation updated
- ✅ Error handling robust

---

## Next Steps

1. Review and approve this plan
2. Implement Step 1: Update Validator
3. Implement Step 2: Create Serialization Functions
4. Implement Step 3: Update External Tool Executor
5. Implement Step 4: Enhance Response Parsing
6. Implement Step 5: Update Documentation
7. Test thoroughly
8. Deploy

