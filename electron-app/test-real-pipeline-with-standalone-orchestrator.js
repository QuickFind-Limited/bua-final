#!/usr/bin/env node

/**
 * REAL PIPELINE TEST with STANDALONE ORCHESTRATOR
 * 
 * Full pipeline: Recording → analyzeRecording (AI) → StandaloneExecutionOrchestrator → Evidence
 * 
 * This test:
 * 1. Loads the REAL recording file
 * 2. Uses the REAL analyzeRecording function (Claude AI)
 * 3. Creates TWO versions: AI-preferred and Snippet-preferred
 * 4. Tests BOTH with Standalone ExecutionOrchestrator
 * 5. Provides EVIDENCE-BASED validation with screenshots and console logs
 */

const fs = require('fs').promises;
const path = require('path');
const { StandaloneExecutionOrchestrator } = require('./standalone-orchestrator');

// Import the REAL analyzeRecording function
const { analyzeRecording } = require('./dist/main/llm');

async function runRealPipelineTest() {
  const testId = `real-pipeline-${Date.now()}`;
  console.log(`🚀 STARTING REAL PIPELINE TEST: ${testId}`);
  console.log(`📝 Evidence will be saved with prefix: ${testId}`);

  try {
    // STEP 1: Load the REAL recording file
    console.log(`\n📂 STEP 1: Loading REAL recording file...`);
    const recordingPath = './recording-1756343898875.json';
    const recordingData = JSON.parse(await fs.readFile(recordingPath, 'utf8'));
    
    console.log(`✅ Recording loaded:`);
    console.log(`   Duration: ${recordingData.duration}ms`);
    console.log(`   Actions: ${recordingData.actions.length}`);
    console.log(`   URL: ${recordingData.url}`);

    // STEP 2: Use REAL analyzeRecording function to generate Intent Spec
    console.log(`\n🤖 STEP 2: Running REAL analyzeRecording (AI analysis)...`);
    console.log(`   This will call Claude AI to analyze the recording data`);
    
    const startAnalysis = Date.now();
    const baseIntentSpec = await analyzeRecording(recordingData);
    const analysisTime = Date.now() - startAnalysis;
    
    console.log(`✅ AI Analysis completed in ${analysisTime}ms:`);
    console.log(`   Generated spec: ${baseIntentSpec.name}`);
    console.log(`   Steps: ${baseIntentSpec.steps.length}`);
    console.log(`   Parameters: ${baseIntentSpec.params.join(', ')}`);

    // Save the generated intent spec as evidence
    const generatedSpecPath = `${testId}-generated-intent-spec.json`;
    await fs.writeFile(generatedSpecPath, JSON.stringify(baseIntentSpec, null, 2));
    console.log(`📄 Generated Intent Spec saved: ${generatedSpecPath}`);

    // STEP 3: Create TWO versions - AI-preferred and Snippet-preferred
    console.log(`\n🔧 STEP 3: Creating AI-preferred and Snippet-preferred versions...`);
    
    // AI-preferred version
    const aiPreferredSpec = JSON.parse(JSON.stringify(baseIntentSpec));
    aiPreferredSpec.name = `${baseIntentSpec.name} (AI Preferred)`;
    aiPreferredSpec.steps.forEach(step => {
      step.prefer = 'ai';
      step.fallback = 'snippet';
    });
    
    // Snippet-preferred version  
    const snippetPreferredSpec = JSON.parse(JSON.stringify(baseIntentSpec));
    snippetPreferredSpec.name = `${baseIntentSpec.name} (Snippet Preferred)`;
    snippetPreferredSpec.steps.forEach(step => {
      step.prefer = 'snippet';
      step.fallback = 'ai';
    });

    // Save both versions
    await fs.writeFile(`${testId}-ai-preferred.json`, JSON.stringify(aiPreferredSpec, null, 2));
    await fs.writeFile(`${testId}-snippet-preferred.json`, JSON.stringify(snippetPreferredSpec, null, 2));
    
    console.log(`✅ Created preference versions:`);
    console.log(`   AI-preferred: ${testId}-ai-preferred.json`);
    console.log(`   Snippet-preferred: ${testId}-snippet-preferred.json`);

    // STEP 4: Test both versions with Standalone ExecutionOrchestrator
    const variables = {
      LOGIN_ID: 'shane@source.shop',
      PASSWORD: '#QuickFind'
    };

    console.log(`\n🧪 STEP 4: Testing with Standalone ExecutionOrchestrator`);
    console.log(`   Variables: LOGIN_ID=${variables.LOGIN_ID}, PASSWORD=${variables.PASSWORD}`);

    const orchestrator = new StandaloneExecutionOrchestrator({
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: 30000
    });

    // Test AI-preferred version
    console.log(`\n🤖 TESTING AI-PREFERRED VERSION:`);
    console.log(`=====================================================`);
    
    const aiStartTime = Date.now();
    const aiReport = await orchestrator.execute(aiPreferredSpec, variables);
    const aiTotalTime = Date.now() - aiStartTime;

    // Test Snippet-preferred version
    console.log(`\n📝 TESTING SNIPPET-PREFERRED VERSION:`);
    console.log(`=====================================================`);
    
    const snippetStartTime = Date.now();
    const snippetReport = await orchestrator.execute(snippetPreferredSpec, variables);
    const snippetTotalTime = Date.now() - snippetStartTime;

    // STEP 5: EVIDENCE-BASED ANALYSIS
    console.log(`\n📊 STEP 5: EVIDENCE-BASED ANALYSIS`);
    console.log(`================================================`);

    // Save detailed reports
    const aiReportPath = `${testId}-ai-report.json`;
    const snippetReportPath = `${testId}-snippet-report.json`;
    
    await fs.writeFile(aiReportPath, JSON.stringify(aiReport, null, 2));
    await fs.writeFile(snippetReportPath, JSON.stringify(snippetReport, null, 2));
    
    console.log(`📄 Reports saved:`);
    console.log(`   AI Report: ${aiReportPath}`);
    console.log(`   Snippet Report: ${snippetReportPath}`);

    // Evidence Summary
    console.log(`\n📈 EVIDENCE SUMMARY:`);
    console.log(`===================`);
    
    console.log(`\n🤖 AI-PREFERRED RESULTS:`);
    console.log(`   Overall Success: ${aiReport.overallSuccess}`);
    console.log(`   Total Duration: ${aiTotalTime}ms`);
    console.log(`   AI Usage Count: ${aiReport.aiUsageCount}`);
    console.log(`   Snippet Usage Count: ${aiReport.snippetUsageCount}`);
    console.log(`   Fallback Count: ${aiReport.fallbackCount}`);
    console.log(`   Screenshots: ${aiReport.screenshots.length}`);
    console.log(`   Steps Completed: ${aiReport.steps.filter(s => s.success).length}/${aiReport.steps.length}`);

    console.log(`\n📝 SNIPPET-PREFERRED RESULTS:`);
    console.log(`   Overall Success: ${snippetReport.overallSuccess}`);
    console.log(`   Total Duration: ${snippetTotalTime}ms`);
    console.log(`   AI Usage Count: ${snippetReport.aiUsageCount}`);
    console.log(`   Snippet Usage Count: ${snippetReport.snippetUsageCount}`);
    console.log(`   Fallback Count: ${snippetReport.fallbackCount}`);
    console.log(`   Screenshots: ${snippetReport.screenshots.length}`);
    console.log(`   Steps Completed: ${snippetReport.steps.filter(s => s.success).length}/${snippetReport.steps.length}`);

    // Performance comparison
    console.log(`\n⚡ PERFORMANCE COMPARISON:`);
    console.log(`   AI-Preferred Speed: ${aiTotalTime}ms`);
    console.log(`   Snippet-Preferred Speed: ${snippetTotalTime}ms`);
    console.log(`   Speed Difference: ${Math.abs(aiTotalTime - snippetTotalTime)}ms`);
    console.log(`   Faster Method: ${aiTotalTime < snippetTotalTime ? 'AI' : 'Snippet'}`);

    // Step-by-step evidence
    console.log(`\n🔍 STEP-BY-STEP EVIDENCE:`);
    console.log(`=========================`);
    
    for (let i = 0; i < Math.max(aiReport.steps.length, snippetReport.steps.length); i++) {
      const aiStep = aiReport.steps[i];
      const snippetStep = snippetReport.steps[i];
      
      console.log(`\nSTEP ${i + 1}:`);
      if (aiStep) {
        console.log(`   AI-Preferred: ${aiStep.pathUsed} execution, ${aiStep.success ? 'SUCCESS' : 'FAILED'} in ${aiStep.duration}ms`);
        if (aiStep.fallbackOccurred) console.log(`   AI-Preferred: FALLBACK occurred`);
      }
      if (snippetStep) {
        console.log(`   Snippet-Preferred: ${snippetStep.pathUsed} execution, ${snippetStep.success ? 'SUCCESS' : 'FAILED'} in ${snippetStep.duration}ms`);
        if (snippetStep.fallbackOccurred) console.log(`   Snippet-Preferred: FALLBACK occurred`);
      }
    }

    // Screenshot evidence
    console.log(`\n📸 SCREENSHOT EVIDENCE:`);
    console.log(`======================`);
    
    aiReport.screenshots.forEach(screenshot => {
      console.log(`   AI Test - Step ${screenshot.stepIndex}: ${screenshot.path}`);
    });
    
    snippetReport.screenshots.forEach(screenshot => {
      console.log(`   Snippet Test - Step ${screenshot.stepIndex}: ${screenshot.path}`);
    });

    console.log(`\n✅ REAL PIPELINE TEST COMPLETED`);
    console.log(`   Test ID: ${testId}`);
    console.log(`   Total Test Duration: ${Date.now() - testStartTime}ms`);
    console.log(`   All evidence files saved with prefix: ${testId}`);

    return {
      testId,
      aiReport,
      snippetReport,
      generatedSpec: baseIntentSpec,
      evidence: {
        aiReportPath,
        snippetReportPath,
        generatedSpecPath,
        screenshots: [...aiReport.screenshots, ...snippetReport.screenshots]
      }
    };

  } catch (error) {
    console.error(`❌ REAL PIPELINE TEST FAILED: ${error.message}`);
    console.error(`   Stack: ${error.stack}`);
    throw error;
  }
}

// Track overall test start time
const testStartTime = Date.now();

// Run the test
if (require.main === module) {
  runRealPipelineTest()
    .then(result => {
      console.log(`\n🎉 TEST SUCCESSFUL - Evidence available for validation`);
      process.exit(0);
    })
    .catch(error => {
      console.error(`\n💥 TEST FAILED - Check error details above`);
      process.exit(1);
    });
}

module.exports = { runRealPipelineTest };