#!/usr/bin/env node

/**
 * REAL test using actual ExecutionOrchestrator system components
 * Tests genuine AI (MagnitudeExecutor) vs Snippet (PlaywrightExecutor) execution
 */

const path = require('path');
const fs = require('fs').promises;

// Import actual system components
const { ExecutionOrchestrator } = require('./dist/main/execution-orchestrator');

const TEST_CREDENTIALS = {
  LOGIN_ID: 'shane@source.shop',
  PASSWORD: '#QuickFind'
};

async function testRealExecution() {
  console.log('🚀 REAL AI vs Snippet Execution Test');
  console.log('===================================');
  console.log('Using actual ExecutionOrchestrator with MagnitudeExecutor and PlaywrightExecutor\n');

  try {
    // Initialize real ExecutionOrchestrator
    const orchestrator = new ExecutionOrchestrator({
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: 60000
    });

    console.log('✅ ExecutionOrchestrator initialized');

    // Test AI-preferred spec
    console.log('\n🧪 Testing AI-Preferred Intent Spec');
    console.log('=====================================');
    
    const aiSpec = JSON.parse(await fs.readFile('zoho-intent-spec-ai-preferred.json', 'utf8'));
    
    // Replace parameters with actual credentials
    const aiSpecWithCreds = {
      ...aiSpec,
      parameterValues: {
        LOGIN_ID: TEST_CREDENTIALS.LOGIN_ID,
        PASSWORD: TEST_CREDENTIALS.PASSWORD
      }
    };

    const aiResult = await orchestrator.executeIntentSpec(aiSpecWithCreds);
    
    console.log('📊 AI-Preferred Results:');
    console.log(`   Success: ${aiResult.success}`);
    console.log(`   Steps: ${aiResult.steps.length}`);
    console.log(`   Duration: ${aiResult.executionTime}ms`);
    console.log(`   Final URL: ${aiResult.finalUrl}`);
    console.log(`   Errors: ${aiResult.errors?.length || 0}`);

    // Wait between tests
    console.log('\n⏳ Waiting 5 seconds between tests...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Test Snippet-preferred spec
    console.log('\n🧪 Testing Snippet-Preferred Intent Spec');
    console.log('=========================================');
    
    const snippetSpec = JSON.parse(await fs.readFile('zoho-intent-spec-snippet-preferred.json', 'utf8'));
    
    // Replace parameters with actual credentials
    const snippetSpecWithCreds = {
      ...snippetSpec,
      parameterValues: {
        LOGIN_ID: TEST_CREDENTIALS.LOGIN_ID,
        PASSWORD: TEST_CREDENTIALS.PASSWORD
      }
    };

    const snippetResult = await orchestrator.executeIntentSpec(snippetSpecWithCreds);
    
    console.log('📊 Snippet-Preferred Results:');
    console.log(`   Success: ${snippetResult.success}`);
    console.log(`   Steps: ${snippetResult.steps.length}`);
    console.log(`   Duration: ${snippetResult.executionTime}ms`);
    console.log(`   Final URL: ${snippetResult.finalUrl}`);
    console.log(`   Errors: ${snippetResult.errors?.length || 0}`);

    // Generate real comparison
    console.log('\n🏁 REAL COMPARISON');
    console.log('==================');
    console.log(`AI Success: ${aiResult.success} vs Snippet Success: ${snippetResult.success}`);
    console.log(`AI Duration: ${aiResult.executionTime}ms vs Snippet Duration: ${snippetResult.executionTime}ms`);
    console.log(`AI Errors: ${aiResult.errors?.length || 0} vs Snippet Errors: ${snippetResult.errors?.length || 0}`);

    // Check if we actually reached post-authentication
    const aiReachedDashboard = aiResult.finalUrl && (aiResult.finalUrl.includes('inventory.zoho.com') || aiResult.finalUrl.includes('dashboard'));
    const snippetReachedDashboard = snippetResult.finalUrl && (snippetResult.finalUrl.includes('inventory.zoho.com') || snippetResult.finalUrl.includes('dashboard'));
    
    console.log(`AI reached dashboard: ${aiReachedDashboard}`);
    console.log(`Snippet reached dashboard: ${snippetReachedDashboard}`);

    // Save real results
    const realResults = {
      timestamp: new Date().toISOString(),
      aiResult,
      snippetResult,
      comparison: {
        aiReachedDashboard,
        snippetReachedDashboard,
        fasterMethod: aiResult.executionTime < snippetResult.executionTime ? 'AI' : 'Snippet',
        timeDifference: Math.abs(aiResult.executionTime - snippetResult.executionTime)
      }
    };

    await fs.writeFile(`real-ai-vs-snippet-results-${Date.now()}.json`, JSON.stringify(realResults, null, 2));
    
    console.log('\n✅ Real test completed with actual system components!');
    
    // Clean up
    await orchestrator.cleanup?.();
    
    return realResults;

  } catch (error) {
    console.error('❌ Real test failed:', error.message);
    if (error.stack) {
      console.error('Stack:', error.stack);
    }
    throw error;
  }
}

if (require.main === module) {
  testRealExecution().catch(error => {
    console.error('\n💥 Test failed:', error.message);
    process.exit(1);
  });
}