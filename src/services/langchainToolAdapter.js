/**
 * LangChain Tool Adapter
 * Converts external tools into LangChain StructuredTool format
 */

const { DynamicTool } = require('@langchain/core/tools');
const externalToolExecutor = require('./externalToolExecutor');
const logger = require('../utils/logger');

class LangChainToolAdapter {
  /**
   * Convert external tools to LangChain DynamicTools
   */
  static createLangChainTools(chatbotTools, messageId = null) {
    return chatbotTools.map((chatbotTool, index) => {
      const tool = chatbotTool.tool;

      logger.info('🔨 Creating LangChain DynamicTool', {
        index,
        chatbotToolId: chatbotTool.id,
        toolId: tool?.id,
        toolName: tool?.name,
        toolDescription: tool?.description,
        schema: tool?.schema,
        toolObject: !!tool
      });

      if (!tool || !tool.name || !tool.description) {
        logger.error('🚨 Invalid tool object provided to LangChainToolAdapter', { tool });
        throw new Error(`Invalid tool object: name or description missing for tool at index ${index}`);
      }

      // Ensure schema is a valid JSON Schema object for OpenAI function calling
      let validSchema = tool.schema;
      if (!validSchema || typeof validSchema !== 'object' || !validSchema.type) {
        validSchema = {
          type: 'object',
          properties: {},
          required: []
        };
        logger.warn('⚠️ Tool schema was invalid or missing, using default empty object schema', { toolName: tool.name });
      }

      // Create DynamicTool with proper schema
      return new DynamicTool({
        name: tool.name,
        description: tool.description,
        func: async (input) => {
          try {
            logger.info('🔧 LangChain tool execution started', {
              toolName: tool.name,
              input: input,
              inputType: typeof input,
              messageId: messageId,
              toolEndpoint: tool.endpoint
            });

            // Parse input - LangChain passes parameters as string or object
            let parameters = {};
            if (typeof input === 'string') {
              try {
                parameters = JSON.parse(input);
              } catch (e) {
                logger.warn(`Failed to parse tool input as JSON for tool ${tool.name}. Using as raw input.`);
                // For tools with no parameters, empty object is fine
                parameters = {};
              }
            } else if (typeof input === 'object' && input !== null) {
              parameters = input;
            }

            logger.info('🔧 About to execute external tool', {
              toolName: tool.name,
              parameters,
              toolEndpoint: tool.endpoint,
              messageId
            });

            // Execute the external tool
            const result = await externalToolExecutor.executeExternalTool(
              tool,
              parameters,
              messageId
            );

            logger.info('🎯 Tool execution completed', {
              toolName: tool.name,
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
                toolName: tool.name,
                formattedResult
              });
              
              return formattedResult;
            } else {
              logger.error('❌ Tool execution failed', {
                toolName: tool.name,
                error: result.error
              });
              throw new Error(`Tool "${tool.displayName}" failed: ${result.error}`);
            }

          } catch (error) {
            logger.error(`💥 Error during tool execution for ${tool.name}:`, error);
            throw error;
          }
        },
        // Pass the schema directly to the tool for OpenAI function calling
        // The schema property is used by createOpenAIFunctionsAgent to define the function signature
        schema: validSchema,
      });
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
