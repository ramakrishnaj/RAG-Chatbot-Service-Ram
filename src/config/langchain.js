/**
 * LangChain Configuration
 * Setup for OpenAI, Pinecone, and RAG system
 */

const { ChatOpenAI, OpenAIEmbeddings } = require('@langchain/openai');
const { Pinecone } = require('@pinecone-database/pinecone');
const { PineconeStore } = require('@langchain/pinecone');
const { PromptTemplate } = require('@langchain/core/prompts');
const { RunnableSequence, RunnablePassthrough } = require('@langchain/core/runnables');
const { StringOutputParser } = require('@langchain/core/output_parsers');
// Helper function to format documents as string (replaces formatDocumentsAsString)
const formatDocumentsAsString = (docs) => {
  return docs.map(doc => doc.pageContent).join('\n\n');
};

const config = require('./app');
const logger = require('../utils/logger');

class LangChainManager {
  constructor() {
    this.openai = null;
    this.embeddings = null;
    this.pinecone = null;
    this.isInitialized = false;
  }

  /**
   * Initialize LangChain components
   */
  async initialize() {
    try {
      if (!config.langchain.openaiApiKey) {
        throw new Error('OpenAI API key is required for LangChain integration');
      }

      // Initialize OpenAI Chat Model
      this.openai = new ChatOpenAI({
        openAIApiKey: config.langchain.openaiApiKey,
        modelName: config.langchain.defaultModel || 'gpt-4o-mini',
        temperature: config.langchain.defaultTemperature || 0.7,
        maxTokens: config.langchain.defaultMaxTokens || 150,
      });

      // Initialize OpenAI Embeddings
      this.embeddings = new OpenAIEmbeddings({
        openAIApiKey: config.langchain.openaiApiKey,
        modelName: 'text-embedding-ada-002',
      });

      // Initialize Pinecone
      if (process.env.PINECONE_API_KEY) {
        this.pinecone = new Pinecone({
          apiKey: process.env.PINECONE_API_KEY,
        });
        logger.info('✅ Pinecone initialized successfully');
      } else {
        logger.warn('⚠️  Pinecone API key not provided - RAG features will be limited');
      }

      this.isInitialized = true;
      logger.info('✅ LangChain components initialized successfully');

    } catch (error) {
      logger.error('❌ Failed to initialize LangChain:', error);
      throw error;
    }
  }

  /**
   * Get OpenAI chat model with custom configuration
   */
  getChatModel(config = {}) {
    if (!this.isInitialized) {
      throw new Error('LangChain not initialized. Call initialize() first.');
    }

    return new ChatOpenAI({
      openAIApiKey: this.openai.openAIApiKey,
      modelName: config.model || 'gpt-4o-mini',
      temperature: config.temperature || 0.7,
      maxTokens: parseInt(config.maxTokens) || 150,
    });
  }

  /**
   * Get embeddings model
   */
  getEmbeddings() {
    if (!this.isInitialized) {
      throw new Error('LangChain not initialized. Call initialize() first.');
    }
    return this.embeddings;
  }

  /**
   * Get Pinecone vector store for a specific chatbot
   */
  async getVectorStore(chatbotId) {
    if (!this.pinecone) {
      throw new Error('Pinecone not initialized. Check PINECONE_API_KEY.');
    }

    try {
      const indexName = process.env.PINECONE_INDEX_NAME || 'chatbot-knowledge';
      const index = this.pinecone.Index(indexName);

      // Create vector store with namespace for this chatbot
      const vectorStore = await PineconeStore.fromExistingIndex(
        this.embeddings,
        {
          pineconeIndex: index,
          namespace: `chatbot_${chatbotId}`,
        }
      );

      return vectorStore;
    } catch (error) {
      logger.error('Error creating vector store:', error);
      throw error;
    }
  }

  /**
   * Create RAG chain for a chatbot
   */
  async createRAGChain(chatbotId, systemPrompt, chatModel = null) {
    try {
      const vectorStore = await this.getVectorStore(chatbotId);
      const retriever = vectorStore.asRetriever({
        k: 4, // Number of documents to retrieve
        searchType: 'similarity',
      });

      const model = chatModel || this.openai;

      // Create RAG prompt template
      const ragPrompt = PromptTemplate.fromTemplate(`
System: ${systemPrompt}

Context from knowledge base:
{context}

User Question: {question}

Answer based on the context above. If the context doesn't contain relevant information, say "I don't have information about that in my knowledge base. Please ask something else or contact support."

Answer:`);

      // Create the RAG chain
      const ragChain = RunnableSequence.from([
        {
          context: retriever.pipe(formatDocumentsAsString),
          question: new RunnablePassthrough(),
        },
        ragPrompt,
        model,
        new StringOutputParser(),
      ]);

      return ragChain;
    } catch (error) {
      logger.error('Error creating RAG chain:', error);
      throw error;
    }
  }

  /**
   * Create simple chat chain without RAG
   */
  async createSimpleChatChain(systemPrompt, chatModel = null) {
    try {
      const model = chatModel || this.openai;

      const simplePrompt = PromptTemplate.fromTemplate(`
System: ${systemPrompt}

User: {question}

Assistant:`);

      const simpleChain = RunnableSequence.from([
        simplePrompt,
        model,
        new StringOutputParser(),
      ]);

      return simpleChain;
    } catch (error) {
      logger.error('Error creating simple chat chain:', error);
      throw error;
    }
  }

  /**
   * Add documents to a chatbot's knowledge base
   */
  async addDocuments(chatbotId, documents) {
    try {
      const vectorStore = await this.getVectorStore(chatbotId);
      await vectorStore.addDocuments(documents);
      logger.info(`Added ${documents.length} documents to chatbot ${chatbotId}`);
      return true;
    } catch (error) {
      logger.error('Error adding documents:', error);
      throw error;
    }
  }

  /**
   * Delete all vectors from a namespace (used when deleting documents)
   */
  async deleteNamespace(namespace) {
    try {
      if (!this.pinecone) {
        throw new Error('Pinecone not initialized');
      }

      const indexName = process.env.PINECONE_INDEX_NAME;
      const index = this.pinecone.index(indexName);
      
      // Delete all vectors in the namespace
      await index.namespace(namespace).deleteAll();
      
      logger.info(`Deleted all vectors from namespace: ${namespace}`);
      return true;
    } catch (error) {
      logger.error(`Error deleting namespace ${namespace}:`, error);
      throw error;
    }
  }

  /**
   * Search documents in a chatbot's knowledge base
   */
  async searchDocuments(chatbotId, query, k = 4) {
    try {
      const vectorStore = await this.getVectorStore(chatbotId);
      const results = await vectorStore.similaritySearch(query, k);
      return results;
    } catch (error) {
      logger.error('Error searching documents:', error);
      throw error;
    }
  }

  /**
   * Delete all documents for a chatbot
   */
  async deleteAllDocuments(chatbotId) {
    try {
      if (!this.pinecone) {
        throw new Error('Pinecone not initialized');
      }

      const indexName = process.env.PINECONE_INDEX_NAME || 'chatbot-knowledge';
      const index = this.pinecone.Index(indexName);
      
      // Delete all vectors in the chatbot's namespace
      await index.namespace(`chatbot_${chatbotId}`).deleteAll();
      
      logger.info(`Deleted all documents for chatbot ${chatbotId}`);
      return true;
    } catch (error) {
      logger.error('Error deleting documents:', error);
      throw error;
    }
  }

  /**
   * Health check for LangChain components
   */
  async healthCheck() {
    const health = {
      langchain: {
        initialized: this.isInitialized,
        openai: !!this.openai,
        embeddings: !!this.embeddings,
        pinecone: !!this.pinecone,
      },
    };

    if (this.isInitialized && this.openai) {
      try {
        // Test OpenAI connection
        await this.openai.invoke('Test connection');
        health.langchain.openaiConnection = 'healthy';
      } catch (error) {
        health.langchain.openaiConnection = 'error';
        health.langchain.openaiError = error.message;
      }
    }

    if (this.pinecone) {
      try {
        // Test Pinecone connection
        const indexName = process.env.PINECONE_INDEX_NAME || 'chatbot-knowledge';
        await this.pinecone.describeIndex(indexName);
        health.langchain.pineconeConnection = 'healthy';
      } catch (error) {
        health.langchain.pineconeConnection = 'error';
        health.langchain.pineconeError = error.message;
      }
    }

    return health;
  }
}

// Create singleton instance
const langchainManager = new LangChainManager();

module.exports = langchainManager;