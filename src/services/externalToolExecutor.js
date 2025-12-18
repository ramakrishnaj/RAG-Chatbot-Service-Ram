/**
 * External Tool Executor Service
 * Handles execution of EXTERNAL tools by making HTTP requests to their endpoints
 */

// Use built-in fetch in Node.js v18+
// const fetch = require('node-fetch'); // Not needed in Node.js v18+
const logger = require('../utils/logger');
const prismaManager = require('../config/prisma');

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

      // Prepare request configuration
      const requestConfig = {
        method: tool.method || 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...tool.headers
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

      // Handle body parameters
      if (Object.keys(bodyParams).length > 0 && ['POST', 'PUT', 'PATCH'].includes(requestConfig.method)) {
        requestConfig.body = JSON.stringify(bodyParams);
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

      // Parse response
      let result;
      const contentType = response.headers.get('content-type');
      
      if (contentType && contentType.includes('application/json')) {
        result = await response.json();
      } else {
        result = { 
          text: await response.text(),
          statusText: response.statusText 
        };
      }

      const duration = Date.now() - startTime;
      const success = response.ok;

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
