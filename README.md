# 🤖 AI Chatbot Microservice

A production-ready Node.js microservice for AI-powered chatbots with advanced LangChain integration, RAG capabilities, and seamless PHP dashboard integration.

## 🏗️ Architecture Overview

This enterprise-grade microservice provides:
- **🤖 AI-Powered Chatbots**: Advanced conversational AI with OpenAI GPT models
- **📚 RAG Knowledge Base**: Document processing with vector embeddings and semantic search
- **🎨 Embeddable Widgets**: Customizable JavaScript widgets for any website
- **🔧 Tool Integration**: Extensible tool system with custom tools
- **📊 Analytics & Monitoring**: Comprehensive conversation tracking and performance metrics
- **🔗 PHP Integration**: RESTful APIs designed for existing PHP dashboard systems
- **⚡ Real-time Chat**: WebSocket support with Socket.IO
- **🚀 Background Processing**: Scalable job queues for document processing

## ✨ Features

### 🎯 Core Features ✅ PRODUCTION READY
- ✅ **Modular Architecture**: Clean, maintainable microservice design
- ✅ **PostgreSQL Database**: Robust data storage with Prisma ORM
- ✅ **Redis Caching**: Advanced caching and session management
- ✅ **Rate Limiting**: Multi-tier rate limiting with Redis backing
- ✅ **Request Logging**: Structured logging with Winston and daily rotation
- ✅ **Health Monitoring**: Comprehensive health checks and metrics
- ✅ **CORS Support**: Flexible CORS configuration for widget embedding
- ✅ **Security**: API key validation, HMAC signatures, input sanitization

### 🧠 AI & Machine Learning ✅ IMPLEMENTED
- ✅ **LangChain Integration**: Full LangChain framework integration
- ✅ **OpenAI GPT Models**: Support for GPT-3.5-turbo, GPT-4, and GPT-4-turbo
- ✅ **RAG System**: Retrieval-Augmented Generation with document context
- ✅ **Vector Embeddings**: Pinecone vector database integration
- ✅ **Semantic Search**: Advanced document similarity search
- ✅ **Conversation Memory**: Context-aware chat with message history

### 📄 Document Processing ✅ IMPLEMENTED
- ✅ **Multi-format Support**: PDF, TXT, DOC, DOCX document processing
- ✅ **Supabase Storage**: Cloud file storage and management
- ✅ **Background Processing**: Async document parsing with Bull queues
- ✅ **Text Chunking**: Intelligent document segmentation
- ✅ **Vector Generation**: Automatic embedding creation and storage
- ✅ **Document Library**: Shared document management across chatbots

### 🔧 Tool System ✅ IMPLEMENTED
- ✅ **Built-in Tools**: Weather, Email, Appointments, Web Search, URL Fetch
- ✅ **Custom Tools**: User-defined tool creation and management
- ✅ **Tool Testing**: Built-in tool execution testing
- ✅ **Tool Attachment**: Link tools to specific chatbots
- ✅ **Function Calling**: OpenAI function calling integration

### 🎨 Widget System ✅ IMPLEMENTED
- ✅ **Embeddable Widget**: Vanilla JavaScript chat widget
- ✅ **Responsive Design**: Mobile and desktop optimized
- ✅ **Customizable Appearance**: Colors, positioning, branding
- ✅ **Real-time Chat**: WebSocket-powered messaging
- ✅ **Easy Integration**: Single script tag deployment
- ✅ **Cross-domain Support**: CORS-enabled for any website

### 📊 Analytics & Monitoring ✅ IMPLEMENTED
- ✅ **Conversation Tracking**: Complete chat session analytics
- ✅ **Performance Metrics**: Request timing and system health
- ✅ **Daily Analytics**: Aggregated conversation statistics
- ✅ **Error Tracking**: Comprehensive error logging and monitoring
- ✅ **Security Logging**: Authentication and rate limit monitoring

## 📋 Prerequisites

- **Node.js** >= 18.0.0
- **PostgreSQL** >= 12
- **Redis** >= 6 (optional but recommended)
- **OpenAI API Key** (for AI features)
- **Pinecone Account** (for vector search)
- **Supabase Account** (for file storage)

## 🛠️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd chatbot-microservice
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Setup environment variables**
   ```bash
   cp env.example .env
   # Edit .env with your configuration (see Configuration section)
   ```

4. **Setup database**
   ```bash
   # Create PostgreSQL database
   createdb chatbot_microservice
   
   # Generate Prisma client
   npm run db:generate
   
   # Run database migrations
   npm run db:migrate
   ```

5. **Start the service**
   ```bash
   # Development mode with auto-reload
   npm run dev
   
   # Production mode
   npm start
   ```

## ⚙️ Configuration

### Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| **Server Configuration** |
| `NODE_ENV` | Environment (development/production) | No | `development` |
| `PORT` | Server port | No | `3000` |
| `API_VERSION` | API version | No | `v1` |
| **Database Configuration** |
| `DATABASE_URL` | PostgreSQL connection string | Yes | - |
| `DB_HOST` | PostgreSQL host | No | `localhost` |
| `DB_PORT` | PostgreSQL port | No | `5432` |
| `DB_NAME` | Database name | Yes | `chatbot_microservice` |
| `DB_USER` | Database user | Yes | `postgres` |
| `DB_PASSWORD` | Database password | Yes | - |
| **Redis Configuration** |
| `REDIS_HOST` | Redis host | No | `localhost` |
| `REDIS_PORT` | Redis port | No | `6379` |
| `REDIS_PASSWORD` | Redis password | No | - |
| `REDIS_DB` | Redis database number | No | `0` |
| **AI Configuration** |
| `OPENAI_API_KEY` | OpenAI API key | Yes | - |
| `OPENAI_MODEL` | Default GPT model | No | `gpt-3.5-turbo` |
| `OPENAI_TEMPERATURE` | AI response creativity | No | `0.7` |
| `OPENAI_MAX_TOKENS` | Max response length | No | `150` |
| **Vector Database** |
| `PINECONE_API_KEY` | Pinecone API key | Yes | - |
| `PINECONE_INDEX_NAME` | Pinecone index name | No | `chatbot-knowledge` |
| `PINECONE_ENVIRONMENT` | Pinecone environment | Yes | - |
| **File Storage** |
| `SUPABASE_URL` | Supabase project URL | Yes | - |
| `SUPABASE_ANON_KEY` | Supabase anon key | Yes | - |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service key | Yes | - |
| `SUPABASE_STORAGE_BUCKET` | Storage bucket name | No | `chatbot-documents` |
| **Security** |
| `API_SECRET_KEY` | API secret for PHP integration | Yes | - |
| `ALLOWED_ORIGINS` | CORS allowed origins | No | `*` |
| `RATE_LIMIT_WINDOW_MS` | Rate limit window | No | `900000` |
| `RATE_LIMIT_MAX_REQUESTS` | Max requests per window | No | `100` |

## 🔌 API Endpoints

### Health & System
- `GET /health` - Comprehensive service health check
- `GET /version` - Service version and environment info
- `GET /` - Service status and documentation links
- `GET /api/docs` - Interactive Swagger API documentation

### 🤖 Chatbot Management ✅ IMPLEMENTED
- `POST /api/v1/chatbots` - Create new chatbot
- `GET /api/v1/chatbots` - List user's chatbots (paginated)
- `GET /api/v1/chatbots/:id` - Get chatbot details
- `PUT /api/v1/chatbots/:id` - Update chatbot configuration
- `DELETE /api/v1/chatbots/:id` - Delete chatbot
- `POST /api/v1/chatbots/:id/publish` - Publish/unpublish chatbot
- `GET /api/v1/chatbots/:id/embed-code` - Generate embed code

### 💬 Chat API ✅ IMPLEMENTED
- `POST /api/v1/chat/init` - Initialize chat session
- `POST /api/v1/chat/message` - Send chat message with AI response
- `GET /api/v1/chat/conversation/:id` - Get conversation history
- `WebSocket /socket.io` - Real-time chat with typing indicators

### 🎨 Widget API ✅ IMPLEMENTED (Public Endpoints)
- `GET /api/v1/widget/:chatbotId/config` - Get widget configuration
- `POST /api/v1/widget/:chatbotId/chat/init` - Initialize widget chat
- `POST /api/v1/widget/:chatbotId/chat/message` - Send widget message
- `GET /widget/chatbot-widget.js` - Widget JavaScript file

### 📚 Document Library ✅ IMPLEMENTED
- `POST /api/v1/library/documents` - Upload document (PDF/DOC/TXT)
- `GET /api/v1/library/documents` - List user's documents
- `GET /api/v1/library/documents/:id` - Get document details
- `DELETE /api/v1/library/documents/:id` - Delete document
- `POST /api/v1/chatbots/:id/documents` - Link document to chatbot
- `DELETE /api/v1/chatbots/:chatbotId/documents/:documentId` - Unlink document

### 🔧 Tool Management ✅ IMPLEMENTED
- `POST /api/v1/tools` - Create custom tool
- `GET /api/v1/tools` - List available tools (custom only)
- `GET /api/v1/tools/:id` - Get tool details
- `PUT /api/v1/tools/:id` - Update custom tool
- `DELETE /api/v1/tools/:id` - Delete custom tool
- `POST /api/v1/tools/:id/test` - Test tool execution
- `POST /api/v1/chatbots/:id/tools` - Attach tool to chatbot
- `DELETE /api/v1/chatbots/:chatbotId/tools/:toolId` - Detach tool

## 🏛️ Project Structure

```
chatbot-microservice/
├── src/
│   ├── config/              # Configuration management
│   │   ├── app.js          # Main app configuration
│   │   ├── prisma.js       # Prisma database client
│   │   ├── redis.js        # Redis client configuration
│   │   ├── langchain.js    # LangChain & AI setup
│   │   ├── supabase.js     # Supabase storage client
│   │   ├── queue.js        # Bull job queue setup
│   │   └── swagger.js      # API documentation
│   ├── gateway/            # API Gateway layer
│   │   ├── middleware/     # Security & validation middleware
│   │   └── validators/     # Request validation schemas
│   ├── modules/            # Business logic modules
│   │   ├── chatbot/        # Chatbot CRUD operations
│   │   ├── chat/           # AI chat engine
│   │   ├── library/        # Document management
│   │   ├── tools/          # Tool system
│   │   └── widget/         # Embeddable widget API
│   ├── services/           # Core business services
│   │   ├── toolService.js  # Tool management service
│   │   ├── documentProcessor.js # Document processing
│   ├── workers/            # Background job processors
│   │   └── documentWorker.js # Document processing worker
│   ├── utils/              # Utility functions
│   │   ├── logger.js       # Winston logging setup
│   │   ├── constants.js    # Application constants
│   │   └── helpers.js      # Helper functions
│   └── app.js              # Main application entry point
├── prisma/                 # Database schema & migrations
│   ├── schema.prisma       # Database schema definition
│   └── migrations/         # Database migration files
├── public/                 # Static assets
│   ├── widget/            # Widget JavaScript files
│   └── test-widget.html   # Widget demo page
├── docs/                   # API documentation
│   └── api/               # OpenAPI specifications
├── logs/                   # Application logs
└── package.json           # Dependencies and scripts
```

## 🔧 Development

### Running in Development Mode
```bash
# Start with auto-reload
npm run dev

# Start with debugging
DEBUG=* npm run dev
```

### Database Operations
```bash
# Generate Prisma client after schema changes
npm run db:generate

# Create and apply new migration
npm run db:migrate

# Reset database (development only)
npm run db:reset

# Open Prisma Studio (database GUI)
npm run db:studio
```

### Code Quality
```bash
# Lint code
npm run lint

# Fix linting issues automatically
npm run lint:fix

# Format code with Prettier
npm run format

# Check code formatting
npm run format:check
```

### Testing
```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Run test setup script
npm run test:setup
```

## 📊 Monitoring & Observability

### Health Checks
Comprehensive health monitoring at `/health` endpoint:
- ✅ **Database connectivity** (PostgreSQL via Prisma)
- ✅ **Redis connectivity** (optional)
- ✅ **LangChain service status** (OpenAI API)
- ✅ **Pinecone vector database** status
- ✅ **Supabase storage** connectivity
- ✅ **Background job queues** status
- ✅ **System metrics** (uptime, memory, CPU)

### Logging System
Structured logging with Winston:
- **📝 Request/Response logging** with performance metrics
- **🔒 Security event logging** (auth failures, rate limits)
- **❌ Error tracking** with full stack traces
- **📊 Performance monitoring** (slow queries, API response times)
- **🔄 Background job logging** (document processing, failures)
- **📁 Daily log rotation** with configurable retention

### Performance Metrics
- **⚡ API response times** and throughput
- **💾 Database query performance** monitoring
- **🔄 Background job** processing statistics
- **📈 Chat conversation** metrics and analytics
- **🚦 Rate limiting** statistics and violations

## 🚀 Deployment

### Production Environment Setup

1. **Database Setup**
   ```bash
   # Create production database
   createdb chatbot_microservice_prod
   
   # Set DATABASE_URL environment variable
   export DATABASE_URL="postgresql://user:password@localhost:5432/chatbot_microservice_prod"
   
   # Run production migrations
   npm run db:migrate:prod
   ```

2. **Redis Setup** (Recommended)
   ```bash
   # Install and configure Redis
   sudo apt install redis-server
   sudo systemctl enable redis-server
   ```

3. **Process Management**
   ```bash
   # Install PM2 for process management
   npm install -g pm2
   
   # Start application with PM2
   pm2 start src/app.js --name chatbot-microservice
   
   # Setup PM2 startup script
   pm2 startup
   pm2 save
   ```

4. **Reverse Proxy (Nginx)**
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       
       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

### Production Considerations
- **🔒 SSL/TLS**: Use Let's Encrypt or commercial certificates
- **🔥 Firewall**: Configure UFW or iptables for security
- **📊 Monitoring**: Set up monitoring with Prometheus/Grafana
- **🚨 Alerting**: Configure alerts for system health
- **💾 Backups**: Automated database and file backups
- **🔄 Updates**: Blue-green deployment strategy
- **📈 Scaling**: Horizontal scaling with load balancers

## 🔗 Integration with PHP Dashboard

### API Authentication
All API requests require authentication headers:

```javascript
// Required headers for all API calls
{
  'X-API-Key': 'your_api_key_from_php_system',
  'X-User-ID': 'user_id_from_php_database',
  'Content-Type': 'application/json'
}
```

### Example PHP Integration
```php
<?php
class ChatbotMicroservice {
    private $baseUrl = 'http://localhost:3000/api/v1';
    private $apiKey = 'your_api_key';
    
    public function createChatbot($userId, $chatbotData) {
        $headers = [
            'X-API-Key: ' . $this->apiKey,
            'X-User-ID: ' . $userId,
            'Content-Type: application/json'
        ];
        
        $response = $this->makeRequest('POST', '/chatbots', $chatbotData, $headers);
        return json_decode($response, true);
    }
    
    private function makeRequest($method, $endpoint, $data = null, $headers = []) {
        $curl = curl_init();
        curl_setopt_array($curl, [
            CURLOPT_URL => $this->baseUrl . $endpoint,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_POSTFIELDS => $data ? json_encode($data) : null,
        ]);
        
        $response = curl_exec($curl);
        curl_close($curl);
        return $response;
    }
}
```

### Widget Integration
```html
<!-- Simple widget integration -->
<script src="http://your-domain.com/widget/chatbot-widget.js" 
        data-chatbot-id="your-chatbot-id">
</script>

<!-- Advanced widget integration with custom configuration -->
<script>
window.chatbotConfig = {
    apiUrl: 'http://your-domain.com',
    chatbotId: 'your-chatbot-id',
    theme: {
        primaryColor: '#007bff',
        position: 'bottom-right'
    }
};
</script>
<script src="http://your-domain.com/widget/chatbot-widget.js"></script>
```

## 🧪 Testing & Demo

### Live Demo
Visit the test page to see the widget in action:
```bash
# Start the service
npm run dev

# Open browser to
http://localhost:3000/test-widget.html
```

### API Testing
Interactive API documentation available at:
```
http://localhost:3000/api/docs
```

### Built-in Tools Demo
Test custom tools:
- **🌤️ Weather Tool**: Get weather information for any location
- **📧 Email Tool**: Send emails (mock implementation)
- **📅 Appointment Tool**: Book appointments (mock implementation)
- **🔍 Web Search Tool**: Search the web (mock implementation)
- **🌐 URL Fetch Tool**: Extract content from URLs

## 📚 Documentation

- **📖 API Documentation**: Available at `/api/docs` when running
- **🏗️ Architecture Guide**: See `/docs/architecture.md`
- **🔧 Configuration Guide**: See `/docs/configuration.md`
- **🚀 Deployment Guide**: See `/docs/deployment.md`
- **🧪 Testing Guide**: See `/docs/testing.md`

## 🤝 Contributing

1. **Fork the repository**
2. **Create a feature branch**: `git checkout -b feature/amazing-feature`
3. **Make your changes** with proper tests
4. **Follow code style**: Run `npm run lint` and `npm run format`
5. **Test your changes**: Run `npm test`
6. **Commit your changes**: `git commit -m 'Add amazing feature'`
7. **Push to the branch**: `git push origin feature/amazing-feature`
8. **Open a Pull Request**

## 📝 License

MIT License - see [LICENSE](LICENSE) file for details.

## 📞 Support & Community

- **🐛 Bug Reports**: [Create an issue](https://github.com/yourusername/chatbot-microservice/issues)
- **💡 Feature Requests**: [Request a feature](https://github.com/yourusername/chatbot-microservice/issues)
- **📖 Documentation**: Check `/docs` folder and `/api/docs` endpoint
- **💬 Discussions**: [GitHub Discussions](https://github.com/yourusername/chatbot-microservice/discussions)

## 🏆 Acknowledgments

- **LangChain** - For the amazing AI framework
- **OpenAI** - For GPT models and embeddings
- **Pinecone** - For vector database capabilities
- **Supabase** - For storage and backend services
- **Prisma** - For the excellent database toolkit

---

## 🎯 **Status: ✅ Production Ready**

**This is a fully functional, enterprise-grade AI chatbot microservice ready for production deployment!**

### Key Capabilities:
- 🤖 **AI-Powered Conversations** with GPT models
- 📚 **RAG Knowledge Base** with document processing
- 🎨 **Embeddable Widgets** for any website
- 🔧 **Extensible Tool System** with custom tools
- 📊 **Complete Analytics** and monitoring
- 🚀 **Scalable Architecture** with background processing
- 🔗 **PHP Integration** ready for existing dashboards

**Ready to deploy and start serving AI-powered chatbots! 🚀**