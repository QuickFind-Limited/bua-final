#!/usr/bin/env node

/**
 * Test using STANDALONE ExecutionOrchestrator copy
 * Tests REAL AI vs snippet preferences with external Chromium
 * Documents ACTUAL execution evidence from console/logs/screenshots
 */

const fs = require('fs').promises;

async function testStandaloneExecution() {
  console.log('🚀 Testing STANDALONE ExecutionOrchestrator');
  console.log('===========================================');
  console.log('Using standalone copy with external Chromium\n');

  try {
    // Import the compiled standalone orchestrator
    const { StandaloneExecutionOrchestrator } = require('./dist/test/test-standalone-orchestrator');
    
    console.log('📁 Loading REAL intent spec generated from recording...');
    const intentSpec = JSON.parse(await fs.readFile('real-pipeline-intent-spec-1756349952943.json', 'utf8'));
    
    console.log(`   ✅ Loaded: "${intentSpec.name}"`);
    console.log(`   📋 Steps: ${intentSpec.steps.length}`);
    
    // Show the ACTUAL preferences from the real intent spec
    console.log('\n📋 ACTUAL Step Preferences from Real Intent Spec:');
    intentSpec.steps.forEach((step, i) => {
      console.log(`   ${i + 1}. ${step.name} → prefer: "${step.prefer}", fallback: "${step.fallback}"`);
    });

    // Create test variables
    const testVariables = {
      LOGIN_ID: 'shane@source.shop',
      PASSWORD: '#QuickFind'
    };

    console.log('\n⚡ Initializing Standalone ExecutionOrchestrator...');
    const executor = new StandaloneExecutionOrchestrator({
      enableFallback: true,
      saveScreenshots: true,
      timeout: 30000
    });

    // Set up REAL event logging 
    const executionEvents = [];
    
    executor.on('execution-started', (data) => {
      const event = { 
        type: 'execution-started', 
        timestamp: new Date().toISOString(),
        intentSpec: data.intentSpec.name
      };
      executionEvents.push(event);
      console.log(`🚀 Execution started: ${data.intentSpec.name}`);
    });

    executor.on('step-started', (data) => {
      const event = { 
        type: 'step-started', 
        timestamp: new Date().toISOString(),
        stepIndex: data.stepIndex,
        stepName: data.step.name,
        preference: data.step.prefer,
        fallback: data.step.fallback
      };
      executionEvents.push(event);
      console.log(`\n📍 Step ${data.stepIndex + 1} started: ${data.step.name}`);
      console.log(`   Preference: ${data.step.prefer}`);
      console.log(`   Fallback: ${data.step.fallback}`);
    });

    executor.on('snippet-execution-started', (data) => {
      const event = { 
        type: 'snippet-execution-started', 
        timestamp: new Date().toISOString(),
        stepIndex: data.stepIndex,
        stepName: data.step.name
      };
      executionEvents.push(event);
      console.log(`   📝 SNIPPET execution started`);
    });

    executor.on('fallback-started', (data) => {
      const event = { 
        type: 'fallback-started', 
        timestamp: new Date().toISOString(),
        stepIndex: data.stepIndex,
        stepName: data.step.name,
        fallbackTo: data.fallbackTo
      };
      executionEvents.push(event);
      console.log(`   🔄 FALLBACK triggered: ${data.step.name} → ${data.fallbackTo}`);
    });

    // Execute with timing
    console.log('\n⏳ Starting execution with REAL preferences...');
    const executionStartTime = Date.now();

    const result = await executor.execute(intentSpec, testVariables);
    
    const executionDuration = Date.now() - executionStartTime;

    // Display REAL results
    console.log('\n🏁 STANDALONE EXECUTION COMPLETED');
    console.log('==================================');
    console.log(`✅ Overall Success: ${result.overallSuccess}`);
    console.log(`⏱️ Total Duration: ${executionDuration}ms`);
    console.log(`📊 Total Steps: ${result.steps?.length || 0}`);
    console.log(`🤖 AI Usage Count: ${result.aiUsageCount || 0}`);
    console.log(`📝 Snippet Usage Count: ${result.snippetUsageCount || 0}`);
    console.log(`🔄 Fallback Count: ${result.fallbackCount || 0}`);

    // Show ACTUAL execution paths used (KEY EVIDENCE)
    if (result.steps && result.steps.length > 0) {
      console.log('\n📋 ACTUAL EXECUTION PATHS USED (REAL EVIDENCE):');
      result.steps.forEach((step, i) => {
        console.log(`\n   ${i + 1}. ${step.name}`);
        console.log(`      🎯 Path Actually Used: ${step.pathUsed}`);
        console.log(`      🔄 Fallback Occurred: ${step.fallbackOccurred ? 'YES' : 'NO'}`);
        console.log(`      ✅ Success: ${step.success ? 'YES' : 'NO'}`);
        console.log(`      ⏱️ Duration: ${step.duration}ms`);
        if (step.error) {
          console.log(`      ❌ Error: ${step.error}`);
        }
      });
    }

    // Save complete evidence
    const evidenceFile = `standalone-execution-evidence-${Date.now()}.json`;
    const evidence = {
      timestamp: new Date().toISOString(),
      testType: 'Standalone ExecutionOrchestrator',
      intentSpec: {
        name: intentSpec.name,
        url: intentSpec.url,
        steps: intentSpec.steps.map(s => ({
          name: s.name,
          prefer: s.prefer,
          fallback: s.fallback,
          snippet: s.snippet ? 'present' : 'none',
          ai_instruction: s.ai_instruction ? 'present' : 'none'
        }))
      },
      testVariables: Object.keys(testVariables),
      executionResult: {
        overallSuccess: result.overallSuccess,
        duration: executionDuration,
        aiUsageCount: result.aiUsageCount,
        snippetUsageCount: result.snippetUsageCount,
        fallbackCount: result.fallbackCount
      },
      stepResults: result.steps,
      executionEvents: executionEvents
    };

    await fs.writeFile(evidenceFile, JSON.stringify(evidence, null, 2));

    console.log(`\n💾 COMPLETE EXECUTION EVIDENCE SAVED: ${evidenceFile}`);
    console.log('   Contains ACTUAL pathUsed, fallbackOccurred, and event logs');

    // Analysis summary
    const snippetUsed = result.steps?.filter(s => s.pathUsed === 'snippet').length || 0;
    const aiUsed = result.steps?.filter(s => s.pathUsed === 'ai').length || 0;
    const fallbacksUsed = result.steps?.filter(s => s.fallbackOccurred).length || 0;

    console.log('\n📊 EXECUTION ANALYSIS:');
    console.log(`   Steps using SNIPPET: ${snippetUsed}`);
    console.log(`   Steps using AI: ${aiUsed}`);
    console.log(`   Fallbacks triggered: ${fallbacksUsed}`);

    return evidence;

  } catch (error) {
    console.error(`\n❌ Standalone execution failed: ${error.message}`);
    if (error.stack) {
      console.error('Stack trace:', error.stack);
    }
    throw error;
  }
}

if (require.main === module) {
  testStandaloneExecution().then(evidence => {
    console.log('\n🎉 STANDALONE EXECUTION TEST COMPLETED!');
    console.log('Check JSON file for complete ACTUAL execution evidence.');
    process.exit(0);
  }).catch(error => {
    console.error('\n💥 Test failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testStandaloneExecution };