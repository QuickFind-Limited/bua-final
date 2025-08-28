#!/usr/bin/env node

/**
 * Test using the REAL app pipeline exactly as documented
 * 1. Recording → analyzeRecording → Intent Spec  
 * 2. Intent Spec → execute-flow-with-validation → ExecutionOrchestrator
 * 3. Monitor step-progress events showing actual pathUsed: 'ai'|'snippet'
 */

const { app, ipcMain } = require('electron');
const fs = require('fs').promises;
const path = require('path');

// We need to simulate the IPC call to the running app
// Since we can't directly invoke IPC from outside, we'll create a test that mimics the real flow

async function testRealAppPipeline() {
  console.log('🚀 Testing REAL App Pipeline');
  console.log('============================');
  console.log('Following exact documentation path from recording → execution\n');

  try {
    // Step 1: Load the actual recording
    console.log('📁 Step 1: Loading actual recording...');
    const recordingPath = 'recording-1756343898875.json';
    const recordingData = JSON.parse(await fs.readFile(recordingPath, 'utf8'));
    
    console.log(`   ✅ Loaded recording: ${recordingData.actions?.length || 0} actions`);
    console.log(`   📊 Duration: ${recordingData.duration}ms`);
    console.log(`   🌐 URL: ${recordingData.url}`);

    // Step 2: Generate Intent Spec using REAL analyzeRecording
    console.log('\n🤖 Step 2: Generating Intent Spec using REAL analyzeRecording...');
    
    // Import the ACTUAL llm.ts analyzeRecording function
    const { analyzeRecording } = require('./dist/main/llm');
    
    console.log('   📝 Calling analyzeRecording from llm.ts...');
    const intentSpec = await analyzeRecording(recordingData);
    
    console.log(`   ✅ Intent Spec generated: "${intentSpec.name}"`);
    console.log(`   📋 Steps: ${intentSpec.steps?.length || 0}`);
    console.log(`   🔧 Parameters: ${intentSpec.params?.length || 0}`);
    
    if (intentSpec.steps && intentSpec.steps.length > 0) {
      console.log('\n   📋 Step Preferences:');
      intentSpec.steps.forEach((step, i) => {
        console.log(`      ${i + 1}. ${step.name || 'Unnamed'} → prefer: "${step.prefer || 'not set'}"`);
      });
    }

    // Save the generated intent spec for inspection
    const intentSpecFile = `real-pipeline-intent-spec-${Date.now()}.json`;
    await fs.writeFile(intentSpecFile, JSON.stringify(intentSpec, null, 2));
    console.log(`   💾 Saved intent spec to: ${intentSpecFile}`);

    // Step 3: Execute using the REAL ExecutionOrchestrator
    console.log('\n⚡ Step 3: Executing via REAL ExecutionOrchestrator...');
    console.log('   (This requires the Electron app to be running)');
    
    // Create test variables
    const testVariables = {
      LOGIN_ID: 'shane@source.shop',
      PASSWORD: '#QuickFind'
    };
    
    // Import the ExecutionOrchestrator directly (same as IPC handler does)
    const { ExecutionOrchestrator } = require('./dist/main/execution-orchestrator');
    
    console.log('   🔧 Initializing ExecutionOrchestrator...');
    const executor = new ExecutionOrchestrator({
      enableFallback: true,
      saveScreenshots: true,
      timeout: 30000
    });

    // Set up event logging to capture REAL step-progress events
    const executionLog = [];
    executor.on('step-progress', (progress) => {
      const logEntry = {
        timestamp: new Date().toISOString(),
        stepIndex: progress.stepIndex,
        stepName: progress.stepName,
        status: progress.status,
        pathUsed: progress.pathUsed,  // This is the KEY field showing ai|snippet
        duration: progress.duration
      };
      executionLog.push(logEntry);
      
      console.log(`   📊 Step ${progress.stepIndex + 1}: ${progress.stepName}`);
      console.log(`      Status: ${progress.status}`);
      console.log(`      Path Used: ${progress.pathUsed}`);  // REAL evidence
      if (progress.duration) {
        console.log(`      Duration: ${progress.duration}ms`);
      }
    });

    executor.on('step-started', (data) => {
      console.log(`   🚀 Starting: ${data.step.name || 'Unnamed Step'}`);
      console.log(`      Preference: ${data.step.prefer || 'not set'}`);
    });

    executor.on('fallback-started', (data) => {
      console.log(`   🔄 Fallback triggered: ${data.step.name} → ${data.fallbackTo}`);
    });

    executor.on('snippet-execution-started', (data) => {
      console.log(`   📝 SNIPPET execution started: ${data.step.name}`);
    });

    // Execute the flow
    console.log('   ⏳ Starting execution...');
    const executionStartTime = Date.now();
    
    try {
      const result = await executor.execute(intentSpec, testVariables);
      const executionDuration = Date.now() - executionStartTime;
      
      console.log('\n🏁 EXECUTION COMPLETED');
      console.log('======================');
      console.log(`   ✅ Overall Success: ${result.overallSuccess}`);
      console.log(`   ⏱️ Total Duration: ${executionDuration}ms`);
      console.log(`   📊 Steps Completed: ${result.steps?.filter(s => s.success).length || 0}/${result.steps?.length || 0}`);
      console.log(`   🤖 AI Usage Count: ${result.aiUsageCount || 0}`);
      console.log(`   📝 Snippet Usage Count: ${result.snippetUsageCount || 0}`);
      console.log(`   🔄 Fallback Count: ${result.fallbackCount || 0}`);

      // Show REAL execution paths used
      if (result.steps && result.steps.length > 0) {
        console.log('\n📋 ACTUAL EXECUTION PATHS USED:');
        result.steps.forEach((step, i) => {
          console.log(`   ${i + 1}. ${step.name}`);
          console.log(`      Path Used: ${step.pathUsed || 'unknown'}`);
          console.log(`      Fallback Occurred: ${step.fallbackOccurred ? 'YES' : 'NO'}`);
          console.log(`      Success: ${step.success ? 'YES' : 'NO'}`);
          if (step.error) {
            console.log(`      Error: ${step.error}`);
          }
        });
      }

      // Save detailed execution log
      const executionLogFile = `real-pipeline-execution-log-${Date.now()}.json`;
      const fullLog = {
        timestamp: new Date().toISOString(),
        recordingFile: recordingPath,
        intentSpec: {
          name: intentSpec.name,
          steps: intentSpec.steps?.map(s => ({ name: s.name, prefer: s.prefer }))
        },
        executionResult: {
          overallSuccess: result.overallSuccess,
          aiUsageCount: result.aiUsageCount,
          snippetUsageCount: result.snippetUsageCount,
          fallbackCount: result.fallbackCount,
          duration: executionDuration
        },
        stepResults: result.steps,
        progressEvents: executionLog
      };

      await fs.writeFile(executionLogFile, JSON.stringify(fullLog, null, 2));
      
      console.log(`\n💾 REAL EXECUTION LOG SAVED: ${executionLogFile}`);
      console.log('   This contains ACTUAL pathUsed evidence from ExecutionOrchestrator');

      return fullLog;

    } catch (executionError) {
      console.log(`\n❌ Execution failed: ${executionError.message}`);
      
      // Save execution log even on failure
      const errorLogFile = `real-pipeline-error-log-${Date.now()}.json`;
      await fs.writeFile(errorLogFile, JSON.stringify({
        error: executionError.message,
        progressEvents: executionLog,
        timestamp: new Date().toISOString()
      }, null, 2));
      
      console.log(`   💾 Error log saved: ${errorLogFile}`);
      
      throw executionError;
    }

  } catch (error) {
    console.error(`\n💥 Pipeline test failed: ${error.message}`);
    if (error.stack) {
      console.error('Stack trace:', error.stack);
    }
    throw error;
  }
}

if (require.main === module) {
  testRealAppPipeline().then(result => {
    console.log('\n🎉 REAL App Pipeline Test Completed Successfully!');
    console.log('Check the generated JSON files for ACTUAL execution evidence.');
    process.exit(0);
  }).catch(error => {
    console.error('\n💥 Pipeline test failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testRealAppPipeline };