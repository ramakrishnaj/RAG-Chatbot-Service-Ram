/**
 * LangChain Tool Adapter
 * Converts external tools into LangChain StructuredTool format
 */

const { tool } = require('@langchain/core/tools');
const { z } = require('zod');
const externalToolExecutor = require('./externalToolExecutor');
const logger = require('../utils/logger');

class LangChainToolAdapter {
  /**
   * Convert external tools to LangChain DynamicTools
   */
  static createLangChainTools(chatbotTools, messageId = null) {
      return chatbotTools.map((chatbotTool, index) => {
        const toolData = chatbotTool.tool;

        logger.info('🔨 Creating LangChain DynamicTool', {
          index,
          chatbotToolId: chatbotTool.id,
          toolId: toolData?.id,
          toolName: toolData?.name,
          toolDescription: toolData?.description,
          schema: toolData?.schema,
          toolObject: !!toolData
        });

        if (!toolData || !toolData.name || !toolData.description) {
          logger.error('🚨 Invalid tool object provided to LangChainToolAdapter', { tool: toolData });
          throw new Error(`Invalid tool object: name or description missing for tool at index ${index}`);
        }

      // Ensure schema is a valid JSON Schema object for OpenAI function calling
      let validSchema = toolData.schema;
      if (!validSchema || typeof validSchema !== 'object' || !validSchema.type) {
        validSchema = {
          type: 'object',
          properties: {},
          required: []
        };
        logger.warn('⚠️ Tool schema was invalid or missing, using default empty object schema', { toolName: toolData.name });
      }

      // Convert JSON Schema to Zod schema for LangChain compatibility
      let zodSchema;
      if (validSchema && validSchema.properties && Object.keys(validSchema.properties).length > 0) {
        // Create Zod schema from JSON Schema properties
        const zodFields = {};
        Object.entries(validSchema.properties).forEach(([key, prop]) => {
          if (prop.type === 'string') {
            zodFields[key] = z.string().describe(prop.description || `${key} parameter`);
          } else if (prop.type === 'number') {
            zodFields[key] = z.number().describe(prop.description || `${key} parameter`);
          } else if (prop.type === 'boolean') {
            zodFields[key] = z.boolean().describe(prop.description || `${key} parameter`);
          } else {
            zodFields[key] = z.string().describe(prop.description || `${key} parameter`);
          }
          
          // Make optional if not required
          if (!validSchema.required || !validSchema.required.includes(key)) {
            zodFields[key] = zodFields[key].optional();
          }
        });
        zodSchema = z.object(zodFields);
      } else {
        // Default schema for tools with no parameters
        zodSchema = z.object({});
      }

      // Use the modern `tool` function from LangChain v1.x
      return tool(
        async (input) => {
          try {
            logger.info('🔧 LangChain tool execution started', {
              toolName: toolData.name,
              input: input,
              inputType: typeof input,
              messageId: messageId,
              toolEndpoint: toolData.endpoint
            });

            // Input is already parsed by LangChain/Zod in v1.x
            const parameters = input || {};

            logger.info('🔧 About to execute external tool', {
              toolName: toolData.name,
              parameters,
              toolEndpoint: toolData.endpoint,
              messageId
            });

            // Execute the external tool
            const result = await externalToolExecutor.executeExternalTool(
              toolData,
              parameters,
              messageId
            );

            logger.info('🎯 Tool execution completed', {
              toolName: toolData.name,
              success: result.success,
              status: result.status,
              duration: result.duration,
              toolCallId: result.toolCallId
            });

            if (result.success) {
              // Return the result in a format LangChain can use
              let formattedResult;
              if (typeof result.result === 'string') {
                formattedResult = result.result;
              } else if (typeof result.result === 'object') {
                formattedResult = JSON.stringify(result.result);
              } else {
                formattedResult = `Tool executed successfully: ${JSON.stringify(result.result)}`;
              }
              
              logger.info('✅ Returning tool result to LangChain', {
                toolName: toolData.name,
                formattedResult
              });
              
              return formattedResult;
            } else {
              logger.error('❌ Tool execution failed', {
                toolName: toolData.name,
                error: result.error
              });
              throw new Error(`Tool "${toolData.displayName}" failed: ${result.error}`);
            }

          } catch (error) {
            logger.error(`💥 Error during tool execution for ${toolData.name}:`, error);
            throw error;
          }
        },
        {
          name: toolData.name,
          description: toolData.description,
          schema: zodSchema,
        }
      );
    });
  }

  /**
   * Create a tool executor that can be used with LangChain agents
   */
  static createToolExecutor(chatbotTools, messageId = null) {
    const tools = this.createLangChainTools(chatbotTools, messageId);
    
    return {
      tools,
      toolMap: tools.reduce((map, tool) => {
        map[tool.name] = tool;
        return map;
      }, {})
    };
  }
}


module.exports = LangChainToolAdapter;
