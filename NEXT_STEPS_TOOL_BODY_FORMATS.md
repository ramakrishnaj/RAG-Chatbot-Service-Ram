# Next Steps - Tool Body Format Implementation

## ✅ Implementation Status
- ✅ Validator updated
- ✅ Serialization functions implemented
- ✅ Response parsing enhanced
- ✅ Swagger documentation updated

---

## Immediate Next Steps

### 1. **Test Backward Compatibility** (Critical)
Verify existing tools still work:

```bash
# Test an existing tool (should work as before)
POST /api/v1/tools/{toolId}/test
{
  "city": "London"
}
```

**Expected:** Should work exactly as before (JSON format)

---

### 2. **Test New Formats** (Recommended)

#### Test Form Data Format
```bash
# Create a tool with form data format
POST /api/v1/tools
{
  "name": "test_form",
  "displayName": "Test Form Data",
  "description": "Test form data submission",
  "category": "EXTERNAL",
  "endpoint": "https://httpbin.org/post",  // Test endpoint
  "method": "POST",
  "config": {
    "bodyFormat": "form"
  },
  "schema": {
    "type": "object",
    "properties": {
      "name": {
        "type": "string",
        "x-parameter-location": "body"
      },
      "email": {
        "type": "string",
        "x-parameter-location": "body"
      }
    },
    "required": ["name", "email"]
  }
}

# Test it
POST /api/v1/tools/{toolId}/test
{
  "name": "John Doe",
  "email": "john@example.com"
}
```

**Expected:** Request should be sent as `name=John+Doe&email=john%40example.com` with `Content-Type: application/x-www-form-urlencoded`

#### Test Raw Text Format
```bash
# Create tool with raw format
POST /api/v1/tools
{
  "name": "test_raw",
  "displayName": "Test Raw Text",
  "description": "Test raw text submission",
  "category": "EXTERNAL",
  "endpoint": "https://httpbin.org/post",
  "method": "POST",
  "config": {
    "bodyFormat": "raw",
    "contentType": "text/plain",
    "rawBodyKey": "content"
  },
  "schema": {
    "type": "object",
    "properties": {
      "content": {
        "type": "string",
        "x-parameter-location": "body"
      }
    },
    "required": ["content"]
  }
}

# Test it
POST /api/v1/tools/{toolId}/test
{
  "content": "This is raw text content"
}
```

**Expected:** Request body should be raw text with `Content-Type: text/plain`

---

### 3. **Optional: Install form-data Package** (For Better Multipart Support)

If you need better multipart form data support (especially for file uploads):

```bash
npm install form-data
```

**Note:** The implementation already works with Node.js 18+ global FormData, but `form-data` package provides better compatibility and features.

---

### 4. **Verify in Production**

Before deploying to production:

1. **Test existing tools** - Ensure no regressions
2. **Test new formats** - Verify all formats work correctly
3. **Check logs** - Monitor for any errors or warnings
4. **Test with real APIs** - Use actual endpoints you'll be calling

---

### 5. **Update Your PHP Integration** (If Applicable)

If your PHP dashboard creates tools, update it to support the new `config` fields:

```php
$toolData = [
    'name' => 'my_tool',
    'displayName' => 'My Tool',
    'description' => 'Tool description',
    'category' => 'EXTERNAL',
    'endpoint' => 'https://api.example.com/endpoint',
    'method' => 'POST',
    'config' => [
        'bodyFormat' => 'form',  // or 'json', 'multipart', 'raw', 'xml'
        'contentType' => 'application/x-www-form-urlencoded',  // optional
    ],
    'schema' => [...],
    // ... other fields
];
```

---

## Testing Checklist

- [ ] **Backward Compatibility**
  - [ ] Existing JSON tools work without changes
  - [ ] No errors in logs
  - [ ] Responses parsed correctly

- [ ] **Form Data Format**
  - [ ] Creates tool with `bodyFormat: "form"`
  - [ ] Sends as `application/x-www-form-urlencoded`
  - [ ] Nested objects work: `{user: {name: "John"}}`
  - [ ] Arrays work: `{tags: ["tag1", "tag2"]}`

- [ ] **Multipart Format**
  - [ ] Creates tool with `bodyFormat: "multipart"`
  - [ ] Sends as `multipart/form-data`
  - [ ] File uploads work (if applicable)

- [ ] **Raw Text Format**
  - [ ] Creates tool with `bodyFormat: "raw"`
  - [ ] Sends raw text body
  - [ ] Custom Content-Type works

- [ ] **XML Format**
  - [ ] Creates tool with `bodyFormat: "xml"`
  - [ ] Sends XML body
  - [ ] XML structure is correct

- [ ] **Response Parsing**
  - [ ] JSON responses parsed correctly
  - [ ] XML responses handled
  - [ ] Text responses handled
  - [ ] Error responses handled

---

## Common Issues & Solutions

### Issue: "FormData is not defined"
**Solution:** Node.js version might be < 18. Install `form-data` package:
```bash
npm install form-data
```

### Issue: Multipart not working
**Solution:** Check if global FormData is available, or install `form-data` package

### Issue: Form data nested objects not working
**Solution:** Verify the flattening logic is working. Check logs for serialization output.

### Issue: Content-Type not set correctly
**Solution:** Check if `contentType` in config is overriding format defaults. Remove it to use auto-detection.

---

## Monitoring

After deployment, monitor:

1. **Error Logs**
   - Look for serialization errors
   - Check for format-related failures

2. **Tool Execution Logs**
   - Verify correct Content-Type headers
   - Check request body format
   - Monitor response parsing

3. **Performance**
   - Check if new serialization adds latency
   - Monitor timeout errors

---

## Documentation Updates

Consider updating:

1. **API Documentation** - Already done in Swagger
2. **User Guide** - If you have one, add examples
3. **PHP Integration Docs** - Update with new config fields
4. **README** - Mention new body format support

---

## Summary

**Priority Actions:**
1. ✅ Test backward compatibility (existing tools)
2. ✅ Test new formats (form, multipart, raw, xml)
3. ⚠️ Optional: Install `form-data` package if needed
4. ✅ Verify in production environment
5. ✅ Update PHP integration if applicable

**The implementation is complete and ready for testing!**

