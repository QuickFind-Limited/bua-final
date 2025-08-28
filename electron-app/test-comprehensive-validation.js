/**
 * Comprehensive Validation Test
 * 
 * Tests both intent spec versions (snippet-preferred vs AI-preferred) with:
 * - Active monitoring of console, Playwright, and Magnitude logs
 * - Detailed screenshot analysis and validation
 * - Variables: shane@source.shop and #QuickFind
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

// Load environment variables
require('dotenv').config();

class ComprehensiveValidationTester {
  constructor() {
    this.chromiumProcess = null;
    this.cdpPort = 9888;
    this.cdpUrl = `http://127.0.0.1:${this.cdpPort}`;
    this.browser = null;
    this.page = null;
    this.screenshotDir = path.join(__dirname, 'comprehensive-validation-screenshots');
    this.logDir = path.join(__dirname, 'comprehensive-validation-logs');
    this.testStartTime = Date.now();
    
    // Log collectors
    this.logs = {
      console: [],
      playwright: [],
      magnitude: [],
      cdp: [],
      errors: []
    };
  }

  async setup() {
    console.log('🧪 COMPREHENSIVE VALIDATION TEST');
    console.log('================================');
    console.log('📧 Email: shane@source.shop');
    console.log('🔐 Password: #QuickFind');
    console.log('🖥️  Mode: FULLY VISIBLE (no headless)\n');
    
    // Create directories
    await fs.mkdir(this.screenshotDir, { recursive: true });
    await fs.mkdir(this.logDir, { recursive: true });
    
    // Setup log monitoring
    this.setupLogMonitoring();
    
    // Launch external Chromium
    await this.launchVisibleChromium();
    await this.waitForChromiumReady();
    
    // Connect Playwright
    await this.connectPlaywright();
    
    console.log('✅ Comprehensive test setup complete\n');
  }

  setupLogMonitoring() {
    // Capture console logs
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;
    
    console.log = (...args) => {
      const timestamp = new Date().toISOString();
      const message = args.join(' ');
      this.logs.console.push({ timestamp, level: 'log', message });
      originalLog(`[${timestamp}]`, ...args);
    };
    
    console.error = (...args) => {
      const timestamp = new Date().toISOString();
      const message = args.join(' ');
      this.logs.errors.push({ timestamp, level: 'error', message });
      originalError(`[${timestamp}] ERROR:`, ...args);
    };
    
    console.warn = (...args) => {
      const timestamp = new Date().toISOString();
      const message = args.join(' ');
      this.logs.console.push({ timestamp, level: 'warn', message });
      originalWarn(`[${timestamp}] WARN:`, ...args);
    };
    
    console.log('📊 Log monitoring activated');
  }

  async launchVisibleChromium() {
    console.log('🚀 Launching VISIBLE Chromium for validation...');
    
    const chromiumPath = require('playwright').chromium.executablePath();
    const chromiumArgs = [
      `--remote-debugging-port=${this.cdpPort}`,
      '--disable-blink-features=AutomationControlled',
      '--no-first-run',
      '--no-default-browser-check',
      '--start-maximized',
      '--window-size=1920,1080',
      '--user-data-dir=' + path.join(process.cwd(), 'validation-chrome-profile'),
      // Ensure completely visible
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--force-device-scale-factor=1',
      'about:blank'
    ];

    this.chromiumProcess = spawn(chromiumPath, chromiumArgs, {
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    this.chromiumProcess.stdout.on('data', (data) => {
      const message = data.toString().trim();
      this.logs.cdp.push({ timestamp: new Date().toISOString(), message });
      console.log('[CHROMIUM]', message);
    });

    this.chromiumProcess.stderr.on('data', (data) => {
      const message = data.toString().trim();
      this.logs.cdp.push({ timestamp: new Date().toISOString(), error: message });
      console.log('[CHROMIUM ERROR]', message);
    });

    console.log('✅ Visible Chromium launched (should be visible on screen)');
  }

  async waitForChromiumReady() {
    console.log('⏳ Waiting for Chromium CDP readiness...');
    
    for (let attempt = 1; attempt <= 20; attempt++) {
      try {
        const response = await fetch(`${this.cdpUrl}/json/version`);
        if (response.ok) {
          const version = await response.json();
          console.log('✅ Chromium CDP ready!');
          console.log('   Browser:', version.Browser);
          console.log('   WebSocket:', version.webSocketDebuggerUrl);
          return;
        }
      } catch (error) {
        this.logs.errors.push({ 
          timestamp: new Date().toISOString(), 
          message: `CDP connection attempt ${attempt} failed: ${error.message}` 
        });
      }
      
      if (attempt === 20) {
        throw new Error('Timeout waiting for Chromium CDP');
      }
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  async connectPlaywright() {
    console.log('🎭 Connecting Playwright to visible Chromium...');
    
    try {
      this.browser = await chromium.connectOverCDP(this.cdpUrl);
      this.logs.playwright.push({ 
        timestamp: new Date().toISOString(), 
        message: 'Connected to external Chromium via CDP' 
      });
      
      const contexts = this.browser.contexts();
      let context;
      
      if (contexts.length > 0) {
        context = contexts[0];
        console.log('   Using existing context');
      } else {
        context = await this.browser.newContext({
          viewport: { width: 1920, height: 1080 }
        });
        console.log('   Created new context');
      }
      
      const pages = context.pages();
      if (pages.length > 0) {
        this.page = pages[0];
        console.log('   Using existing page');
      } else {
        this.page = await context.newPage();
        console.log('   Created new page');
      }
      
      // Set up page event monitoring
      this.page.on('console', msg => {
        this.logs.playwright.push({
          timestamp: new Date().toISOString(),
          type: 'page-console',
          level: msg.type(),
          message: msg.text()
        });
      });
      
      this.page.on('pageerror', error => {
        this.logs.errors.push({
          timestamp: new Date().toISOString(),
          type: 'page-error',
          message: error.message
        });
      });
      
      await this.page.setViewportSize({ width: 1920, height: 1080 });
      
      console.log('✅ Playwright connected and monitoring page events');
      
    } catch (error) {
      console.error('❌ Failed to connect Playwright:', error.message);
      throw error;
    }
  }

  async takeScreenshotWithAnalysis(filename, description) {
    try {
      const filepath = path.join(this.screenshotDir, `${Date.now()}-${filename}.png`);
      await this.page.screenshot({ path: filepath, fullPage: true });
      
      // Get page details for analysis
      const url = this.page.url();
      const title = await this.page.title();
      
      // Analyze visible elements
      const analysis = await this.page.evaluate(() => {
        const loginField = document.querySelector('#login_id, [name="LOGIN_ID"], input[type="email"]');
        const passwordField = document.querySelector('#password, [name="password"], input[type="password"]');
        const submitButton = document.querySelector('#nextbtn, [type="submit"], button');
        
        return {
          hasLoginField: !!loginField,
          loginFieldValue: loginField?.value || '',
          loginFieldVisible: loginField ? getComputedStyle(loginField).display !== 'none' : false,
          hasPasswordField: !!passwordField,
          passwordFieldValue: passwordField?.value ? '***HIDDEN***' : '',
          passwordFieldVisible: passwordField ? getComputedStyle(passwordField).display !== 'none' : false,
          hasSubmitButton: !!submitButton,
          submitButtonText: submitButton?.textContent?.trim() || '',
          submitButtonVisible: submitButton ? getComputedStyle(submitButton).display !== 'none' : false,
          pageReadyState: document.readyState,
          loadingIndicators: document.querySelectorAll('.loading, .spinner, [class*="load"]').length
        };
      });
      
      const screenshotData = {
        timestamp: new Date().toISOString(),
        filename: path.basename(filepath),
        description,
        url,
        title,
        analysis,
        filepath
      };
      
      console.log(`📸 Screenshot: ${filename}`);
      console.log(`   URL: ${url}`);
      console.log(`   Title: ${title}`);
      console.log(`   Login Field: ${analysis.hasLoginField ? '✅' : '❌'} ${analysis.loginFieldVisible ? '(visible)' : '(hidden)'}`);
      console.log(`   Password Field: ${analysis.hasPasswordField ? '✅' : '❌'} ${analysis.passwordFieldVisible ? '(visible)' : '(hidden)'}`);
      console.log(`   Submit Button: ${analysis.hasSubmitButton ? '✅' : '❌'} ${analysis.submitButtonVisible ? '(visible)' : '(hidden)'}`);
      
      return screenshotData;
      
    } catch (error) {
      console.error('❌ Screenshot failed:', error.message);
      this.logs.errors.push({
        timestamp: new Date().toISOString(),
        type: 'screenshot-error',
        message: error.message
      });
      return null;
    }
  }

  async testIntentSpec(specFile, testName) {
    console.log(`\n🎯 TESTING: ${testName}`);
    console.log('='.repeat(50));
    
    try {
      let intentSpec;
      
      if (specFile === 'GENERATE_FROM_RECORDING') {
        // Use the ACTUAL system generation instead of manual specs
        console.log('🤖 Generating intent spec using ACTUAL analyzeRecording...');
        
        // Load your recording
        const recordingData = JSON.parse(await fs.readFile('recording-1756343898875.json', 'utf8'));
        
        // Use the real system generation
        const { analyzeRecording } = require('./dist/main/llm');
        intentSpec = await analyzeRecording(recordingData);
        
        console.log('✅ Intent spec generated by actual system');
        
        // Save it for reference
        const generatedFile = `system-generated-${testName.replace(/\s+/g, '-')}-${Date.now()}.json`;
        await fs.writeFile(generatedFile, JSON.stringify(intentSpec, null, 2));
        console.log(`💾 Saved generated spec: ${generatedFile}`);
        
      } else {
        // Load manual spec file
        const intentSpecData = await fs.readFile(specFile, 'utf8');
        intentSpec = JSON.parse(intentSpecData);
      }
      
      console.log('📋 Intent Spec Loaded:');
      console.log(`   Name: ${intentSpec.name}`);
      console.log(`   Steps: ${intentSpec.steps?.length || 0}`);
      console.log(`   URL: ${intentSpec.url}`);
      
      // Test variables
      const variables = {
        LOGIN_ID: 'shane@source.shop',
        PASSWORD: '#QuickFind'
      };
      
      console.log('🔧 Variables:');
      console.log(`   LOGIN_ID: ${variables.LOGIN_ID}`);
      console.log(`   PASSWORD: ${variables.PASSWORD}`);
      
      const testResults = {
        testName,
        intentSpec: intentSpec.name,
        startTime: new Date().toISOString(),
        steps: [],
        screenshots: [],
        success: false,
        errors: []
      };
      
      // Execute each step manually with detailed monitoring
      for (let i = 0; i < intentSpec.steps.length; i++) {
        const step = intentSpec.steps[i];
        console.log(`\n📍 Step ${i + 1}: ${step.name}`);
        console.log(`   Preference: ${step.prefer}`);
        console.log(`   Fallback: ${step.fallback}`);
        
        // Take before screenshot
        const beforeScreenshot = await this.takeScreenshotWithAnalysis(
          `step-${i + 1}-before-${step.name.replace(/[^a-zA-Z0-9]/g, '-')}`,
          `Before executing: ${step.name}`
        );
        if (beforeScreenshot) testResults.screenshots.push(beforeScreenshot);
        
        const stepResult = {
          stepNumber: i + 1,
          stepName: step.name,
          preference: step.prefer,
          startTime: new Date().toISOString(),
          success: false,
          pathUsed: null,
          error: null,
          logs: []
        };
        
        try {
          // Execute based on preference
          if (step.prefer === 'snippet') {
            console.log('   🎭 Trying Playwright snippet first...');
            try {
              await this.executePlaywrightSnippet(step, variables);
              stepResult.success = true;
              stepResult.pathUsed = 'snippet';
              console.log('   ✅ Snippet execution successful');
            } catch (snippetError) {
              console.log(`   ❌ Snippet failed: ${snippetError.message}`);
              stepResult.logs.push(`Snippet error: ${snippetError.message}`);
              
              if (step.fallback === 'ai') {
                console.log('   🤖 Trying AI fallback...');
                try {
                  await this.executeMagnitudeAction(step, variables);
                  stepResult.success = true;
                  stepResult.pathUsed = 'ai-fallback';
                  console.log('   ✅ AI fallback successful');
                } catch (aiError) {
                  console.log(`   ❌ AI fallback also failed: ${aiError.message}`);
                  stepResult.error = `Both snippet and AI failed: ${aiError.message}`;
                }
              } else {
                stepResult.error = snippetError.message;
              }
            }
          } else if (step.prefer === 'ai') {
            console.log('   🤖 Trying AI execution first...');
            try {
              await this.executeMagnitudeAction(step, variables);
              stepResult.success = true;
              stepResult.pathUsed = 'ai';
              console.log('   ✅ AI execution successful');
            } catch (aiError) {
              console.log(`   ❌ AI failed: ${aiError.message}`);
              stepResult.logs.push(`AI error: ${aiError.message}`);
              
              if (step.fallback === 'snippet') {
                console.log('   🎭 Trying Playwright snippet fallback...');
                try {
                  await this.executePlaywrightSnippet(step, variables);
                  stepResult.success = true;
                  stepResult.pathUsed = 'snippet-fallback';
                  console.log('   ✅ Snippet fallback successful');
                } catch (snippetError) {
                  console.log(`   ❌ Snippet fallback also failed: ${snippetError.message}`);
                  stepResult.error = `Both AI and snippet failed: ${snippetError.message}`;
                }
              } else {
                stepResult.error = aiError.message;
              }
            }
          }
          
        } catch (error) {
          console.log(`   ❌ Step execution failed: ${error.message}`);
          stepResult.error = error.message;
          testResults.errors.push(`Step ${i + 1}: ${error.message}`);
        }
        
        stepResult.endTime = new Date().toISOString();
        testResults.steps.push(stepResult);
        
        // Take after screenshot
        const afterScreenshot = await this.takeScreenshotWithAnalysis(
          `step-${i + 1}-after-${step.name.replace(/[^a-zA-Z0-9]/g, '-')}`,
          `After executing: ${step.name} (${stepResult.pathUsed || 'failed'})`
        );
        if (afterScreenshot) testResults.screenshots.push(afterScreenshot);
        
        // Wait between steps to observe
        console.log('   ⏳ Pausing 3 seconds to observe results...');
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        // Stop if step failed and no fallback worked
        if (!stepResult.success) {
          console.log(`   🛑 Stopping test due to step failure`);
          break;
        }
      }
      
      testResults.endTime = new Date().toISOString();
      testResults.success = testResults.errors.length === 0 && testResults.steps.every(s => s.success);
      
      console.log(`\n📊 ${testName} Results:`);
      console.log(`   Overall Success: ${testResults.success ? '✅' : '❌'}`);
      console.log(`   Steps Completed: ${testResults.steps.filter(s => s.success).length}/${testResults.steps.length}`);
      console.log(`   Screenshots: ${testResults.screenshots.length}`);
      console.log(`   Errors: ${testResults.errors.length}`);
      
      return testResults;
      
    } catch (error) {
      console.error(`❌ Test ${testName} failed:`, error.message);
      return {
        testName,
        success: false,
        error: error.message,
        screenshots: []
      };
    }
  }

  async executePlaywrightSnippet(step, variables) {
    let snippet = step.snippet;
    
    // Replace variables
    for (const [key, value] of Object.entries(variables)) {
      snippet = snippet.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }
    
    console.log(`     Snippet: ${snippet.substring(0, 80)}...`);
    
    // Handle sophisticated wait conditions from system-generated specs
    if (step.waitBefore) {
      console.log(`     Wait Before: ${step.waitBefore.condition}`);
      try {
        if (step.waitBefore.type === 'element') {
          await this.page.waitForSelector(step.waitBefore.condition, { 
            timeout: step.waitBefore.timeout || 5000 
          });
        } else if (step.waitBefore.type === 'time') {
          await new Promise(resolve => setTimeout(resolve, step.waitBefore.timeout || 500));
        }
      } catch (waitError) {
        console.log(`     ⚠️ Wait before condition failed: ${waitError.message}`);
      }
    }
    
    this.logs.playwright.push({
      timestamp: new Date().toISOString(),
      type: 'snippet-execution',
      snippet: snippet,
      waitConditions: step.waitBefore || null
    });
    
    // Execute the snippet
    const page = this.page;
    await eval(`(async () => { ${snippet} })()`);
    
    // Handle sophisticated wait conditions after execution
    if (step.waitAfter) {
      console.log(`     Wait After: ${step.waitAfter.condition}`);
      try {
        if (step.waitAfter.type === 'element') {
          await this.page.waitForSelector(step.waitAfter.condition, { 
            timeout: step.waitAfter.timeout || 5000 
          });
        } else if (step.waitAfter.type === 'network') {
          // Wait for network activity or navigation
          if (step.waitAfter.condition === 'navigation_or_xhr') {
            await Promise.race([
              this.page.waitForNavigation({ timeout: step.waitAfter.timeout || 10000 }).catch(() => null),
              this.page.waitForLoadState('networkidle', { timeout: step.waitAfter.timeout || 10000 }).catch(() => null)
            ]);
          }
        } else if (step.waitAfter.type === 'time') {
          await new Promise(resolve => setTimeout(resolve, step.waitAfter.timeout || 1000));
        }
      } catch (waitError) {
        console.log(`     ⚠️ Wait after condition failed: ${waitError.message}`);
      }
    } else {
      // Default fallback
      await this.page.waitForLoadState('domcontentloaded');
    }
  }

  async executeMagnitudeAction(step, variables) {
    let instruction = step.ai_instruction;
    
    // Replace variables in instruction
    for (const [key, value] of Object.entries(variables)) {
      instruction = instruction.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }
    
    console.log(`     AI Instruction: ${instruction.substring(0, 80)}...`);
    
    this.logs.magnitude.push({
      timestamp: new Date().toISOString(),
      type: 'ai-instruction',
      instruction: instruction
    });
    
    // Get Magnitude agent
    const { getMagnitudeAgent } = require('./dist/main/llm');
    const magnitudeAgent = await getMagnitudeAgent(undefined, this.page);
    
    // Execute AI action
    const result = await magnitudeAgent.act(instruction);
    
    this.logs.magnitude.push({
      timestamp: new Date().toISOString(),
      type: 'ai-result',
      result: result
    });
    
    // Wait for any loading to complete
    await this.page.waitForLoadState('domcontentloaded');
    
    return result;
  }

  async saveLogs() {
    const logsFile = path.join(this.logDir, `validation-logs-${this.testStartTime}.json`);
    await fs.writeFile(logsFile, JSON.stringify(this.logs, null, 2));
    console.log('📝 All logs saved to:', logsFile);
  }

  async cleanup() {
    console.log('\n🧹 Cleaning up...');
    
    await this.saveLogs();
    
    if (this.page) {
      await this.takeScreenshotWithAnalysis('final-state', 'Final page state before cleanup');
    }
    
    if (this.browser) {
      await this.browser.close();
      console.log('   Browser closed');
    }
    
    if (this.chromiumProcess) {
      this.chromiumProcess.kill();
      console.log('   Chromium process terminated');
    }
    
    const totalTime = Date.now() - this.testStartTime;
    console.log(`✅ Cleanup completed in ${totalTime}ms`);
  }

  async run() {
    try {
      await this.setup();
      
      // Test system-generated spec with snippet preference
      const systemSnippetResults = await this.testIntentSpec(
        'GENERATE_FROM_RECORDING',
        'SYSTEM GENERATED - SNIPPET EXECUTION'
      );
      
      // Reset page state between tests
      await this.page.goto('about:blank');
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Test system-generated spec with AI preference  
      const systemAiResults = await this.testIntentSpec(
        'GENERATE_FROM_RECORDING', 
        'SYSTEM GENERATED - AI EXECUTION'
      );
      
      // Final comparison
      console.log('\n📊 FINAL COMPARISON');
      console.log('===================');
      console.log(`System Generated (Snippet): ${systemSnippetResults.success ? '✅ SUCCESS' : '❌ FAILED'}`);
      console.log(`System Generated (AI): ${systemAiResults.success ? '✅ SUCCESS' : '❌ FAILED'}`);
      console.log(`\nScreenshots: ${this.screenshotDir}`);
      console.log(`Logs: ${this.logDir}`);
      
      return { systemSnippetResults, systemAiResults };
      
    } catch (error) {
      console.error('\n❌ Comprehensive test failed:', error.message);
      throw error;
    } finally {
      await this.cleanup();
    }
  }
}

// Run the comprehensive validation
if (require.main === module) {
  const tester = new ComprehensiveValidationTester();
  tester.run().catch(error => {
    console.error('\n💥 Validation test failed:', error);
    process.exit(1);
  });
}

module.exports = { ComprehensiveValidationTester };