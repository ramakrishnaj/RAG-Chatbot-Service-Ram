# Tool Body Format Implementation - Summary

## ✅ Implementation Complete

### What Was Implemented

1. **Multiple Body Format Support**
   - ✅ JSON (default, backward compatible)
   - ✅ Form Data (application/x-www-form-urlencoded)
   - ✅ Multipart Form Data (multipart/form-data)
   - ✅ Raw Text (text/plain or custom)
   - ✅ XML (application/xml)

2. **Enhanced Response Parsing**
   - ✅ JSON responses
   - ✅ XML responses
   - ✅ Text responses
   - ✅ Multipart responses
   - ✅ Binary responses

3. **Configuration**
   - ✅ `bodyFormat` in tool config (json, form, multipart, raw, xml)
   - ✅ `contentType` override option
   - ✅ `rawBodyKey` for raw format

4. **Backward Compatibility**
   - ✅ Defaults to JSON if not specified
   - ✅ Existing tools continue to work
   - ✅ No breaking changes

---

## Files Modified

### 1. `src/gateway/validators/toolValidator.js`
- Added validation for `bodyFormat`, `contentType`, `rawBodyKey` in config
- Applied to both create and update schemas

### 2. `src/services/externalToolExecutor.js`
- Added `serializeBody()` method (routes to format-specific serializers)
- Added `serializeJsonBody()` - JSON serialization
- Added `serializeFormBody()` - Form data serialization with nested object support
- Added `serializeMultipartBody()` - Multipart form data with file support
- Added `serializeRawBody()` - Raw text serialization
- Added `serializeXmlBody()` - XML serialization
- Added helper methods:
  - `flattenToFormData()` - Flattens nested objects for form data
  - `flattenToMultipart()` - Flattens nested objects for multipart
  - `objectToXml()` - Converts objects to XML
  - `escapeXml()` - Escapes XML special characters
- Updated `executeExternalTool()` to use format-based serialization
- Enhanced response parsing for multiple content types

### 3. `docs/api/tool-endpoints.yaml`
- Updated `ToolCreateRequest` schema with config properties
- Updated `ToolUpdateRequest` schema with config properties
- Added form data example

---

## Usage Examples

### JSON Format (Default)
```json
{
  "name": "get_weather",
  "endpoint": "https://api.weather.com/v1/weather",
  "method": "POST",
  "config": {
    "bodyFormat": "json"
  },
  "schema": {
    "properties": {
      "city": { "type": "string", "x-parameter-location": "body" }
    }
  }
}
```
**Result:** `{"city": "London"}` → `Content-Type: application/json`

### Form Data Format
```json
{
  "name": "submit_form",
  "endpoint": "https://api.example.com/submit",
  "method": "POST",
  "config": {
    "bodyFormat": "form"
  },
  "schema": {
    "properties": {
      "name": { "type": "string", "x-parameter-location": "body" },
      "email": { "type": "string", "x-parameter-location": "body" }
    }
  }
}
```
**Result:** `{name: "John", email: "john@example.com"}` → `name=John&email=john%40example.com` with `Content-Type: application/x-www-form-urlencoded`

### Multipart Format
```json
{
  "name": "upload_file",
  "endpoint": "https://api.example.com/upload",
  "method": "POST",
  "config": {
    "bodyFormat": "multipart"
  },
  "schema": {
    "properties": {
      "file": { "type": "string", "x-parameter-location": "body" },
      "description": { "type": "string", "x-parameter-location": "body" }
    }
  }
}
```
**Result:** Multipart form data with boundary

### Raw Text Format
```json
{
  "name": "send_raw",
  "endpoint": "https://api.example.com/raw",
  "method": "POST",
  "config": {
    "bodyFormat": "raw",
    "contentType": "text/plain",
    "rawBodyKey": "content"
  },
  "schema": {
    "properties": {
      "content": { "type": "string", "x-parameter-location": "body" }
    }
  }
}
```
**Result:** Raw text body with `Content-Type: text/plain`

### XML Format
```json
{
  "name": "send_xml",
  "endpoint": "https://api.example.com/xml",
  "method": "POST",
  "config": {
    "bodyFormat": "xml"
  },
  "schema": {
    "properties": {
      "root": { "type": "object", "x-parameter-location": "body" }
    }
  }
}
```
**Result:** XML string with `Content-Type: application/xml`

---

## Technical Details

### Form Data Serialization
- Supports nested objects: `{user: {name: "John"}}` → `user[name]=John`
- Supports arrays: `{tags: ["tag1", "tag2"]}` → `tags[]=tag1&tags[]=tag2`
- Properly URL-encodes values

### Multipart Serialization
- Uses global `FormData` (Node.js 18+) or `form-data` package
- Supports file uploads (Buffer/Stream)
- Handles nested objects and arrays
- Automatically sets boundary in Content-Type

### XML Serialization
- Converts objects to XML structure
- Escapes special characters (&, <, >, ", ')
- Supports nested objects and arrays
- Custom root name support

### Response Parsing
- **JSON:** Parses as JSON object
- **XML:** Returns `{xml: "...", text: "..."}`
- **Text:** Returns `{text: "...", statusText: "..."}`
- **Multipart:** Parses FormData to object
- **Binary:** Returns `{buffer: Buffer, contentType: "..."}`

---

## Backward Compatibility

### Existing Tools
- All existing tools continue to work
- Default `bodyFormat` is `json`
- No changes required to existing tools

### Migration Path
1. Existing tools work as-is (JSON default)
2. Users can gradually update tools to use new formats
3. No breaking changes

---

## Testing Checklist

- [ ] JSON format (backward compatibility)
- [ ] Form data format
- [ ] Multipart format
- [ ] Raw text format
- [ ] XML format
- [ ] Response parsing for each content type
- [ ] Nested objects in form data
- [ ] Arrays in form data
- [ ] File uploads in multipart
- [ ] Custom Content-Type override
- [ ] Error handling for invalid formats

---

## Known Limitations

1. **Multipart in Node.js:**
   - Uses global `FormData` (Node.js 18+)
   - Falls back to `form-data` package if available
   - May need `form-data` package for better compatibility

2. **XML Parsing:**
   - Simple XML generation (object to XML)
   - For complex XML, users should provide XML string directly
   - No XML parsing library included (can be added if needed)

3. **File Uploads:**
   - Supports Buffer and Stream
   - File objects from browser FormData may need conversion

---

## Next Steps

1. ✅ Implementation complete
2. ⏳ Manual testing recommended
3. ⏳ Add `form-data` package if needed for better multipart support
4. ⏳ Consider adding XML parsing library if needed
5. ⏳ Update examples in Swagger with more format examples

---

## Summary

The implementation successfully adds support for multiple body formats while maintaining full backward compatibility. Tools can now handle:
- JSON APIs (existing, default)
- Form data APIs
- Multipart APIs (with file uploads)
- Raw text APIs
- XML APIs

All formats are configurable via the `config.bodyFormat` field, and response parsing automatically handles different content types.

