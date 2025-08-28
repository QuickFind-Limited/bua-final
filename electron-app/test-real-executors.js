#!/usr/bin/env node

/**
 * REAL test using actual MagnitudeExecutor and PlaywrightExecutor
 * Tests with external Chromium (not WebView) 
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;

// Import actual system components  
const { MagnitudeExecutor } = require('./dist/main/magnitude-executor');
const { PlaywrightExecutor } = require('./dist/main/playwright-executor');

const TEST_CREDENTIALS = {
  LOGIN_ID: 'shane@source.shop',
  PASSWORD: '#QuickFind'
};

async function testRealExecutors() {
  console.log('🚀 REAL Executor Test - AI vs Snippet');
  console.log('====================================');
  console.log('Using actual MagnitudeExecutor and PlaywrightExecutor with external Chromium\n');

  let aiResult = null;
  let snippetResult = null;

  try {
    // Test AI execution with MagnitudeExecutor
    console.log('🧪 Testing AI Execution (MagnitudeExecutor)');
    console.log('===========================================');
    
    const aiSpec = JSON.parse(await fs.readFile('zoho-intent-spec-ai-preferred.json', 'utf8'));
    const aiVariables = {
      LOGIN_ID: TEST_CREDENTIALS.LOGIN_ID,
      PASSWORD: TEST_CREDENTIALS.PASSWORD
    };

    const magnitudeExecutor = new MagnitudeExecutor({
      headless: false,
      timeout: 60000,
      saveScreenshots: true
    });

    const aiStartTime = Date.now();
    
    try {
      aiResult = await magnitudeExecutor.executeFlow(aiSpec, aiVariables);
      aiResult.duration = Date.now() - aiStartTime;
      
      console.log('📊 AI (Magnitude) Results:');
      console.log(`   Success: ${aiResult.success}`);
      console.log(`   Duration: ${aiResult.duration}ms`);
      console.log(`   Steps: ${aiResult.steps?.length || 'Unknown'}`);
      console.log(`   Final URL: ${aiResult.finalUrl || 'Unknown'}`);
      console.log(`   AI Usage: ${aiResult.aiUsageCount || 0}`);
      console.log(`   Snippet Usage: ${aiResult.snippetUsageCount || 0}`);
    } catch (error) {
      console.log(`❌ AI execution failed: ${error.message}`);
      aiResult = { 
        success: false, 
        error: error.message, 
        duration: Date.now() - aiStartTime,
        aiUsageCount: 0,
        snippetUsageCount: 0
      };
    } finally {
      await magnitudeExecutor.cleanup?.();
    }

    // Wait between tests
    console.log('\n⏳ Waiting 5 seconds between tests...');
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Test Snippet execution with PlaywrightExecutor
    console.log('\n🧪 Testing Snippet Execution (PlaywrightExecutor)');
    console.log('================================================');
    
    const snippetSpec = JSON.parse(await fs.readFile('zoho-intent-spec-snippet-preferred.json', 'utf8'));
    
    const playwrightExecutor = new PlaywrightExecutor({
      headless: false,
      timeout: 60000,
      saveScreenshots: true
    });

    const snippetStartTime = Date.now();
    
    try {
      // Initialize with external browser
      await playwrightExecutor.initialize();
      
      // Navigate to the URL
      await playwrightExecutor.navigate(snippetSpec.url);
      
      snippetResult = {
        success: true,
        steps: [],
        duration: 0,
        snippetUsageCount: 0,
        aiUsageCount: 0,
        finalUrl: '',
        errors: []
      };

      // Execute each step
      for (let i = 0; i < snippetSpec.steps.length; i++) {
        const step = snippetSpec.steps[i];
        const stepStartTime = Date.now();
        
        console.log(`   Step ${i + 1}: ${step.name} (${step.prefer})`);
        
        try {
          // Process variables in step
          const processedStep = { ...step };
          if (step.snippet) {
            processedStep.snippet = step.snippet
              .replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID)
              .replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
          }
          if (step.value) {
            processedStep.value = step.value
              .replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID)
              .replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
          }

          const actionResult = await playwrightExecutor.executeAction(processedStep);
          
          const stepResult = {
            stepNumber: i + 1,
            name: step.name,
            preference: step.prefer,
            duration: Date.now() - stepStartTime,
            success: actionResult.success,
            error: actionResult.error
          };

          snippetResult.steps.push(stepResult);
          
          if (step.prefer === 'snippet') {
            snippetResult.snippetUsageCount++;
          } else {
            snippetResult.aiUsageCount++;
          }

          if (!actionResult.success) {
            snippetResult.errors.push(actionResult.error);
            console.log(`     ❌ Failed: ${actionResult.error}`);
          } else {
            console.log(`     ✅ Success in ${stepResult.duration}ms`);
          }

          // Handle wait conditions
          if (step.waitAfter) {
            await handleWaitCondition(playwrightExecutor.page, step.waitAfter);
          }

        } catch (stepError) {
          console.log(`     ❌ Step error: ${stepError.message}`);
          snippetResult.errors.push(stepError.message);
          snippetResult.steps.push({
            stepNumber: i + 1,
            name: step.name,
            preference: step.prefer,
            duration: Date.now() - stepStartTime,
            success: false,
            error: stepError.message
          });
        }
      }

      snippetResult.finalUrl = await playwrightExecutor.getCurrentUrl();
      snippetResult.success = snippetResult.errors.length === 0 || 
                              snippetResult.steps.filter(s => s.success).length >= 3;
      
    } catch (error) {
      console.log(`❌ Snippet execution failed: ${error.message}`);
      snippetResult = { 
        success: false, 
        error: error.message, 
        duration: Date.now() - snippetStartTime,
        aiUsageCount: 0,
        snippetUsageCount: 0
      };
    } finally {
      await playwrightExecutor.cleanup?.();
    }

    snippetResult.duration = Date.now() - snippetStartTime;

    console.log('\n📊 Snippet (Playwright) Results:');
    console.log(`   Success: ${snippetResult.success}`);
    console.log(`   Duration: ${snippetResult.duration}ms`);
    console.log(`   Steps: ${snippetResult.steps?.length || 0}`);
    console.log(`   Final URL: ${snippetResult.finalUrl || 'Unknown'}`);
    console.log(`   AI Usage: ${snippetResult.aiUsageCount || 0}`);
    console.log(`   Snippet Usage: ${snippetResult.snippetUsageCount || 0}`);
    console.log(`   Errors: ${snippetResult.errors?.length || 0}`);

    // Generate REAL comparison
    console.log('\n🏁 REAL COMPARISON - ACTUAL AI vs SNIPPET');
    console.log('==========================================');
    console.log(`AI (Magnitude) Success: ${aiResult.success} vs Snippet (Playwright) Success: ${snippetResult.success}`);
    console.log(`AI Duration: ${aiResult.duration}ms vs Snippet Duration: ${snippetResult.duration}ms`);
    console.log(`AI Usage: ${aiResult.aiUsageCount || 0} vs Snippet Usage: ${snippetResult.snippetUsageCount || 0}`);

    // Check if we reached post-authentication
    const aiReachedDashboard = aiResult.finalUrl && 
      (aiResult.finalUrl.includes('inventory.zoho.com') || 
       aiResult.finalUrl.includes('dashboard') ||
       aiResult.finalUrl.includes('mfa') ||
       !aiResult.finalUrl.includes('signin'));
       
    const snippetReachedDashboard = snippetResult.finalUrl && 
      (snippetResult.finalUrl.includes('inventory.zoho.com') || 
       snippetResult.finalUrl.includes('dashboard') ||
       snippetResult.finalUrl.includes('mfa') ||
       !snippetResult.finalUrl.includes('signin'));
       
    console.log(`AI reached beyond login: ${aiReachedDashboard} (${aiResult.finalUrl})`);
    console.log(`Snippet reached beyond login: ${snippetReachedDashboard} (${snippetResult.finalUrl})`);

    // Save REAL results
    const realResults = {
      timestamp: new Date().toISOString(),
      aiResult: {
        ...aiResult,
        executorType: 'MagnitudeExecutor (AI)',
        reachedDashboard: aiReachedDashboard
      },
      snippetResult: {
        ...snippetResult,
        executorType: 'PlaywrightExecutor (Snippet)',
        reachedDashboard: snippetReachedDashboard
      },
      comparison: {
        actualAI: true,
        actualSnippets: true,
        aiReachedDashboard,
        snippetReachedDashboard,
        fasterMethod: aiResult.duration < snippetResult.duration ? 'AI (Magnitude)' : 'Snippet (Playwright)',
        timeDifference: Math.abs(aiResult.duration - snippetResult.duration),
        aiActualUsage: aiResult.aiUsageCount || 0,
        snippetActualUsage: snippetResult.snippetUsageCount || 0
      }
    };

    await fs.writeFile(`real-executors-test-${Date.now()}.json`, JSON.stringify(realResults, null, 2));
    
    console.log('\n✅ REAL executor test completed!');
    console.log('   This used actual AI execution vs actual snippet execution');
    console.log('   Check the JSON results for complete details');
    
    return realResults;

  } catch (error) {
    console.error('❌ Real executor test failed:', error.message);
    if (error.stack) {
      console.error('Stack:', error.stack);
    }
    throw error;
  }
}

// Helper function for wait conditions
async function handleWaitCondition(page, waitCondition) {
  try {
    switch (waitCondition.type) {
      case 'element':
        await page.waitForSelector(waitCondition.condition, { timeout: waitCondition.timeout });
        break;
      case 'network':
        if (waitCondition.condition === 'navigation_or_xhr') {
          await Promise.race([
            page.waitForNavigation({ timeout: waitCondition.timeout }),
            page.waitForResponse(() => true, { timeout: waitCondition.timeout })
          ]);
        } else if (waitCondition.condition === 'idle') {
          await page.waitForLoadState('networkidle', { timeout: waitCondition.timeout });
        }
        break;
      case 'time':
        await page.waitForTimeout(waitCondition.timeout);
        break;
    }
  } catch (waitError) {
    console.log(`   ⏳ Wait condition failed: ${waitError.message}`);
  }
}

if (require.main === module) {
  testRealExecutors().catch(error => {
    console.error('\n💥 REAL test failed:', error.message);
    process.exit(1);
  });
}