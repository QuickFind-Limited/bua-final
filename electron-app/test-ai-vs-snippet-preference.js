#!/usr/bin/env node

/**
 * Comprehensive test comparing AI-preferred vs Snippet-preferred execution
 * Tests both intent specs with external Chromium and compares performance
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

// Test credentials
const TEST_CREDENTIALS = {
  LOGIN_ID: 'shane@source.shop',
  PASSWORD: '#QuickFind'
};

class ExecutionTester {
  constructor() {
    this.results = {
      aiPreferred: null,
      snippetPreferred: null,
      comparison: null
    };
  }

  async testIntentSpec(specPath, testName) {
    console.log(`\n🧪 Testing ${testName}`);
    console.log('='.repeat(50));
    
    const spec = JSON.parse(await fs.readFile(specPath, 'utf8'));
    console.log(`📋 Intent Spec: ${spec.name}`);
    console.log(`🎯 Steps: ${spec.steps.length}`);
    
    let browser = null;
    let context = null;
    let page = null;
    
    const testResult = {
      name: testName,
      specPath: specPath,
      startTime: Date.now(),
      endTime: null,
      duration: null,
      steps: [],
      success: false,
      finalUrl: '',
      screenshots: [],
      errors: [],
      performance: {
        totalDuration: 0,
        stepDurations: [],
        networkRequests: 0,
        failedRequests: 0
      }
    };
    
    try {
      // Launch browser with debugging
      browser = await chromium.launch({
        headless: false,
        args: [
          '--disable-blink-features=AutomationControlled',
          '--disable-web-security',
          '--disable-features=VizDisplayCompositor'
        ]
      });
      
      context = await browser.newContext({
        viewport: { width: spec.environment.viewport.width, height: spec.environment.viewport.height },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });
      
      page = await context.newPage();
      
      // Monitor network activity
      page.on('request', () => testResult.performance.networkRequests++);
      page.on('response', response => {
        if (!response.ok()) testResult.performance.failedRequests++;
      });
      
      // Execute steps
      for (let i = 0; i < spec.steps.length; i++) {
        const step = spec.steps[i];
        const stepStartTime = Date.now();
        
        console.log(`\n📍 Step ${i + 1}: ${step.name}`);
        console.log(`   Preference: ${step.prefer}`);
        
        const stepResult = {
          stepNumber: i + 1,
          name: step.name,
          preference: step.prefer,
          startTime: stepStartTime,
          duration: null,
          success: false,
          error: null,
          screenshotPath: null
        };
        
        try {
          // Take before screenshot
          const beforeScreenshot = `${testName.toLowerCase().replace(/\s+/g, '-')}-step-${i + 1}-before-${Date.now()}.png`;
          await page.screenshot({ path: beforeScreenshot, fullPage: true });
          testResult.screenshots.push(beforeScreenshot);
          
          // Execute step based on preference
          if (step.prefer === 'ai') {
            console.log(`   🤖 Executing with AI: ${step.ai_instruction}`);
            await this.executeWithAI(page, step);
          } else {
            console.log(`   📝 Executing with snippet: ${step.snippet}`);
            await this.executeWithSnippet(page, step);
          }
          
          // Wait for step completion
          if (step.waitAfter) {
            await this.handleWaitCondition(page, step.waitAfter);
          }
          
          // Take after screenshot
          const afterScreenshot = `${testName.toLowerCase().replace(/\s+/g, '-')}-step-${i + 1}-after-${Date.now()}.png`;
          await page.screenshot({ path: afterScreenshot, fullPage: true });
          testResult.screenshots.push(afterScreenshot);
          
          stepResult.success = true;
          console.log(`   ✅ Step completed successfully`);
          
        } catch (error) {
          stepResult.error = error.message;
          testResult.errors.push(`Step ${i + 1}: ${error.message}`);
          console.log(`   ❌ Step failed: ${error.message}`);
          
          // Try fallback if available
          if (step.fallback && step.fallback !== step.prefer) {
            console.log(`   🔄 Trying fallback (${step.fallback})...`);
            try {
              if (step.fallback === 'ai') {
                await this.executeWithAI(page, step);
              } else {
                await this.executeWithSnippet(page, step);
              }
              stepResult.success = true;
              console.log(`   ✅ Fallback succeeded`);
            } catch (fallbackError) {
              console.log(`   ❌ Fallback also failed: ${fallbackError.message}`);
            }
          }
        }
        
        stepResult.duration = Date.now() - stepStartTime;
        testResult.steps.push(stepResult);
        testResult.performance.stepDurations.push(stepResult.duration);
        
        // Small delay between steps
        await page.waitForTimeout(500);
      }
      
      // Final screenshot and URL
      const finalScreenshot = `${testName.toLowerCase().replace(/\s+/g, '-')}-final-${Date.now()}.png`;
      await page.screenshot({ path: finalScreenshot, fullPage: true });
      testResult.screenshots.push(finalScreenshot);
      
      testResult.finalUrl = page.url();
      testResult.success = !testResult.errors.length || testResult.steps.some(s => s.success);
      
      console.log(`\n📊 Test Results:`);
      console.log(`   Success: ${testResult.success}`);
      console.log(`   Final URL: ${testResult.finalUrl}`);
      console.log(`   Network Requests: ${testResult.performance.networkRequests}`);
      console.log(`   Failed Requests: ${testResult.performance.failedRequests}`);
      
    } catch (error) {
      testResult.errors.push(`Global error: ${error.message}`);
      console.error(`❌ Test failed with global error: ${error.message}`);
    } finally {
      if (browser) {
        await browser.close();
      }
      
      testResult.endTime = Date.now();
      testResult.duration = testResult.endTime - testResult.startTime;
      testResult.performance.totalDuration = testResult.duration;
    }
    
    return testResult;
  }
  
  async executeWithSnippet(page, step) {
    if (!step.snippet) {
      throw new Error('No snippet provided');
    }
    
    // Replace variables in snippet
    let snippet = step.snippet;
    snippet = snippet.replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID);
    snippet = snippet.replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
    
    // Execute snippet
    await eval(`(async () => { ${snippet} })()`);
  }
  
  async executeWithAI(page, step) {
    // Simulate AI execution with intelligent selectors
    if (step.selectors && step.selectors.length > 0) {
      for (const selector of step.selectors) {
        try {
          const element = await page.$(selector);
          if (element) {
            if (step.value) {
              // Fill operation
              let value = step.value;
              value = value.replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID);
              value = value.replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
              await element.fill(value);
            } else {
              // Click operation
              await element.click();
            }
            return; // Success
          }
        } catch (error) {
          continue; // Try next selector
        }
      }
      throw new Error('AI execution failed - no selectors worked');
    } else if (step.ai_instruction.includes('Navigate')) {
      // Navigation step
      await page.goto(step.ai_instruction.includes('zoho') ? 
        'https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html' :
        step.ai_instruction
      );
    } else {
      throw new Error('AI execution not implemented for this step type');
    }
  }
  
  async handleWaitCondition(page, waitCondition) {
    switch (waitCondition.type) {
      case 'element':
        await page.waitForSelector(waitCondition.condition, { timeout: waitCondition.timeout });
        break;
      case 'network':
        if (waitCondition.condition === 'navigation_or_xhr') {
          await Promise.race([
            page.waitForNavigation({ timeout: waitCondition.timeout }),
            page.waitForResponse(() => true, { timeout: waitCondition.timeout })
          ]).catch(() => {
            // Network wait is optional in our case
            console.log('   ⏳ Network wait timed out (continuing)');
          });
        }
        break;
      case 'time':
        await page.waitForTimeout(waitCondition.timeout);
        break;
    }
  }
  
  generateComparison(aiResult, snippetResult) {
    const comparison = {
      timestamp: new Date().toISOString(),
      aiResult: {
        success: aiResult.success,
        duration: aiResult.duration,
        steps: aiResult.steps.length,
        errors: aiResult.errors.length,
        networkRequests: aiResult.performance.networkRequests,
        failedRequests: aiResult.performance.failedRequests
      },
      snippetResult: {
        success: snippetResult.success,
        duration: snippetResult.duration,
        steps: snippetResult.steps.length,
        errors: snippetResult.errors.length,
        networkRequests: snippetResult.performance.networkRequests,
        failedRequests: snippetResult.performance.failedRequests
      },
      analysis: {},
      recommendation: ''
    };
    
    // Performance comparison
    comparison.analysis.fasterExecution = aiResult.duration < snippetResult.duration ? 'AI' : 'Snippet';
    comparison.analysis.performanceDifference = Math.abs(aiResult.duration - snippetResult.duration);
    comparison.analysis.performancePercentage = ((comparison.analysis.performanceDifference / Math.min(aiResult.duration, snippetResult.duration)) * 100).toFixed(2);
    
    // Success comparison
    comparison.analysis.moreSuccessful = aiResult.success === snippetResult.success ? 'Equal' : 
                                        aiResult.success ? 'AI' : 'Snippet';
    
    // Reliability comparison
    comparison.analysis.fewerErrors = aiResult.errors.length === snippetResult.errors.length ? 'Equal' :
                                     aiResult.errors.length < snippetResult.errors.length ? 'AI' : 'Snippet';
    
    // Network efficiency
    comparison.analysis.fewerNetworkRequests = aiResult.performance.networkRequests === snippetResult.performance.networkRequests ? 'Equal' :
                                              aiResult.performance.networkRequests < snippetResult.performance.networkRequests ? 'AI' : 'Snippet';
    
    // Generate recommendation
    let aiScore = 0;
    let snippetScore = 0;
    
    if (comparison.analysis.fasterExecution === 'AI') aiScore++;
    else if (comparison.analysis.fasterExecution === 'Snippet') snippetScore++;
    
    if (comparison.analysis.moreSuccessful === 'AI') aiScore++;
    else if (comparison.analysis.moreSuccessful === 'Snippet') snippetScore++;
    
    if (comparison.analysis.fewerErrors === 'AI') aiScore++;
    else if (comparison.analysis.fewerErrors === 'Snippet') snippetScore++;
    
    if (aiScore > snippetScore) {
      comparison.recommendation = 'AI-preferred execution is recommended based on performance metrics';
    } else if (snippetScore > aiScore) {
      comparison.recommendation = 'Snippet-preferred execution is recommended based on performance metrics';
    } else {
      comparison.recommendation = 'Both execution methods show similar performance - choice depends on specific use case';
    }
    
    return comparison;
  }
  
  async runCompleteTest() {
    console.log('🚀 Starting AI vs Snippet Preference Comparison Test');
    console.log('=====================================================\n');
    
    try {
      // Test AI-preferred version
      this.results.aiPreferred = await this.testIntentSpec(
        'zoho-intent-spec-ai-preferred.json',
        'AI Preferred'
      );
      
      // Wait between tests
      console.log('\n⏳ Waiting 3 seconds before next test...');
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Test snippet-preferred version
      this.results.snippetPreferred = await this.testIntentSpec(
        'zoho-intent-spec-snippet-preferred.json',
        'Snippet Preferred'
      );
      
      // Generate comparison
      this.results.comparison = this.generateComparison(
        this.results.aiPreferred,
        this.results.snippetPreferred
      );
      
      // Save results
      const resultsFile = `ai-vs-snippet-test-results-${Date.now()}.json`;
      await fs.writeFile(resultsFile, JSON.stringify(this.results, null, 2));
      
      // Display final comparison
      this.displayFinalComparison();
      
      console.log(`\n💾 Complete results saved to: ${resultsFile}`);
      
      return this.results;
      
    } catch (error) {
      console.error('❌ Test suite failed:', error.message);
      throw error;
    }
  }
  
  displayFinalComparison() {
    const { aiResult, snippetResult, analysis, recommendation } = this.results.comparison;
    
    console.log('\n🏁 FINAL COMPARISON');
    console.log('==================');
    
    console.log('\n📊 Performance Metrics:');
    console.log(`   AI Preferred:     ${aiResult.duration}ms (${aiResult.success ? 'Success' : 'Failed'})`);
    console.log(`   Snippet Preferred: ${snippetResult.duration}ms (${snippetResult.success ? 'Success' : 'Failed'})`);
    console.log(`   Faster Execution:  ${analysis.fasterExecution} (${analysis.performancePercentage}% difference)`);
    
    console.log('\n🎯 Reliability Metrics:');
    console.log(`   AI Errors:        ${aiResult.errors}`);
    console.log(`   Snippet Errors:   ${snippetResult.errors}`);
    console.log(`   Fewer Errors:     ${analysis.fewerErrors}`);
    
    console.log('\n🌐 Network Efficiency:');
    console.log(`   AI Requests:      ${aiResult.networkRequests}`);
    console.log(`   Snippet Requests: ${snippetResult.networkRequests}`);
    console.log(`   Fewer Requests:   ${analysis.fewerNetworkRequests}`);
    
    console.log('\n💡 Recommendation:');
    console.log(`   ${recommendation}`);
  }
}

// Run the test
if (require.main === module) {
  const tester = new ExecutionTester();
  
  tester.runCompleteTest().then(results => {
    console.log('\n🎉 AI vs Snippet comparison completed successfully!');
    process.exit(0);
  }).catch(error => {
    console.error('\n💥 Test suite failed:', error.message);
    process.exit(1);
  });
}

module.exports = { ExecutionTester };