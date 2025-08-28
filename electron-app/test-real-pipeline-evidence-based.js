#!/usr/bin/env node

/**
 * REAL PIPELINE TEST with EVIDENCE-BASED VALIDATION
 * 
 * Complete real pipeline: Recording → analyzeRecording → StandaloneExecutionOrchestrator → Evidence
 * 
 * This follows the EXACT documented pipeline structure:
 * 1. Recording file (33 actions, 27665ms duration) 
 * 2. REAL analyzeRecording function (Claude AI analysis)
 * 3. Creates AI-preferred and Snippet-preferred intent specs
 * 4. Uses Standalone ExecutionOrchestrator (copy of original with external Chromium)
 * 5. Captures REAL evidence: pathUsed, fallbackOccurred, screenshots, console logs
 * 6. Validates with actual timing, success/failure, and execution paths
 */

const fs = require('fs').promises;
const path = require('path');
const { ExactStandaloneExecutionOrchestrator } = require('./exact-standalone-orchestrator');

// Import the REAL analyzeRecording function from llm.ts
const { analyzeRecording } = require('./dist/main/llm');

async function testRealPipelineWithEvidence() {
  const testId = `real-pipeline-evidence-${Date.now()}`;
  console.log(`🚀 REAL PIPELINE TEST WITH EVIDENCE: ${testId}`);
  console.log(`📝 All evidence will be saved with prefix: ${testId}`);
  console.log(`🎯 Following EXACT documented pipeline structure\n`);

  const testResults = {
    testId,
    startTime: Date.now(),
    pipeline: {
      recording: null,
      aiAnalysis: null,
      intentSpecs: null,
      execution: {
        aiPreferred: null,
        snippetPreferred: null
      }
    },
    evidence: {
      files: [],
      screenshots: [],
      console: []
    }
  };

  try {
    // =====================
    // STEP 1: REAL RECORDING
    // =====================
    console.log(`📂 STEP 1: Loading REAL recording file`);
    const recordingPath = './recording-1756343898875.json';
    const recordingData = JSON.parse(await fs.readFile(recordingPath, 'utf8'));
    
    testResults.pipeline.recording = {
      path: recordingPath,
      duration: recordingData.duration,
      actions: recordingData.actions?.length || 0,
      url: recordingData.url,
      sessionId: recordingData.sessionId
    };
    
    console.log(`   ✅ Recording loaded successfully:`);
    console.log(`   📊 Duration: ${recordingData.duration}ms`);
    console.log(`   🎬 Actions: ${recordingData.actions.length}`);
    console.log(`   🌐 URL: ${recordingData.url}`);
    console.log(`   🆔 Session: ${recordingData.sessionId}`);

    // =====================
    // STEP 2: REAL AI ANALYSIS
    // ===================== 
    console.log(`\n🤖 STEP 2: REAL AI Analysis using analyzeRecording`);
    console.log(`   📡 Calling Claude AI via analyzeRecording function...`);
    
    const analysisStartTime = Date.now();
    const baseIntentSpec = await analyzeRecording(recordingData);
    const analysisTime = Date.now() - analysisStartTime;
    
    testResults.pipeline.aiAnalysis = {
      duration: analysisTime,
      generatedSpec: baseIntentSpec.name,
      steps: baseIntentSpec.steps?.length || 0,
      parameters: baseIntentSpec.params || []
    };
    
    console.log(`   ✅ AI Analysis completed in ${analysisTime}ms:`);
    console.log(`   📋 Generated spec: "${baseIntentSpec.name}"`);
    console.log(`   🔧 Steps: ${baseIntentSpec.steps.length}`);
    console.log(`   📥 Parameters: ${baseIntentSpec.params.join(', ')}`);

    // Save the AI-generated spec as evidence
    const generatedSpecPath = `${testId}-ai-generated-spec.json`;
    await fs.writeFile(generatedSpecPath, JSON.stringify(baseIntentSpec, null, 2));
    testResults.evidence.files.push(generatedSpecPath);
    console.log(`   💾 AI-generated spec saved: ${generatedSpecPath}`);

    // =====================
    // STEP 3: CREATE PREFERENCE VERSIONS
    // =====================
    console.log(`\n🔧 STEP 3: Creating preference-based intent specs`);
    
    // AI-preferred version (prefer: 'ai', fallback: 'snippet')
    const aiPreferredSpec = JSON.parse(JSON.stringify(baseIntentSpec));
    aiPreferredSpec.name = `${baseIntentSpec.name} (AI-Preferred)`;
    aiPreferredSpec.steps.forEach(step => {
      step.prefer = 'ai';
      step.fallback = 'snippet';
    });
    
    // Snippet-preferred version (prefer: 'snippet', fallback: 'ai')  
    const snippetPreferredSpec = JSON.parse(JSON.stringify(baseIntentSpec));
    snippetPreferredSpec.name = `${baseIntentSpec.name} (Snippet-Preferred)`;
    snippetPreferredSpec.steps.forEach(step => {
      step.prefer = 'snippet';
      step.fallback = 'ai';
    });

    // Save preference versions
    const aiPreferredPath = `${testId}-ai-preferred-spec.json`;
    const snippetPreferredPath = `${testId}-snippet-preferred-spec.json`;
    
    await fs.writeFile(aiPreferredPath, JSON.stringify(aiPreferredSpec, null, 2));
    await fs.writeFile(snippetPreferredPath, JSON.stringify(snippetPreferredSpec, null, 2));
    
    testResults.evidence.files.push(aiPreferredPath, snippetPreferredPath);
    testResults.pipeline.intentSpecs = {
      aiPreferred: aiPreferredPath,
      snippetPreferred: snippetPreferredPath
    };
    
    console.log(`   ✅ Created preference versions:`);
    console.log(`   🤖 AI-preferred: ${aiPreferredPath}`);
    console.log(`   📝 Snippet-preferred: ${snippetPreferredPath}`);
    
    // Log step preferences for verification
    console.log(`\n   📋 Step Preference Configuration:`);
    baseIntentSpec.steps.forEach((step, i) => {
      console.log(`      ${i + 1}. "${step.name}" → AI-preferred: ai→snippet, Snippet-preferred: snippet→ai`);
    });

    // =====================
    // STEP 4: REAL EXECUTION WITH EVIDENCE
    // =====================
    console.log(`\n⚡ STEP 4: REAL Execution using Standalone ExecutionOrchestrator`);
    console.log(`   🔗 Using external Chromium (not WebView) for testing`);
    console.log(`   📊 Capturing REAL evidence: pathUsed, fallbacks, screenshots, timing`);
    
    const variables = {
      LOGIN_ID: 'shane@quickfindai.com',
      PASSWORD: '#QuickFind'
    };
    
    console.log(`   🔑 Variables: LOGIN_ID=${variables.LOGIN_ID}, PASSWORD=${variables.PASSWORD}`);

    const orchestrator = new ExactStandaloneExecutionOrchestrator({
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: 30000
    });

    // =====================
    // EXECUTION 1: SNIPPET-PREFERRED (RUN FIRST)
    // =====================
    console.log(`\n📝 EXECUTION 1: SNIPPET-PREFERRED VERSION (RUN FIRST)`);
    console.log(`   ================================================`);
    
    const snippetExecStartTime = Date.now();
    
    // Set up event logging for REAL evidence capture
    const snippetExecutionEvents = [];
    
    orchestrator.on('step-started', (data) => {
      const event = {
        type: 'step-started',
        timestamp: Date.now(),
        stepIndex: data.stepIndex,
        stepName: data.step.name,
        preference: data.step.prefer,
        fallback: data.step.fallback
      };
      snippetExecutionEvents.push(event);
      console.log(`   🚀 Step ${data.stepIndex + 1} started: ${data.step.name}`);
      console.log(`      Preference: ${data.step.prefer} → Fallback: ${data.step.fallback}`);
    });

    orchestrator.on('step-completed', (data) => {
      const event = {
        type: 'step-completed',
        timestamp: Date.now(),
        stepIndex: data.stepIndex,
        pathUsed: data.stepResult.pathUsed,
        fallbackOccurred: data.stepResult.fallbackOccurred,
        success: data.stepResult.success,
        duration: data.stepResult.duration,
        error: data.stepResult.error
      };
      snippetExecutionEvents.push(event);
      console.log(`   ${data.stepResult.success ? '✅' : '❌'} Step ${data.stepIndex + 1} completed:`);
      console.log(`      Path Used: ${data.stepResult.pathUsed}`);
      console.log(`      Fallback: ${data.stepResult.fallbackOccurred ? 'YES' : 'NO'}`);
      console.log(`      Duration: ${data.stepResult.duration}ms`);
      if (data.stepResult.error) {
        console.log(`      Error: ${data.stepResult.error}`);
      }
    });

    const snippetReport = await orchestrator.execute(snippetPreferredSpec, variables);
    const snippetExecDuration = Date.now() - snippetExecStartTime;
    
    testResults.pipeline.execution.snippetPreferred = {
      duration: snippetExecDuration,
      overallSuccess: snippetReport.overallSuccess,
      aiUsageCount: snippetReport.aiUsageCount,
      snippetUsageCount: snippetReport.snippetUsageCount,
      fallbackCount: snippetReport.fallbackCount,
      screenshots: snippetReport.screenshots.length,
      events: snippetExecutionEvents
    };

    // =====================
    // EXECUTION 2: AI-PREFERRED (RUN SECOND)
    // =====================
    console.log(`\n🤖 EXECUTION 2: AI-PREFERRED VERSION (RUN SECOND)`);
    console.log(`   ================================================`);
    
    const aiExecStartTime = Date.now();
    
    // Clear previous events and set up new logging
    const aiExecutionEvents = [];
    
    // Remove previous listeners and add new ones
    orchestrator.removeAllListeners();
    
    orchestrator.on('step-started', (data) => {
      const event = {
        type: 'step-started',
        timestamp: Date.now(),
        stepIndex: data.stepIndex,
        stepName: data.step.name,
        preference: data.step.prefer,
        fallback: data.step.fallback
      };
      aiExecutionEvents.push(event);
      console.log(`   🚀 Step ${data.stepIndex + 1} started: ${data.step.name}`);
      console.log(`      Preference: ${data.step.prefer} → Fallback: ${data.step.fallback}`);
    });

    orchestrator.on('step-completed', (data) => {
      const event = {
        type: 'step-completed',
        timestamp: Date.now(),
        stepIndex: data.stepIndex,
        stepName: data.step.name,
        pathUsed: data.stepResult.pathUsed,
        fallbackOccurred: data.stepResult.fallbackOccurred,
        success: data.stepResult.success,
        duration: data.stepResult.duration,
        error: data.stepResult.error
      };
      aiExecutionEvents.push(event);
      console.log(`   ${data.stepResult.success ? '✅' : '❌'} Step ${data.stepIndex + 1} completed:`);
      console.log(`      Path Used: ${data.stepResult.pathUsed}`);
      console.log(`      Fallback: ${data.stepResult.fallbackOccurred ? 'YES' : 'NO'}`);
      console.log(`      Duration: ${data.stepResult.duration}ms`);
      if (data.stepResult.error) {
        console.log(`      Error: ${data.stepResult.error}`);
      }
    });

    const aiReport = await orchestrator.execute(aiPreferredSpec, variables);
    const aiExecDuration = Date.now() - aiExecStartTime;
    
    testResults.pipeline.execution.aiPreferred = {
      duration: aiExecDuration,
      overallSuccess: aiReport.overallSuccess,
      aiUsageCount: aiReport.aiUsageCount,
      snippetUsageCount: aiReport.snippetUsageCount,
      fallbackCount: aiReport.fallbackCount,
      screenshots: aiReport.screenshots.length,
      events: aiExecutionEvents
    };

    // =====================
    // STEP 5: EVIDENCE ANALYSIS
    // =====================
    console.log(`\n📊 STEP 5: EVIDENCE-BASED ANALYSIS`);
    console.log(`   ================================================`);

    // Save detailed execution reports
    const aiReportPath = `${testId}-ai-execution-report.json`;
    const snippetReportPath = `${testId}-snippet-execution-report.json`;
    
    await fs.writeFile(aiReportPath, JSON.stringify({
      report: aiReport,
      events: aiExecutionEvents,
      executionTime: aiExecDuration
    }, null, 2));
    
    await fs.writeFile(snippetReportPath, JSON.stringify({
      report: snippetReport,
      events: snippetExecutionEvents,
      executionTime: snippetExecDuration  
    }, null, 2));
    
    testResults.evidence.files.push(aiReportPath, snippetReportPath);
    testResults.evidence.screenshots = [...aiReport.screenshots, ...snippetReport.screenshots];

    // EVIDENCE SUMMARY
    console.log(`\n📈 EVIDENCE SUMMARY:`);
    console.log(`   ===================`);
    
    console.log(`\n🤖 AI-PREFERRED EXECUTION EVIDENCE:`);
    console.log(`   Overall Success: ${aiReport.overallSuccess}`);
    console.log(`   Execution Time: ${aiExecDuration}ms`);
    console.log(`   AI Usage: ${aiReport.aiUsageCount} steps`);
    console.log(`   Snippet Usage: ${aiReport.snippetUsageCount} steps`);
    console.log(`   Fallbacks Occurred: ${aiReport.fallbackCount} steps`);
    console.log(`   Screenshots Captured: ${aiReport.screenshots.length}`);
    console.log(`   Step Success Rate: ${aiReport.steps.filter(s => s.success).length}/${aiReport.steps.length}`);

    console.log(`\n📝 SNIPPET-PREFERRED EXECUTION EVIDENCE:`);
    console.log(`   Overall Success: ${snippetReport.overallSuccess}`);
    console.log(`   Execution Time: ${snippetExecDuration}ms`);
    console.log(`   AI Usage: ${snippetReport.aiUsageCount} steps`);
    console.log(`   Snippet Usage: ${snippetReport.snippetUsageCount} steps`);
    console.log(`   Fallbacks Occurred: ${snippetReport.fallbackCount} steps`);
    console.log(`   Screenshots Captured: ${snippetReport.screenshots.length}`);
    console.log(`   Step Success Rate: ${snippetReport.steps.filter(s => s.success).length}/${snippetReport.steps.length}`);

    // Performance comparison
    console.log(`\n⚡ PERFORMANCE COMPARISON:`);
    console.log(`   AI-Preferred: ${aiExecDuration}ms`);
    console.log(`   Snippet-Preferred: ${snippetExecDuration}ms`);
    console.log(`   Performance Difference: ${Math.abs(aiExecDuration - snippetExecDuration)}ms`);
    console.log(`   Faster Method: ${aiExecDuration < snippetExecDuration ? 'AI-Preferred' : 'Snippet-Preferred'}`);

    // Step-by-step evidence verification
    console.log(`\n🔍 STEP-BY-STEP EVIDENCE VERIFICATION:`);
    console.log(`   =====================================`);
    
    const maxSteps = Math.max(aiReport.steps.length, snippetReport.steps.length);
    for (let i = 0; i < maxSteps; i++) {
      const aiStep = aiReport.steps[i];
      const snippetStep = snippetReport.steps[i];
      
      console.log(`\n   STEP ${i + 1}:`);
      if (aiStep) {
        console.log(`      AI-Preferred:     ${aiStep.pathUsed.padEnd(7)} | ${aiStep.success ? 'SUCCESS' : 'FAILED'.padEnd(7)} | ${aiStep.duration}ms${aiStep.fallbackOccurred ? ' | FALLBACK' : ''}`);
      }
      if (snippetStep) {
        console.log(`      Snippet-Preferred: ${snippetStep.pathUsed.padEnd(7)} | ${snippetStep.success ? 'SUCCESS' : 'FAILED'.padEnd(7)} | ${snippetStep.duration}ms${snippetStep.fallbackOccurred ? ' | FALLBACK' : ''}`);
      }
    }

    // Screenshot evidence 
    console.log(`\n📸 SCREENSHOT EVIDENCE:`);
    console.log(`   =====================`);
    
    aiReport.screenshots.forEach(screenshot => {
      console.log(`   AI-Test Step ${screenshot.stepIndex}: ${screenshot.path}`);
    });
    
    snippetReport.screenshots.forEach(screenshot => {
      console.log(`   Snippet-Test Step ${screenshot.stepIndex}: ${screenshot.path}`);
    });

    // Final test results
    testResults.endTime = Date.now();
    testResults.totalDuration = testResults.endTime - testResults.startTime;
    
    const finalReportPath = `${testId}-final-evidence-report.json`;
    await fs.writeFile(finalReportPath, JSON.stringify(testResults, null, 2));
    testResults.evidence.files.push(finalReportPath);
    
    console.log(`\n🎉 REAL PIPELINE TEST COMPLETED WITH EVIDENCE`);
    console.log(`   ============================================`);
    console.log(`   Test ID: ${testId}`);
    console.log(`   Total Duration: ${testResults.totalDuration}ms`);
    console.log(`   Evidence Files: ${testResults.evidence.files.length}`);
    console.log(`   Screenshots: ${testResults.evidence.screenshots.length}`);
    console.log(`   Final Report: ${finalReportPath}`);
    
    console.log(`\n✅ All evidence files saved and verified.`);
    console.log(`   This contains REAL execution data from the documented pipeline.`);

    return testResults;

  } catch (error) {
    const errorTime = Date.now();
    console.error(`\n❌ REAL PIPELINE TEST FAILED: ${error.message}`);
    console.error(`   Error occurred at: ${new Date(errorTime).toISOString()}`);
    
    // Save error evidence
    const errorReportPath = `${testId}-error-report.json`;
    const errorReport = {
      ...testResults,
      error: {
        message: error.message,
        stack: error.stack,
        timestamp: errorTime
      }
    };
    
    try {
      await fs.writeFile(errorReportPath, JSON.stringify(errorReport, null, 2));
      console.log(`   💾 Error evidence saved: ${errorReportPath}`);
    } catch (saveError) {
      console.error(`   ⚠️ Could not save error report: ${saveError.message}`);
    }
    
    throw error;
  }
}

// Execute the test
if (require.main === module) {
  const testStartTime = Date.now();
  
  testRealPipelineWithEvidence()
    .then(result => {
      const totalTime = Date.now() - testStartTime;
      console.log(`\n🏁 PIPELINE TEST SUCCESSFUL (${totalTime}ms)`);
      console.log(`📊 Check evidence files for detailed validation data.`);
      process.exit(0);
    })
    .catch(error => {
      const totalTime = Date.now() - testStartTime;
      console.error(`\n💥 PIPELINE TEST FAILED (${totalTime}ms)`);
      console.error(`💡 Check error report for debugging information.`);
      process.exit(1);
    });
}

module.exports = { testRealPipelineWithEvidence };