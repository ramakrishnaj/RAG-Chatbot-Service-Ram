/**
 * Test Setup Script
 * Validates the microservice configuration and dependencies
 */

const config = require('../src/config/app');
const prismaManager = require('../src/config/prisma');
const redisManager = require('../src/config/redis');
const logger = require('../src/utils/logger');

class SetupTester {
  constructor() {
    this.results = {
      config: false,
      database: false,
      redis: false,
      dependencies: false,
    };
  }

  /**
   * Test configuration
   */
  testConfiguration() {
    console.log('🔧 Testing Configuration...');
    
    try {
      // Test required configuration
      const requiredConfigs = [
        'server.port',
        'database.name',
        'database.username',
        'security.apiSecretKey',
      ];

      const missing = requiredConfigs.filter(key => {
        const value = key.split('.').reduce((obj, prop) => obj?.[prop], config);
        return !value;
      });

      if (missing.length > 0) {
        console.error('❌ Missing required configuration:', missing);
        return false;
      }

      // Test optional but important configs
      const warnings = [];
      
      if (!config.langchain.openaiApiKey) {
        warnings.push('OPENAI_API_KEY not set - AI features will not work');
      }

      if (!config.redis.host) {
        warnings.push('Redis not configured - some features may be limited');
      }

      if (warnings.length > 0) {
        console.warn('⚠️  Configuration warnings:');
        warnings.forEach(warning => console.warn(`   - ${warning}`));
      }

      console.log('✅ Configuration test passed');
      this.results.config = true;
      return true;

    } catch (error) {
      console.error('❌ Configuration test failed:', error.message);
      return false;
    }
  }

  /**
   * Test database connection
   */
  async testDatabase() {
    console.log('🗄️  Testing Database Connection...');
    
    try {
      await prismaManager.connect();
      
      // Test basic query and health check
      const healthCheck = await prismaManager.healthCheck();
      if (healthCheck.healthy) {
        console.log('✅ Database connection successful');
        console.log(`   Health check passed at: ${healthCheck.timestamp}`);
        
        // Test basic operations
        const stats = await prismaManager.getStats();
        if (stats.connectionInfo) {
          console.log(`   Active connections: ${stats.connectionInfo.active_connections}`);
        }
      } else {
        throw new Error(`Health check failed: ${healthCheck.error}`);
      }
      
      this.results.database = true;
      return true;

    } catch (error) {
      console.error('❌ Database connection failed:', error.message);
      console.error('   Please check your database configuration and ensure PostgreSQL is running');
      return false;
    }
  }

  /**
   * Test Redis connection
   */
  async testRedis() {
    console.log('🔴 Testing Redis Connection...');
    
    try {
      await redisManager.connect();
      
      if (redisManager.isHealthy()) {
        // Test basic operations
        await redisManager.set('test_key', 'test_value', 10);
        const value = await redisManager.get('test_key');
        await redisManager.del('test_key');
        
        if (value === 'test_value') {
          console.log('✅ Redis connection successful');
          this.results.redis = true;
          return true;
        } else {
          throw new Error('Redis test operation failed');
        }
      } else {
        throw new Error('Redis not healthy after connection');
      }

    } catch (error) {
      console.warn('⚠️  Redis connection failed:', error.message);
      console.warn('   Redis is optional - the service will work without it');
      console.warn('   Some features like advanced rate limiting may be limited');
      return false;
    }
  }

  /**
   * Test dependencies
   */
  testDependencies() {
    console.log('📦 Testing Dependencies...');
    
    try {
      // Test critical dependencies
      const criticalDeps = [
        'express',
        '@prisma/client',
        'winston',
        'joi',
        'socket.io',
      ];

      const missing = criticalDeps.filter(dep => {
        try {
          require(dep);
          return false;
        } catch (error) {
          return true;
        }
      });

      if (missing.length > 0) {
        console.error('❌ Missing critical dependencies:', missing);
        console.error('   Run: npm install');
        return false;
      }

      // Test optional dependencies
      const optionalDeps = [
        { name: 'redis', feature: 'Redis caching and rate limiting' },
        { name: 'langchain', feature: 'AI conversation processing' },
      ];

      optionalDeps.forEach(({ name, feature }) => {
        try {
          require(name);
          console.log(`✅ ${name} available - ${feature} enabled`);
        } catch (error) {
          console.warn(`⚠️  ${name} not available - ${feature} disabled`);
        }
      });

      console.log('✅ Dependencies test passed');
      this.results.dependencies = true;
      return true;

    } catch (error) {
      console.error('❌ Dependencies test failed:', error.message);
      return false;
    }
  }

  /**
   * Test environment setup
   */
  testEnvironment() {
    console.log('🌍 Testing Environment...');
    
    try {
      // Check Node.js version
      const nodeVersion = process.version;
      const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
      
      if (majorVersion < 18) {
        console.error(`❌ Node.js version ${nodeVersion} is too old. Requires >= 18.0.0`);
        return false;
      }

      console.log(`✅ Node.js version ${nodeVersion} is compatible`);

      // Check environment
      console.log(`✅ Environment: ${config.server.env}`);
      console.log(`✅ Port: ${config.server.port}`);

      return true;

    } catch (error) {
      console.error('❌ Environment test failed:', error.message);
      return false;
    }
  }

  /**
   * Run all tests
   */
  async runAllTests() {
    console.log('🚀 Starting Chatbot Microservice Setup Test\n');
    
    const tests = [
      { name: 'Environment', fn: () => this.testEnvironment() },
      { name: 'Configuration', fn: () => this.testConfiguration() },
      { name: 'Dependencies', fn: () => this.testDependencies() },
      { name: 'Database', fn: () => this.testDatabase() },
      { name: 'Redis', fn: () => this.testRedis() },
    ];

    let passed = 0;
    let failed = 0;

    for (const test of tests) {
      try {
        console.log(`\n--- ${test.name} Test ---`);
        const result = await test.fn();
        if (result) {
          passed++;
        } else {
          failed++;
        }
      } catch (error) {
        console.error(`❌ ${test.name} test error:`, error.message);
        failed++;
      }
    }

    // Summary
    console.log('\n' + '='.repeat(50));
    console.log('📊 TEST SUMMARY');
    console.log('='.repeat(50));
    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`📈 Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%`);

    if (failed === 0) {
      console.log('\n🎉 All tests passed! Your microservice is ready to run.');
      console.log('\nNext steps:');
      console.log('1. Run: npm run dev');
      console.log('2. Visit: http://localhost:3000/health');
      console.log('3. Check the logs for any issues');
    } else {
      console.log('\n⚠️  Some tests failed. Please fix the issues above before running the service.');
    }

    // Cleanup
    await this.cleanup();

    return failed === 0;
  }

  /**
   * Cleanup connections
   */
  async cleanup() {
    try {
      await prismaManager.disconnect();
      await redisManager.disconnect();
    } catch (error) {
      // Ignore cleanup errors
    }
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  const tester = new SetupTester();
  
  tester.runAllTests()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((error) => {
      console.error('Setup test failed:', error);
      process.exit(1);
    });
}

module.exports = SetupTester;
