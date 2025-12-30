/**
 * External Tool Executor Service
 * Handles execution of EXTERNAL tools by making HTTP requests to their endpoints
 */

// Use built-in fetch in Node.js v18+
// const fetch = require('node-fetch'); // Not needed in Node.js v18+
const logger = require('../utils/logger');
const prismaManager = require('../config/prisma');

// For multipart form data in Node.js
// Use native FormData (Node.js 18+) for fetch compatibility
// Fallback to form-data package if native FormData not available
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

class ExternalToolExecutor {
  constructor() {
    this.prisma = null;
  }

  /**
   * Initialize the service
   */
  async initialize() {
    if (!this.prisma) {
      this.prisma = prismaManager.getClient();
    }
  }

  /**
   * Serialize body parameters based on format
   */
  serializeBody(bodyParams, bodyFormat, contentType, rawBodyKey = 'data') {
    switch (bodyFormat) {
      case 'json':
        return this.serializeJsonBody(bodyParams, contentType);
      case 'form':
        return this.serializeFormBody(bodyParams, contentType);
      case 'multipart':
        return this.serializeMultipartBody(bodyParams, contentType);
      case 'raw':
        return this.serializeRawBody(bodyParams, contentType, rawBodyKey);
      case 'xml':
        return this.serializeXmlBody(bodyParams, contentType);
      default:
        logger.warn(`Unknown body format: ${bodyFormat}, defaulting to JSON`);
        return this.serializeJsonBody(bodyParams, contentType);
    }
  }

  /**
   * Serialize JSON body (default)
   */
  serializeJsonBody(bodyParams, contentType) {
    return {
      body: JSON.stringify(bodyParams),
      headers: {
        'Content-Type': contentType || 'application/json'
      }
    };
  }

  /**
   * Serialize form data (application/x-www-form-urlencoded)
   */
  serializeFormBody(bodyParams, contentType) {
    const formData = new URLSearchParams();
    this.flattenToFormData(bodyParams, formData);
    
    return {
      body: formData.toString(),
      headers: {
        'Content-Type': contentType || 'application/x-www-form-urlencoded'
      }
    };
  }

  /**
   * Flatten object to form data format
   */
  flattenToFormData(obj, formData, prefix = '') {
    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) {
        continue;
      }
      
      const formKey = prefix ? `${prefix}[${key}]` : key;
      
      if (Array.isArray(value)) {
        value.forEach((item, index) => {
          if (typeof item === 'object' && !Array.isArray(item) && item !== null) {
            this.flattenToFormData(item, formData, `${formKey}[${index}]`);
          } else {
            formData.append(`${formKey}[]`, String(item));
          }
        });
      } else if (typeof value === 'object') {
        this.flattenToFormData(value, formData, formKey);
      } else {
        formData.append(formKey, String(value));
      }
    }
  }

  /**
   * Serialize multipart form data
   */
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
      logger.info('Using form-data package headers', {
        contentType: headers['content-type'],
        allHeaders: headers
      });
      return {
        body: formData,
        headers: {
          ...headers,
          'Content-Type': contentType || headers['content-type']
        }
      };
    }
  }

  /**
   * Flatten object to multipart form data
   */
  flattenToMultipart(obj, formData, prefix = '') {
    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) {
        continue;
      }
      
      const formKey = prefix ? `${prefix}[${key}]` : key;
      
      // Handle Buffer/Stream (file uploads)
      if (Buffer.isBuffer(value) || (value && typeof value.pipe === 'function')) {
        formData.append(formKey, value);
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => {
          if (typeof item === 'object' && !Array.isArray(item) && item !== null && !Buffer.isBuffer(item)) {
            this.flattenToMultipart(item, formData, `${formKey}[${index}]`);
          } else {
            formData.append(`${formKey}[]`, item);
          }
        });
      } else if (typeof value === 'object') {
        this.flattenToMultipart(value, formData, formKey);
      } else {
        formData.append(formKey, String(value));
      }
    }
  }

  /**
   * Serialize raw text body
   */
  serializeRawBody(bodyParams, contentType, rawBodyKey = 'data') {
    // For raw format, use a specific key or the entire params as string
    let rawContent;
    
    if (bodyParams[rawBodyKey] !== undefined) {
      rawContent = bodyParams[rawBodyKey];
    } else if (Object.keys(bodyParams).length === 1) {
      rawContent = Object.values(bodyParams)[0];
    } else {
      // Multiple params, stringify as JSON (or could use first param)
      rawContent = JSON.stringify(bodyParams);
    }
    
    return {
      body: typeof rawContent === 'string' ? rawContent : String(rawContent),
      headers: {
        'Content-Type': contentType || 'text/plain'
      }
    };
  }

  /**
   * Serialize XML body
   */
  serializeXmlBody(bodyParams, contentType) {
    let xmlContent;
    
    if (bodyParams.xml) {
      // Direct XML string
      xmlContent = bodyParams.xml;
    } else if (bodyParams.root) {
      // Convert object to XML with custom root name
      xmlContent = this.objectToXml(bodyParams.root, bodyParams.rootName || 'root');
    } else {
      // Convert entire params object to XML
      xmlContent = this.objectToXml(bodyParams);
    }
    
    return {
      body: xmlContent,
      headers: {
        'Content-Type': contentType || 'application/xml'
      }
    };
  }

  /**
   * Convert object to XML string
   */
  objectToXml(obj, rootName = 'root') {
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>`;
    
    for (const [key, value] of Object.entries(obj)) {
      if (value === null || value === undefined) {
        continue;
      }
      
      if (typeof value === 'object' && !Array.isArray(value)) {
        xml += `\n  <${key}>${this.objectToXml(value, key)}</${key}>`;
      } else if (Array.isArray(value)) {
        value.forEach(item => {
          if (typeof item === 'object' && !Array.isArray(item)) {
            xml += `\n  <${key}>${this.objectToXml(item, key)}</${key}>`;
          } else {
            xml += `\n  <${key}>${this.escapeXml(String(item))}</${key}>`;
          }
        });
      } else {
        xml += `\n  <${key}>${this.escapeXml(String(value))}</${key}>`;
      }
    }
    
    xml += `\n</${rootName}>`;
    return xml;
  }

  /**
   * Escape XML special characters
   */
  escapeXml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Execute an external tool by making HTTP request to its endpoint
   */
  async executeExternalTool(tool, parameters, messageId = null) {
    const startTime = Date.now();
    let toolCall = null;

    try {
      await this.initialize();

      // Create tool call record for tracking
      if (messageId) {
        toolCall = await this.prisma.toolCall.create({
          data: {
            messageId,
            toolId: tool.id,
            functionName: tool.name,
            parameters: parameters || {},
            status: 'PENDING'
          }
        });
      }

      logger.info('Executing external tool', {
        toolId: tool.id,
        toolName: tool.name,
        endpoint: tool.endpoint,
        method: tool.method,
        parameters
      });

      // Validate tool has required fields for EXTERNAL category
      if (!tool.endpoint) {
        throw new Error('External tool missing endpoint');
      }

      // Get body format configuration
      const bodyFormat = tool.config?.bodyFormat || 'json';
      const contentType = tool.config?.contentType;
      const rawBodyKey = tool.config?.rawBodyKey || 'data';

      // Prepare request configuration
      const requestConfig = {
        method: tool.method || 'POST',
        headers: {
          ...tool.headers // Start with tool headers (may include Content-Type)
        },
        timeout: (tool.timeout || 30) * 1000 // Convert to milliseconds
      };

      let requestUrl = tool.endpoint;

      // Handle different parameter types and HTTP methods
      let bodyParams = {};
      let queryParams = {};
      let pathParams = {};
      let headerParams = {};

      // Categorize parameters based on tool schema configuration
      if (parameters && Object.keys(parameters).length > 0) {
        Object.entries(parameters).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            // Check if schema specifies parameter location
            const paramSchema = tool.schema?.properties?.[key];
            const paramLocation = paramSchema?.['x-parameter-location'] || 'auto';

            switch (paramLocation) {
              case 'query':
                queryParams[key] = value;
                break;
              case 'body':
                bodyParams[key] = value;
                break;
              case 'path':
                pathParams[key] = value;
                break;
              case 'header':
                headerParams[key] = value;
                break;
              case 'auto':
              default:
                // Auto-determine based on HTTP method
                if (['POST', 'PUT', 'PATCH'].includes(requestConfig.method)) {
                  bodyParams[key] = value;
                } else {
                  queryParams[key] = value;
                }
                break;
            }
          }
        });
      }

      // Handle path parameters (URL template substitution)
      requestUrl = tool.endpoint;
      if (Object.keys(pathParams).length > 0) {
        Object.entries(pathParams).forEach(([key, value]) => {
          // Replace {key} or :key patterns in URL
          requestUrl = requestUrl
            .replace(new RegExp(`\\{${key}\\}`, 'g'), encodeURIComponent(String(value)))
            .replace(new RegExp(`:${key}\\b`, 'g'), encodeURIComponent(String(value)));
        });
      }

      // Handle query parameters
      if (Object.keys(queryParams).length > 0) {
        const url = new URL(requestUrl);
        Object.entries(queryParams).forEach(([key, value]) => {
          url.searchParams.append(key, String(value));
        });
        requestUrl = url.toString();
      }

      // Handle body parameters with format-based serialization
      if (Object.keys(bodyParams).length > 0 && ['POST', 'PUT', 'PATCH'].includes(requestConfig.method)) {
        const { body, headers: bodyHeaders } = this.serializeBody(bodyParams, bodyFormat, contentType, rawBodyKey);
        requestConfig.body = body;
        // Merge body headers (Content-Type) with existing headers
        // Body headers take precedence for Content-Type
        requestConfig.headers = {
          ...requestConfig.headers,
          ...bodyHeaders
        };
      }

      // Handle header parameters
      if (Object.keys(headerParams).length > 0) {
        requestConfig.headers = {
          ...requestConfig.headers,
          ...headerParams
        };
      }

      // Make HTTP request with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), requestConfig.timeout);
      
      const response = await fetch(requestUrl, {
        ...requestConfig,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      const duration = Date.now() - startTime;
      const success = response.ok;
      const responseContentType = response.headers.get('content-type') || '';

      // Parse response based on content-type
      let result;
      let errorText = null;

      // For error responses, capture error text first before parsing
      if (!success) {
        try {
          // Clone response to read error text without consuming the stream
          const responseClone = response.clone();
          errorText = await responseClone.text();
        } catch (e) {
          // If cloning fails, try to read directly (may fail if already consumed)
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
      
      // Parse response body (use errorText if available, otherwise parse normally)
      if (!success && errorText) {
        // For errors, try to parse as JSON if possible, otherwise use text
        try {
          result = JSON.parse(errorText);
        } catch (e) {
          result = {
            text: errorText,
            statusText: response.statusText,
            error: true
          };
        }
      } else if (responseContentType.includes('application/json')) {
        result = await response.json();
      } else if (responseContentType.includes('application/xml') || responseContentType.includes('text/xml')) {
        const xmlText = await response.text();
        result = { 
          xml: xmlText,
          text: xmlText,
          statusText: response.statusText 
        };
      } else if (responseContentType.includes('multipart/')) {
        // Handle multipart response
        try {
          const formData = await response.formData();
          const multipartData = {};
          for (const [key, value] of formData.entries()) {
            multipartData[key] = value instanceof File ? { filename: value.name, size: value.size } : value;
          }
          result = {
            multipart: multipartData,
            statusText: response.statusText
          };
        } catch (e) {
          logger.warn('Failed to parse multipart response, falling back to text', e);
          result = {
            text: await response.text(),
            statusText: response.statusText
          };
        }
      } else if (responseContentType.includes('text/')) {
        result = {
          text: await response.text(),
          statusText: response.statusText
        };
      } else {
        // Binary or unknown content type
        try {
          const arrayBuffer = await response.arrayBuffer();
          result = {
            buffer: Buffer.from(arrayBuffer),
            contentType: responseContentType,
            statusText: response.statusText
          };
        } catch (e) {
          // Fallback to text
          result = {
            text: await response.text(),
            statusText: response.statusText
          };
        }
      }

      // Update tool call record
      if (toolCall) {
        await this.prisma.toolCall.update({
          where: { id: toolCall.id },
          data: {
            result: result,
            status: success ? 'SUCCESS' : 'FAILED',
            duration,
            error: success ? null : `HTTP ${response.status}: ${response.statusText}`
          }
        });
      }

      // Update tool usage statistics
      await this.prisma.tool.update({
        where: { id: tool.id },
        data: {
          usageCount: { increment: 1 },
          lastUsedAt: new Date()
        }
      });

      logger.info('External tool execution completed', {
        toolId: tool.id,
        toolName: tool.name,
        success,
        duration,
        status: response.status
      });

      return {
        success,
        result,
        status: response.status,
        statusText: response.statusText,
        duration,
        toolCallId: toolCall?.id
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      const isTimeout = error.name === 'AbortError';
      const errorMessage = isTimeout ? 'Tool execution timeout' : error.message;

      // Update tool call record with error
      if (toolCall) {
        await this.prisma.toolCall.update({
          where: { id: toolCall.id },
          data: {
            status: isTimeout ? 'TIMEOUT' : 'FAILED',
            duration,
            error: errorMessage
          }
        }).catch(err => {
          logger.error('Failed to update tool call record:', err);
        });
      }

      logger.error('External tool execution failed', {
        toolId: tool.id,
        toolName: tool.name,
        error: errorMessage,
        duration,
        isTimeout
      });

      return {
        success: false,
        error: errorMessage,
        duration,
        isTimeout,
        toolCallId: toolCall?.id
      };
    }
  }

  /**
   * Test external tool execution (without creating tool call record)
   */
  async testExternalTool(tool, parameters) {
    return this.executeExternalTool(tool, parameters, null);
  }

  /**
   * Validate tool parameters against schema
   */
  validateParameters(tool, parameters) {
    const schema = tool.schema;
    
    if (!schema || !schema.properties) {
      return { valid: true };
    }

    const errors = [];
    const required = schema.required || [];

    // Check required parameters
    for (const requiredParam of required) {
      if (!(requiredParam in parameters) || parameters[requiredParam] === undefined || parameters[requiredParam] === null) {
        errors.push(`Missing required parameter: ${requiredParam}`);
      }
    }

    // Basic type validation
    for (const [paramName, paramValue] of Object.entries(parameters)) {
      const paramSchema = schema.properties[paramName];
      if (paramSchema && paramValue !== undefined && paramValue !== null) {
        const expectedType = paramSchema.type;
        const actualType = typeof paramValue;

        if (expectedType === 'string' && actualType !== 'string') {
          errors.push(`Parameter '${paramName}' must be a string`);
        } else if (expectedType === 'number' && actualType !== 'number') {
          errors.push(`Parameter '${paramName}' must be a number`);
        } else if (expectedType === 'boolean' && actualType !== 'boolean') {
          errors.push(`Parameter '${paramName}' must be a boolean`);
        } else if (expectedType === 'array' && !Array.isArray(paramValue)) {
          errors.push(`Parameter '${paramName}' must be an array`);
        }

        // Check enum values
        if (paramSchema.enum && !paramSchema.enum.includes(paramValue)) {
          errors.push(`Parameter '${paramName}' must be one of: ${paramSchema.enum.join(', ')}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Format tool result for chat response
   */
  formatToolResult(tool, result) {
    if (!result.success) {
      return `Tool "${tool.displayName}" failed: ${result.error}`;
    }

    // Try to format the result nicely
    const data = result.result;
    
    if (typeof data === 'string') {
      return data;
    }
    
    if (typeof data === 'object') {
      // For common API response patterns
      if (data.message) {
        return data.message;
      }
      if (data.text) {
        return data.text;
      }
      if (data.content) {
        return data.content;
      }
      
      // For structured data, provide a summary
      return `Tool "${tool.displayName}" executed successfully. Result: ${JSON.stringify(data, null, 2)}`;
    }
    
    return `Tool "${tool.displayName}" executed successfully.`;
  }
}

module.exports = new ExternalToolExecutor();
