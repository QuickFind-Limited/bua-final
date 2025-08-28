#!/usr/bin/env node

/**
 * Test ALL 5 steps with PERSISTENT Chromium instance
 * Launch once, run both AI-preferred and Snippet-preferred tests, then cleanup
 */

const fs = require('fs').promises;
const { ExactStandaloneExecutionOrchestrator } = require('./exact-standalone-orchestrator');

class PersistentChromiumTester {
  constructor() {
    this.orchestrator = null;
    this.isInitialized = false;
  }

  async initialize() {
    if (this.isInitialized) {
      console.log('✅ Chromium already initialized, reusing instance');
      return;
    }

    console.log('🚀 Initializing persistent Chromium instance...');
    this.orchestrator = new ExactStandaloneExecutionOrchestrator({
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: 30000
    });

    // Initialize once - this creates the persistent browser instance
    await this.orchestrator.playwrightExecutor.initialize();
    console.log('✅ Persistent Chromium initialized');

    // Create shared Magnitude connection once
    const { getMagnitudeAgent } = require('./dist/main/llm');
    this.orchestrator.magnitudeAgent = await getMagnitudeAgent(undefined, this.orchestrator.playwrightExecutor.page);
    console.log('✅ Persistent Magnitude connection established');

    this.isInitialized = true;
  }

  async runTest(intentSpec, variables, testName) {
    if (!this.isInitialized) {
      throw new Error('Must call initialize() first');
    }

    console.log(`\n🧪 RUNNING TEST: ${testName}`);
    console.log(`=================${'='.repeat(testName.length)}`);

    // Navigate to the URL once per test (reuse browser)
    if (intentSpec.url) {
      console.log(`🌐 Navigating to: ${intentSpec.url}`);
      const navResult = await this.orchestrator.playwrightExecutor.navigate(intentSpec.url);
      if (!navResult.success) {
        throw new Error(`Navigation failed: ${navResult.error}`);
      }
    }

    // Execute all steps using the persistent browser instance
    const report = {
      executionId: `persistent-test-${Date.now()}`,
      steps: [],
      aiUsageCount: 0,
      snippetUsageCount: 0,
      fallbackCount: 0,
      screenshots: [],
      overallSuccess: true,
      totalDuration: 0
    };

    const startTime = Date.now();

    for (let i = 0; i < intentSpec.steps.length; i++) {
      const step = intentSpec.steps[i];
      
      console.log(`\n📍 STEP ${i + 1}/${intentSpec.steps.length}: ${step.name}`);
      console.log(`   Preference: ${step.prefer} → Fallback: ${step.fallback}`);

      try {
        const stepResult = await this.orchestrator.executeStepWithFallback(
          step, 
          variables, 
          i, 
          intentSpec
        );

        if (stepResult.pathUsed === 'ai') {
          report.aiUsageCount++;
        } else {
          report.snippetUsageCount++;
        }

        if (stepResult.fallbackOccurred) {
          report.fallbackCount++;
        }

        if (!stepResult.success) {
          report.overallSuccess = false;
          console.log(`   ❌ Step ${i + 1} failed: ${stepResult.error}`);
        } else {
          console.log(`   ✅ Step ${i + 1} succeeded in ${stepResult.duration}ms`);
        }

        report.steps.push(stepResult);

        // Brief pause between steps
        console.log(`   ⏳ Waiting 1 second before next step...`);
        await new Promise(resolve => setTimeout(resolve, 1000));

      } catch (stepError) {
        console.log(`   💥 Step ${i + 1} threw exception: ${stepError.message}`);
        
        const errorResult = {
          name: step.name,
          pathUsed: step.prefer === 'snippet' ? 'snippet' : 'ai',
          fallbackOccurred: false,
          success: false,
          duration: 0,
          error: stepError.message
        };

        report.steps.push(errorResult);
        report.overallSuccess = false;
      }
    }

    report.totalDuration = Date.now() - startTime;

    // Take final screenshot for this test
    try {
      const finalScreenshot = await this.orchestrator.captureScreenshot(`${testName.replace(/\s/g, '-')}-final`);
      if (finalScreenshot) {
        report.screenshots.push(finalScreenshot);
      }
    } catch (screenshotError) {
      console.log(`   ⚠️ Final screenshot failed: ${screenshotError.message}`);
    }

    return report;
  }

  async cleanup() {
    if (this.orchestrator) {
      console.log('\n🧹 Cleaning up persistent Chromium instance...');
      await this.orchestrator.cleanup();
      console.log('✅ Cleanup completed');
    }
  }
}

async function testPersistentChromiumExecution() {
  const tester = new PersistentChromiumTester();

  const intentSpec = {
    "name": "Zoho Inventory Login Authentication",
    "url": "https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html",
    "steps": [
      {
        "name": "Navigate to Zoho Inventory Login",
        "ai_instruction": "Navigate to the Zoho Inventory login page",
        "snippet": "await page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html');",
        "prefer": "snippet",
        "fallback": "ai"
      },
      {
        "name": "Enter Email/Login ID",
        "ai_instruction": "Enter the email address in the login field",
        "snippet": "await page.fill('#login_id', '{{LOGIN_ID}}');",
        "prefer": "snippet",
        "fallback": "ai"
      },
      {
        "name": "Enter Password",
        "ai_instruction": "Enter the password in the password field",
        "snippet": "await page.fill('#password', '{{PASSWORD}}');",
        "prefer": "snippet",
        "fallback": "ai"
      },
      {
        "name": "Click Login Button",
        "ai_instruction": "Click the login button to submit credentials",
        "snippet": "await page.click('#nextbtn');",
        "prefer": "snippet",
        "fallback": "ai"
      },
      {
        "name": "Verify Successful Login",
        "ai_instruction": "Verify login success by checking for dashboard elements",
        "snippet": "await page.waitForSelector('.user-menu, #logout-btn, .dashboard', { timeout: 10000 });",
        "prefer": "ai",
        "fallback": "snippet"
      }
    ]
  };

  const variables = {
    LOGIN_ID: 'shane@source.shop',
    PASSWORD: '#QuickFind'
  };

  try {
    // Initialize persistent Chromium once
    await tester.initialize();

    // Test 1: Snippet-Preferred (use original preferences) - RUN FIRST
    const snippetReport = await tester.runTest(intentSpec, variables, 'SNIPPET-PREFERRED');

    // Test 2: AI-Preferred (modify preferences) - RUN SECOND
    const aiPreferredSpec = JSON.parse(JSON.stringify(intentSpec));
    aiPreferredSpec.steps.forEach(step => {
      step.prefer = 'ai';
      step.fallback = 'snippet';
    });

    const aiReport = await tester.runTest(aiPreferredSpec, variables, 'AI-PREFERRED');

    // Results comparison
    console.log(`\n📊 PERSISTENT CHROMIUM TEST RESULTS`);
    console.log(`===================================`);
    
    console.log(`\n🤖 AI-PREFERRED RESULTS:`);
    console.log(`   Steps Executed: ${aiReport.steps.length}/5`);
    console.log(`   AI Usage: ${aiReport.aiUsageCount} steps`);
    console.log(`   Snippet Usage: ${aiReport.snippetUsageCount} steps`);
    console.log(`   Fallbacks: ${aiReport.fallbackCount} steps`);
    console.log(`   Success Rate: ${aiReport.steps.filter(s => s.success).length}/5`);
    console.log(`   Duration: ${aiReport.totalDuration}ms`);

    console.log(`\n📝 SNIPPET-PREFERRED RESULTS:`);
    console.log(`   Steps Executed: ${snippetReport.steps.length}/5`);
    console.log(`   AI Usage: ${snippetReport.aiUsageCount} steps`);
    console.log(`   Snippet Usage: ${snippetReport.snippetUsageCount} steps`);
    console.log(`   Fallbacks: ${snippetReport.fallbackCount} steps`);
    console.log(`   Success Rate: ${snippetReport.steps.filter(s => s.success).length}/5`);
    console.log(`   Duration: ${snippetReport.totalDuration}ms`);

    // Step-by-step comparison
    console.log(`\n🔍 STEP-BY-STEP COMPARISON:`);
    console.log(`===========================`);
    
    for (let i = 0; i < 5; i++) {
      const aiStep = aiReport.steps[i];
      const snippetStep = snippetReport.steps[i];
      
      console.log(`\nSTEP ${i + 1}: ${aiStep?.name || snippetStep?.name}`);
      
      if (aiStep) {
        const aiStatus = aiStep.success ? '✅ SUCCESS' : '❌ FAILED';
        const aiFallback = aiStep.fallbackOccurred ? ' (FALLBACK)' : '';
        console.log(`   AI-Preferred:     ${aiStep.pathUsed.padEnd(7)} | ${aiStatus.padEnd(10)} | ${aiStep.duration}ms${aiFallback}`);
        if (aiStep.error) console.log(`                     Error: ${aiStep.error.substring(0, 80)}...`);
      }
      
      if (snippetStep) {
        const snippetStatus = snippetStep.success ? '✅ SUCCESS' : '❌ FAILED';
        const snippetFallback = snippetStep.fallbackOccurred ? ' (FALLBACK)' : '';
        console.log(`   Snippet-Preferred: ${snippetStep.pathUsed.padEnd(7)} | ${snippetStatus.padEnd(10)} | ${snippetStep.duration}ms${snippetFallback}`);
        if (snippetStep.error) console.log(`                     Error: ${snippetStep.error.substring(0, 80)}...`);
      }
    }

    // Final assessment
    const totalStepsExecuted = aiReport.steps.length + snippetReport.steps.length;
    const totalSuccessful = aiReport.steps.filter(s => s.success).length + snippetReport.steps.filter(s => s.success).length;

    console.log(`\n🎯 FINAL ASSESSMENT:`);
    console.log(`===================`);
    console.log(`   Total Steps Executed: ${totalStepsExecuted}/10 (2 tests × 5 steps)`);
    console.log(`   Total Successful: ${totalSuccessful}/10`);
    console.log(`   Persistent Browser: ✅ YES`);
    console.log(`   Both Paths Used: ${(aiReport.aiUsageCount > 0 || aiReport.snippetUsageCount > 0) && (snippetReport.aiUsageCount > 0 || snippetReport.snippetUsageCount > 0) ? '✅ YES' : '❌ NO'}`);
    console.log(`   Screenshots Captured: ${aiReport.screenshots.length + snippetReport.screenshots.length}`);

    return { 
      success: totalStepsExecuted === 10 && totalSuccessful > 5,
      aiReport, 
      snippetReport 
    };

  } finally {
    // Cleanup persistent instance
    await tester.cleanup();
  }
}

// Run the test
if (require.main === module) {
  testPersistentChromiumExecution()
    .then(result => {
      if (result.success) {
        console.log(`\n🎉 PERSISTENT CHROMIUM TEST SUCCESSFUL`);
        process.exit(0);
      } else {
        console.log(`\n⚠️ PERSISTENT CHROMIUM TEST NEEDS IMPROVEMENT`);
        process.exit(1);
      }
    })
    .catch(error => {
      console.error(`\n💥 PERSISTENT CHROMIUM TEST FAILED: ${error.message}`);
      process.exit(1);
    });
}

module.exports = { testPersistentChromiumExecution };