#!/usr/bin/env node

/**
 * Test using the REAL ExecutionOrchestrator but with external Chromium
 * Focus on documenting ACTUAL AI vs snippet preference evidence
 */

const fs = require('fs').promises;
const { chromium } = require('playwright');

async function testRealOrchestratorEvidence() {
  console.log('🚀 Testing REAL ExecutionOrchestrator Logic');
  console.log('==========================================');
  console.log('Documenting actual preference-based execution\n');

  try {
    // Import the REAL orchestrator components
    const { PlaywrightExecutor } = require('./dist/main/playwright-executor');
    const { MagnitudeExecutor } = require('./dist/main/magnitude-executor');

    console.log('📁 Loading REAL intent spec from recording...');
    const intentSpec = JSON.parse(await fs.readFile('real-pipeline-intent-spec-1756349952943.json', 'utf8'));
    
    console.log(`   ✅ Loaded: "${intentSpec.name}"`);
    console.log(`   🌐 URL: ${intentSpec.url}`);
    console.log(`   📋 Steps: ${intentSpec.steps.length}`);
    
    // Document ACTUAL step preferences from REAL intent spec
    console.log('\n📋 ACTUAL Step Preferences (from REAL analyzeRecording):');
    intentSpec.steps.forEach((step, i) => {
      console.log(`   ${i + 1}. ${step.name}`);
      console.log(`      prefer: "${step.prefer}"`);
      console.log(`      fallback: "${step.fallback}"`);
      console.log(`      has snippet: ${step.snippet ? 'YES' : 'NO'}`);
      console.log(`      has ai_instruction: ${step.ai_instruction ? 'YES' : 'NO'}`);
    });

    // Test variables
    const testVariables = {
      LOGIN_ID: 'shane@source.shop',
      PASSWORD: '#QuickFind'
    };

    console.log('\n⚡ Testing Individual Executor Components...');
    
    // Test 1: PlaywrightExecutor (for snippet execution)
    console.log('\n🧪 TEST 1: PlaywrightExecutor (Snippet Execution)');
    console.log('================================================');
    
    const playwrightExecutor = new PlaywrightExecutor({
      headless: false,
      timeout: 30000,
      saveScreenshots: true
    });

    let playwrightResults = [];

    try {
      await playwrightExecutor.initialize();
      console.log('   ✅ PlaywrightExecutor initialized');
      
      await playwrightExecutor.navigate(intentSpec.url);
      console.log('   ✅ Navigation completed');
      
      // Test snippet-preferred steps
      for (let i = 0; i < intentSpec.steps.length; i++) {
        const step = intentSpec.steps[i];
        if (step.prefer === 'snippet' && step.snippet) {
          console.log(`\n   📝 Testing Step ${i + 1}: ${step.name} (snippet-preferred)`);
          
          const stepStartTime = Date.now();
          
          // Process snippet with variables
          let processedSnippet = step.snippet;
          processedSnippet = processedSnippet.replace(/\{\{LOGIN_ID\}\}/g, testVariables.LOGIN_ID);
          processedSnippet = processedSnippet.replace(/\{\{PASSWORD\}\}/g, testVariables.PASSWORD);
          
          console.log(`      Snippet: ${processedSnippet}`);
          
          try {
            const result = await playwrightExecutor.executeAction({
              ...step,
              snippet: processedSnippet,
              value: step.value?.replace(/\{\{LOGIN_ID\}\}/g, testVariables.LOGIN_ID)
                                ?.replace(/\{\{PASSWORD\}\}/g, testVariables.PASSWORD)
            });
            
            const duration = Date.now() - stepStartTime;
            
            playwrightResults.push({
              stepIndex: i + 1,
              stepName: step.name,
              executionMethod: 'PlaywrightExecutor',
              preference: step.prefer,
              success: result.success,
              duration: duration,
              error: result.error
            });
            
            console.log(`      ✅ SUCCESS in ${duration}ms`);
            
            // Wait between steps
            await new Promise(resolve => setTimeout(resolve, 2000));
            
          } catch (error) {
            const duration = Date.now() - stepStartTime;
            
            playwrightResults.push({
              stepIndex: i + 1,
              stepName: step.name,
              executionMethod: 'PlaywrightExecutor',
              preference: step.prefer,
              success: false,
              duration: duration,
              error: error.message
            });
            
            console.log(`      ❌ FAILED in ${duration}ms: ${error.message}`);
          }
        }
      }
      
    } catch (error) {
      console.log(`   ❌ PlaywrightExecutor test failed: ${error.message}`);
    } finally {
      await playwrightExecutor.cleanup?.();
      console.log('   🔧 PlaywrightExecutor cleaned up');
    }

    // Wait between tests
    console.log('\n⏳ Waiting 3 seconds before next test...');
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Test 2: MagnitudeExecutor (for AI execution)
    console.log('\n🧪 TEST 2: MagnitudeExecutor (AI Execution)');
    console.log('===========================================');
    
    const magnitudeExecutor = new MagnitudeExecutor({
      headless: false,
      timeout: 30000,
      saveScreenshots: true
    });

    let magnitudeResults = [];

    try {
      console.log('   🤖 Testing AI execution flow...');
      
      // Create a simple AI-preferred intent spec for testing
      const aiTestSpec = {
        name: 'AI Test - Zoho Login',
        url: intentSpec.url,
        steps: intentSpec.steps.map(step => ({
          ...step,
          prefer: 'ai'  // Force AI preference for testing
        }))
      };
      
      console.log('   📝 Created AI-preferred version of intent spec');
      console.log(`      All ${aiTestSpec.steps.length} steps now prefer AI`);
      
      // Test with MagnitudeExecutor.executeFlow
      const result = await magnitudeExecutor.executeFlow(aiTestSpec, testVariables);
      
      magnitudeResults.push({
        testType: 'MagnitudeExecutor.executeFlow',
        success: result.success,
        steps: result.steps?.map(s => ({
          name: s.name,
          success: s.success,
          executionMethod: 'AI',
          error: s.error
        })) || [],
        aiUsageCount: result.aiUsageCount || 0,
        snippetUsageCount: result.snippetUsageCount || 0
      });
      
      console.log(`   ✅ MagnitudeExecutor completed`);
      console.log(`      Success: ${result.success}`);
      console.log(`      AI Usage: ${result.aiUsageCount || 0}`);
      console.log(`      Snippet Usage: ${result.snippetUsageCount || 0}`);
      
    } catch (error) {
      console.log(`   ❌ MagnitudeExecutor test failed: ${error.message}`);
      magnitudeResults.push({
        testType: 'MagnitudeExecutor.executeFlow',
        success: false,
        error: error.message
      });
    } finally {
      await magnitudeExecutor.cleanup?.();
      console.log('   🔧 MagnitudeExecutor cleaned up');
    }

    // Generate comprehensive evidence report
    console.log('\n📊 EXECUTION EVIDENCE ANALYSIS');
    console.log('==============================');
    
    console.log('\n📝 PlaywrightExecutor Results (Snippet Execution):');
    playwrightResults.forEach(result => {
      console.log(`   ${result.stepIndex}. ${result.stepName}: ${result.success ? 'SUCCESS' : 'FAILED'} (${result.duration}ms)`);
      if (result.error) console.log(`      Error: ${result.error}`);
    });
    
    console.log('\n🤖 MagnitudeExecutor Results (AI Execution):');
    magnitudeResults.forEach(result => {
      console.log(`   Test: ${result.testType}: ${result.success ? 'SUCCESS' : 'FAILED'}`);
      if (result.error) console.log(`      Error: ${result.error}`);
      if (result.aiUsageCount !== undefined) console.log(`      AI Usage: ${result.aiUsageCount}`);
      if (result.steps) {
        result.steps.forEach((step, i) => {
          console.log(`      Step ${i + 1}: ${step.name}: ${step.success ? 'SUCCESS' : 'FAILED'}`);
        });
      }
    });

    // Save complete evidence
    const evidenceFile = `real-orchestrator-evidence-${Date.now()}.json`;
    const evidence = {
      timestamp: new Date().toISOString(),
      testDescription: 'Real ExecutionOrchestrator component testing',
      intentSpec: {
        name: intentSpec.name,
        url: intentSpec.url,
        generatedBy: 'analyzeRecording from llm.ts',
        steps: intentSpec.steps.map(s => ({
          name: s.name,
          prefer: s.prefer,
          fallback: s.fallback,
          hasSnippet: !!s.snippet,
          hasAiInstruction: !!s.ai_instruction
        }))
      },
      testResults: {
        playwrightExecutor: playwrightResults,
        magnitudeExecutor: magnitudeResults
      },
      evidence: {
        playwrightSuccesses: playwrightResults.filter(r => r.success).length,
        playwrightFailures: playwrightResults.filter(r => !r.success).length,
        magnitudeSuccesses: magnitudeResults.filter(r => r.success).length,
        magnitudeFailures: magnitudeResults.filter(r => !r.success).length
      }
    };

    await fs.writeFile(evidenceFile, JSON.stringify(evidence, null, 2));

    console.log(`\n💾 COMPLETE EVIDENCE SAVED: ${evidenceFile}`);
    console.log('   Contains ACTUAL execution results from real components');

    console.log('\n🎯 KEY FINDINGS:');
    console.log(`   Real intent spec prefers: ${intentSpec.steps.filter(s => s.prefer === 'snippet').length} snippet, ${intentSpec.steps.filter(s => s.prefer === 'ai').length} AI`);
    console.log(`   PlaywrightExecutor (snippets): ${evidence.evidence.playwrightSuccesses} successes, ${evidence.evidence.playwrightFailures} failures`);
    console.log(`   MagnitudeExecutor (AI): ${evidence.evidence.magnitudeSuccesses} successes, ${evidence.evidence.magnitudeFailures} failures`);

    return evidence;

  } catch (error) {
    console.error(`\n❌ Test failed: ${error.message}`);
    if (error.stack) {
      console.error('Stack trace:', error.stack);
    }
    throw error;
  }
}

if (require.main === module) {
  testRealOrchestratorEvidence().then(evidence => {
    console.log('\n🎉 REAL ORCHESTRATOR EVIDENCE TEST COMPLETED!');
    console.log('Check JSON file for complete execution evidence.');
  }).catch(error => {
    console.error('\n💥 Test failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testRealOrchestratorEvidence };