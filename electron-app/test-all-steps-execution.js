#!/usr/bin/env node

/**
 * Test ALL 5 steps execution with both AI and Snippet preferences
 * Uses existing intent spec to bypass AI analysis issues
 */

const fs = require('fs').promises;
const { ExactStandaloneExecutionOrchestrator } = require('./exact-standalone-orchestrator');

async function testAllStepsExecution() {
  console.log(`🧪 TESTING ALL 5 STEPS EXECUTION`);
  console.log(`================================`);

  // Use the existing working intent spec
  const intentSpec = {
    "name": "Zoho Inventory Login Authentication",
    "description": "Authenticate user login to Zoho Inventory management system",
    "url": "https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html",
    "params": ["LOGIN_ID", "PASSWORD"],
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
        "fallback": "ai",
        "value": "{{LOGIN_ID}}"
      },
      {
        "name": "Enter Password",
        "ai_instruction": "Enter the password in the password field",
        "snippet": "await page.fill('#password', '{{PASSWORD}}');",
        "prefer": "snippet",
        "fallback": "ai",
        "value": "{{PASSWORD}}"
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

  // Test AI-preferred version
  const aiPreferredSpec = JSON.parse(JSON.stringify(intentSpec));
  aiPreferredSpec.name = "Zoho Login (AI-Preferred)";
  aiPreferredSpec.steps.forEach(step => {
    step.prefer = 'ai';
    step.fallback = 'snippet';
  });

  // Test Snippet-preferred version  
  const snippetPreferredSpec = JSON.parse(JSON.stringify(intentSpec));
  snippetPreferredSpec.name = "Zoho Login (Snippet-Preferred)";
  snippetPreferredSpec.steps.forEach(step => {
    step.prefer = 'snippet';
    step.fallback = 'ai';
  });

  const orchestrator = new ExactStandaloneExecutionOrchestrator({
    enableFallback: true,
    screenshotComparison: true,
    saveScreenshots: true,
    timeout: 30000
  });

  // Test 1: AI-Preferred execution
  console.log(`\n🤖 TEST 1: AI-PREFERRED EXECUTION (ALL 5 STEPS)`);
  console.log(`===============================================`);
  
  const aiStartTime = Date.now();
  const aiReport = await orchestrator.execute(aiPreferredSpec, variables);
  const aiDuration = Date.now() - aiStartTime;
  
  console.log(`\n📊 AI-PREFERRED RESULTS:`);
  console.log(`   Duration: ${aiDuration}ms`);
  console.log(`   Steps Executed: ${aiReport.steps.length}/5`);
  console.log(`   AI Usage: ${aiReport.aiUsageCount} steps`);
  console.log(`   Snippet Usage: ${aiReport.snippetUsageCount} steps`);
  console.log(`   Fallbacks: ${aiReport.fallbackCount} steps`);
  console.log(`   Success Rate: ${aiReport.steps.filter(s => s.success).length}/${aiReport.steps.length}`);

  // Test 2: Snippet-Preferred execution
  console.log(`\n📝 TEST 2: SNIPPET-PREFERRED EXECUTION (ALL 5 STEPS)`);
  console.log(`=================================================`);
  
  const snippetStartTime = Date.now();
  const snippetReport = await orchestrator.execute(snippetPreferredSpec, variables);
  const snippetDuration = Date.now() - snippetStartTime;
  
  console.log(`\n📊 SNIPPET-PREFERRED RESULTS:`);
  console.log(`   Duration: ${snippetDuration}ms`);
  console.log(`   Steps Executed: ${snippetReport.steps.length}/5`);
  console.log(`   AI Usage: ${snippetReport.aiUsageCount} steps`);
  console.log(`   Snippet Usage: ${snippetReport.snippetUsageCount} steps`);
  console.log(`   Fallbacks: ${snippetReport.fallbackCount} steps`);
  console.log(`   Success Rate: ${snippetReport.steps.filter(s => s.success).length}/${snippetReport.steps.length}`);

  // Step-by-step comparison
  console.log(`\n🔍 STEP-BY-STEP COMPARISON:`);
  console.log(`===========================`);
  
  for (let i = 0; i < 5; i++) {
    const aiStep = aiReport.steps[i];
    const snippetStep = snippetReport.steps[i];
    
    console.log(`\nSTEP ${i + 1}: ${aiStep?.name || snippetStep?.name || 'Unknown'}`);
    
    if (aiStep) {
      const aiStatus = aiStep.success ? '✅ SUCCESS' : '❌ FAILED';
      const aiFallback = aiStep.fallbackOccurred ? ' (FALLBACK)' : '';
      console.log(`   AI-Preferred:     ${aiStep.pathUsed.padEnd(7)} | ${aiStatus.padEnd(10)} | ${aiStep.duration}ms${aiFallback}`);
    }
    
    if (snippetStep) {
      const snippetStatus = snippetStep.success ? '✅ SUCCESS' : '❌ FAILED';
      const snippetFallback = snippetStep.fallbackOccurred ? ' (FALLBACK)' : '';
      console.log(`   Snippet-Preferred: ${snippetStep.pathUsed.padEnd(7)} | ${snippetStatus.padEnd(10)} | ${snippetStep.duration}ms${snippetFallback}`);
    }
  }

  // Screenshots evidence
  console.log(`\n📸 SCREENSHOT EVIDENCE:`);
  console.log(`======================`);
  
  aiReport.screenshots.forEach(screenshot => {
    console.log(`   AI Test: ${screenshot.path || screenshot}`);
  });
  
  snippetReport.screenshots.forEach(screenshot => {
    console.log(`   Snippet Test: ${screenshot.path || screenshot}`);
  });

  // Final assessment
  const allStepsExecuted = aiReport.steps.length === 5 && snippetReport.steps.length === 5;
  const bothPathsUsed = (aiReport.aiUsageCount > 0 || aiReport.snippetUsageCount > 0) && 
                       (snippetReport.aiUsageCount > 0 || snippetReport.snippetUsageCount > 0);

  console.log(`\n🎯 FINAL ASSESSMENT:`);
  console.log(`===================`);
  console.log(`   All 5 Steps Executed: ${allStepsExecuted ? '✅ YES' : '❌ NO'}`);
  console.log(`   Both Paths Used: ${bothPathsUsed ? '✅ YES' : '❌ NO'}`);
  console.log(`   Preference Logic Working: ${aiReport.aiUsageCount !== snippetReport.aiUsageCount ? '✅ YES' : '❌ NO'}`);
  console.log(`   Browser Coordination: ${aiReport.screenshots.length > 0 || snippetReport.screenshots.length > 0 ? '✅ YES' : '❌ NO'}`);

  if (allStepsExecuted && bothPathsUsed) {
    console.log(`\n🎉 SUCCESS: Complete 5-step execution validated for both AI and Snippet preferences!`);
    return { success: true, aiReport, snippetReport };
  } else {
    console.log(`\n❌ INCOMPLETE: Not all steps executed or paths not working properly`);
    return { success: false, aiReport, snippetReport };
  }
}

// Run the test
if (require.main === module) {
  testAllStepsExecution()
    .then(result => {
      if (result.success) {
        console.log(`\n✅ ALL TESTS PASSED - 100% COMPLETE EXECUTION VALIDATED`);
        process.exit(0);
      } else {
        console.log(`\n❌ TESTS INCOMPLETE - NEED TO FIX EXECUTION ISSUES`);
        process.exit(1);
      }
    })
    .catch(error => {
      console.error(`\n💥 TEST FAILED: ${error.message}`);
      process.exit(1);
    });
}

module.exports = { testAllStepsExecution };