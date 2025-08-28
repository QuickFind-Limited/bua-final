#!/usr/bin/env node

/**
 * Quick test comparing AI-preferred vs Snippet-preferred execution
 * Focused on core login steps only
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;

const TEST_CREDENTIALS = {
  LOGIN_ID: 'shane@source.shop',
  PASSWORD: '#QuickFind'
};

async function runQuickTest(specPath, testName) {
  console.log(`\n🧪 Testing ${testName}`);
  console.log('='.repeat(40));
  
  const spec = JSON.parse(await fs.readFile(specPath, 'utf8'));
  let browser = null;
  let page = null;
  
  const result = {
    name: testName,
    startTime: Date.now(),
    success: false,
    steps: [],
    finalUrl: '',
    screenshots: []
  };
  
  try {
    browser = await chromium.launch({
      headless: false,
      args: ['--disable-blink-features=AutomationControlled']
    });
    
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 }
    });
    page = await context.newPage();
    
    // Test core steps (first 4 steps only for speed)
    const coreSteps = spec.steps.slice(0, 4);
    
    for (let i = 0; i < coreSteps.length; i++) {
      const step = coreSteps[i];
      const stepStart = Date.now();
      
      console.log(`   Step ${i + 1}: ${step.name} (${step.prefer})`);
      
      try {
        // Execute based on preference
        if (step.prefer === 'ai' && step.selectors?.length) {
          // AI execution with selectors
          let executed = false;
          for (const selector of step.selectors) {
            try {
              const element = await page.$(selector);
              if (element) {
                if (step.value) {
                  let value = step.value;
                  value = value.replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID);
                  value = value.replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
                  await element.fill(value);
                } else {
                  await element.click();
                }
                executed = true;
                break;
              }
            } catch (e) {
              continue;
            }
          }
          
          if (!executed && step.fallback === 'snippet') {
            // Fall back to snippet
            let snippet = step.snippet;
            snippet = snippet.replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID);
            snippet = snippet.replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
            await eval(`(async () => { ${snippet} })()`);
          }
        } else {
          // Snippet execution
          let snippet = step.snippet;
          snippet = snippet.replace(/\{\{LOGIN_ID\}\}/g, TEST_CREDENTIALS.LOGIN_ID);
          snippet = snippet.replace(/\{\{PASSWORD\}\}/g, TEST_CREDENTIALS.PASSWORD);
          await eval(`(async () => { ${snippet} })()`);
        }
        
        // Wait briefly
        await page.waitForTimeout(1000);
        
        // Take screenshot
        const screenshotPath = `${testName.toLowerCase().replace(/\s+/g, '-')}-step-${i + 1}-${Date.now()}.png`;
        await page.screenshot({ path: screenshotPath });
        result.screenshots.push(screenshotPath);
        
        result.steps.push({
          stepNumber: i + 1,
          name: step.name,
          preference: step.prefer,
          duration: Date.now() - stepStart,
          success: true
        });
        
        console.log(`     ✅ Completed in ${Date.now() - stepStart}ms`);
        
      } catch (error) {
        console.log(`     ❌ Failed: ${error.message}`);
        result.steps.push({
          stepNumber: i + 1,
          name: step.name,
          preference: step.prefer,
          duration: Date.now() - stepStart,
          success: false,
          error: error.message
        });
      }
    }
    
    result.finalUrl = page.url();
    result.success = result.steps.filter(s => s.success).length >= 3; // At least 3 steps successful
    
  } catch (error) {
    console.error(`   ❌ Test failed: ${error.message}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
  
  result.duration = Date.now() - result.startTime;
  
  console.log(`   📊 Result: ${result.success ? 'SUCCESS' : 'FAILED'} in ${result.duration}ms`);
  console.log(`   🌐 Final URL: ${result.finalUrl.substring(0, 60)}...`);
  
  return result;
}

async function runComparison() {
  console.log('🚀 Quick AI vs Snippet Preference Test');
  console.log('======================================');
  
  try {
    // Test both versions
    const aiResult = await runQuickTest('zoho-intent-spec-ai-preferred.json', 'AI Preferred');
    
    console.log('\n⏳ Waiting 2 seconds...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const snippetResult = await runQuickTest('zoho-intent-spec-snippet-preferred.json', 'Snippet Preferred');
    
    // Compare results
    console.log('\n🏁 COMPARISON');
    console.log('=============');
    console.log(`AI Preferred:     ${aiResult.success ? 'SUCCESS' : 'FAILED'} (${aiResult.duration}ms)`);
    console.log(`Snippet Preferred: ${snippetResult.success ? 'SUCCESS' : 'FAILED'} (${snippetResult.duration}ms)`);
    
    const fasterMethod = aiResult.duration < snippetResult.duration ? 'AI' : 'Snippet';
    const timeDiff = Math.abs(aiResult.duration - snippetResult.duration);
    console.log(`Faster Method: ${fasterMethod} (${timeDiff}ms difference)`);
    
    // Count successful steps by preference
    const aiStepsSuccess = [...aiResult.steps, ...snippetResult.steps]
      .filter(s => s.preference === 'ai' && s.success).length;
    const snippetStepsSuccess = [...aiResult.steps, ...snippetResult.steps]
      .filter(s => s.preference === 'snippet' && s.success).length;
      
    console.log(`AI Steps Successful: ${aiStepsSuccess}`);
    console.log(`Snippet Steps Successful: ${snippetStepsSuccess}`);
    
    // Save detailed results
    const results = { aiResult, snippetResult, comparison: { fasterMethod, timeDiff, aiStepsSuccess, snippetStepsSuccess } };
    await fs.writeFile(`quick-test-results-${Date.now()}.json`, JSON.stringify(results, null, 2));
    
    console.log('\n✅ Quick test completed!');
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

runComparison();