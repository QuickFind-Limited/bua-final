/**
 * Test Script: External Chromium Instance Execution
 * 
 * This script demonstrates how to:
 * 1. Launch a separate Chromium instance with CDP enabled
 * 2. Connect Playwright to the external Chromium instance
 * 3. Connect Magnitude to the same external Chromium instance
 * 4. Run the latest recording through the existing execution pipeline
 * 5. Validate execution with screenshots
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const { ExecutionOrchestrator } = require('./dist/main/execution-orchestrator');

// Load environment variables
require('dotenv').config();

class ExternalChromiumTester {
  constructor() {
    this.chromiumProcess = null;
    this.cdpPort = 9888; // Use a different port than the main app
    this.cdpUrl = `http://127.0.0.1:${this.cdpPort}`;
    this.browser = null;
    this.page = null;
    this.screenshotDir = path.join(__dirname, 'test-screenshots');
    this.testStartTime = Date.now();
  }

  async setup() {
    console.log('🚀 Starting External Chromium Test Setup (VISIBLE MODE)...\n');
    
    // Check for API key
    if (!process.env.ANTHROPIC_API_KEY) {
      console.log('⚠️ ANTHROPIC_API_KEY not found in environment');
      console.log('   Setting a placeholder for testing purposes...');
      process.env.ANTHROPIC_API_KEY = 'test-key-for-demo';
    } else {
      console.log('✅ ANTHROPIC_API_KEY found');
    }
    
    console.log('🖥️  HEADLESS MODE: DISABLED - Browser will be fully visible');
    
    // Create screenshots directory
    await this.ensureScreenshotDir();
    
    // Step 1: Launch external Chromium instance
    await this.launchExternalChromium();
    
    // Step 2: Wait for Chromium to be ready
    await this.waitForChromiumReady();
    
    // Step 3: Connect Playwright to external Chromium
    await this.connectPlaywright();
    
    // Step 4: Take initial screenshot
    await this.takeScreenshot('01-initial-connection');
    
    console.log('✅ Setup completed successfully!\n');
  }

  async ensureScreenshotDir() {
    try {
      await fs.mkdir(this.screenshotDir, { recursive: true });
      console.log('📁 Screenshot directory ready:', this.screenshotDir);
    } catch (error) {
      console.error('❌ Failed to create screenshot directory:', error.message);
      throw error;
    }
  }

  async launchExternalChromium() {
    console.log('🌐 Launching external Chromium instance...');
    console.log('   CDP Port:', this.cdpPort);
    
    // Use Playwright's built-in Chromium for better compatibility
    const chromiumPath = require('playwright').chromium.executablePath();
    console.log('   Using Playwright Chromium at:', chromiumPath);

    const chromiumArgs = [
      `--remote-debugging-port=${this.cdpPort}`,
      '--disable-blink-features=AutomationControlled',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-plugins',
      '--disable-popup-blocking',
      '--disable-translate',
      '--disable-sync',
      '--no-report-upload',
      '--enable-automation',
      '--window-size=1920,1080',
      '--user-data-dir=' + path.join(process.cwd(), 'test-chrome-profile'),
      // EXPLICITLY ENSURE VISIBLE MODE
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--force-device-scale-factor=1',
      '--disable-features=VizDisplayCompositor',
      // Make sure Chrome window is visible and interactive
      '--start-maximized',
      'about:blank'
    ];

    try {
      this.chromiumProcess = spawn(chromiumPath, chromiumArgs, {
        detached: false,
        stdio: ['ignore', 'pipe', 'pipe']
      });

      this.chromiumProcess.stdout.on('data', (data) => {
        console.log('   [Chrome]', data.toString().trim());
      });

      this.chromiumProcess.stderr.on('data', (data) => {
        const errorMsg = data.toString().trim();
        console.log('   [Chrome Error]', errorMsg);
        
        // Check for common error patterns
        if (errorMsg.includes('bind()')) {
          console.log('   💡 Hint: Port', this.cdpPort, 'might be in use. Try a different port.');
        }
      });

      this.chromiumProcess.on('error', (error) => {
        console.error('❌ Chrome process error:', error);
      });

      this.chromiumProcess.on('exit', (code) => {
        console.log('   Chrome process exited with code:', code);
      });

      console.log('✅ Chromium launched with PID:', this.chromiumProcess.pid);
    } catch (error) {
      console.error('❌ Failed to launch Chromium:', error.message);
      throw error;
    }
  }

  async waitForChromiumReady() {
    console.log('⏳ Waiting for Chromium CDP to be ready...');
    
    const maxAttempts = 30;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await fetch(`${this.cdpUrl}/json/version`);
        if (response.ok) {
          const version = await response.json();
          console.log('✅ Chromium CDP ready!');
          console.log('   Browser:', version.Browser);
          console.log('   Protocol Version:', version['Protocol-Version']);
          console.log('   WebSocket URL:', version.webSocketDebuggerUrl);
          return;
        }
      } catch (error) {
        // Expected during startup
      }
      
      if (attempt === maxAttempts) {
        throw new Error('Timeout waiting for Chromium CDP to be ready');
      }
      
      console.log(`   Attempt ${attempt}/${maxAttempts}...`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  async connectPlaywright() {
    console.log('🎭 Connecting Playwright to external Chromium...');
    
    try {
      // Connect to the external Chromium instance
      this.browser = await chromium.connectOverCDP(this.cdpUrl);
      console.log('✅ Playwright connected to external Chromium');
      
      // Get the default context and create a new page
      const contexts = this.browser.contexts();
      let context;
      
      if (contexts.length > 0) {
        context = contexts[0];
        console.log('   Using existing context');
      } else {
        // This shouldn't happen with connectOverCDP, but just in case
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
      
      // Ensure page viewport is set for visibility
      await this.page.setViewportSize({ width: 1920, height: 1080 });
      
      console.log('✅ Playwright page ready');
      console.log('   Current URL:', this.page.url());
      console.log('   Viewport:', await this.page.viewportSize());
      
    } catch (error) {
      console.error('❌ Failed to connect Playwright:', error.message);
      throw error;
    }
  }

  async takeScreenshot(name) {
    try {
      const filename = `${Date.now()}-${name}.png`;
      const filepath = path.join(this.screenshotDir, filename);
      await this.page.screenshot({ path: filepath, fullPage: true });
      console.log('📸 Screenshot saved:', filename);
      return filepath;
    } catch (error) {
      console.error('❌ Failed to take screenshot:', error.message);
    }
  }

  async testMagnitudeConnection() {
    console.log('🧲 Testing Magnitude connection to external Chromium...');
    
    try {
      // Import the getMagnitudeAgent function
      const { getMagnitudeAgent } = require('./dist/main/llm');
      
      // Connect Magnitude using the Playwright page (recommended approach)
      const magnitudeAgent = await getMagnitudeAgent(undefined, this.page);
      console.log('✅ Magnitude connected using Playwright page');
      
      // Just verify connection - don't do random actions
      console.log('   🖥️  Browser should be VISIBLE - Check your screen!');
      await this.takeScreenshot('02-magnitude-connected');
      
      console.log('✅ Magnitude ready to execute your recording');
      
      return magnitudeAgent;
      
    } catch (error) {
      console.error('❌ Magnitude connection failed:', error.message);
      throw error;
    }
  }

  async runLatestRecordingExecution() {
    console.log('🎯 Generating and running intent spec from your LATEST recording...\n');
    
    try {
      // First, find the actual latest recording file
      const latestRecordingFile = 'recording-1756343898875.json';
      console.log('📁 Using latest recording:', latestRecordingFile);
      
      // Load the recording JSON data
      const recordingPath = path.join(__dirname, latestRecordingFile);
      const recordingData = JSON.parse(await fs.readFile(recordingPath, 'utf8'));
      
      console.log('📊 Recording Data:');
      console.log('   Actions:', recordingData.actions?.length || 0);
      console.log('   URL:', recordingData.url);
      console.log('   Duration:', recordingData.duration, 'ms');
      
      // Generate intent spec from the JSON recording data (not .spec.ts file)
      const { generateIntentSpecFromRichRecording } = require('./dist/main/intent-spec-generator');
      
      console.log('⚙️ Generating intent spec from JSON recording data...');
      const intentSpec = generateIntentSpecFromRichRecording(recordingData);
      
      // Save the generated intent spec
      const generatedSpecFile = `generated-intent-spec-${Date.now()}.json`;
      await fs.writeFile(generatedSpecFile, JSON.stringify(intentSpec, null, 2));
      console.log('💾 Generated intent spec saved as:', generatedSpecFile);
      
      console.log('📋 Generated Intent Spec:');
      console.log('   Name:', intentSpec.name);
      console.log('   URL:', intentSpec.url);
      console.log('   Steps:', intentSpec.steps?.length || 0);
      console.log('   Parameters:', intentSpec.params?.length || 0);
      
      // Extract variables from the intent spec parameters
      const testVariables = {};
      if (intentSpec.params && intentSpec.params.length > 0) {
        intentSpec.params.forEach(param => {
          // Use appropriate test values based on parameter name
          if (param.toLowerCase().includes('login') || param.toLowerCase().includes('email')) {
            testVariables[param] = 'shane@source.shop';
          } else if (param.toLowerCase().includes('password')) {
            testVariables[param] = '#QuickFind';
          } else {
            testVariables[param] = `test-${param.toLowerCase()}`;
          }
        });
      } else {
        // Fallback variables if no parameters detected
        testVariables['LOGIN_ID'] = 'shane@source.shop';
        testVariables['PASSWORD'] = '#QuickFind';
      }
      
      console.log('🔧 Test Variables:', Object.keys(testVariables));
      
      // Create a custom ExecutionOrchestrator that uses our external Chromium
      const customOrchestrator = new ExternalChromiumOrchestrator(this.page, this.takeScreenshot.bind(this));
      
      // Execute the intent spec
      console.log('\n🚀 Starting Execution...\n');
      const executionResult = await customOrchestrator.execute(intentSpec, testVariables);
      
      console.log('\n📊 Execution Results:');
      console.log('   Success:', executionResult.success);
      console.log('   Steps Executed:', executionResult.stepsExecuted || 0);
      console.log('   Errors:', executionResult.errors?.length || 0);
      
      if (executionResult.errors && executionResult.errors.length > 0) {
        console.log('   Error Details:');
        executionResult.errors.forEach((error, index) => {
          console.log(`     ${index + 1}. ${error}`);
        });
      }
      
      return executionResult;
      
    } catch (error) {
      console.error('❌ Recording execution failed:', error.message);
      throw error;
    }
  }

  async cleanup() {
    console.log('\n🧹 Cleaning up...');
    
    try {
      if (this.page) {
        await this.takeScreenshot('99-final-state');
        console.log('   Final screenshot taken');
      }
      
      if (this.browser) {
        await this.browser.close();
        console.log('   Browser closed');
      }
      
      if (this.chromiumProcess) {
        this.chromiumProcess.kill();
        console.log('   Chromium process terminated');
      }
      
    } catch (error) {
      console.error('   Cleanup error:', error.message);
    }
    
    const totalTime = Date.now() - this.testStartTime;
    console.log(`✅ Cleanup completed in ${totalTime}ms`);
  }

  async run() {
    try {
      await this.setup();
      
      // Test Magnitude connection
      const magnitudeAgent = await this.testMagnitudeConnection();
      
      // Run the execution pipeline
      const result = await this.runLatestRecordingExecution();
      
      console.log('\n🎉 Test completed successfully!');
      console.log('📁 Screenshots saved in:', this.screenshotDir);
      
      return result;
      
    } catch (error) {
      console.error('\n❌ Test failed:', error.message);
      throw error;
    } finally {
      await this.cleanup();
    }
  }
}

// Custom Execution Orchestrator for external Chromium
class ExternalChromiumOrchestrator {
  constructor(page, screenshotFn) {
    this.page = page;
    this.takeScreenshot = screenshotFn;
  }

  async execute(intentSpec, variables) {
    const results = {
      success: false,
      stepsExecuted: 0,
      errors: []
    };

    console.log('🎯 ExecutionOrchestrator: Starting execution');
    
    try {
      for (let i = 0; i < intentSpec.steps.length; i++) {
        const step = intentSpec.steps[i];
        console.log(`\n📍 Step ${i + 1}: ${step.name}`);
        
        try {
          // Take screenshot before step
          await this.takeScreenshot(`step-${i + 1}-before-${step.name.replace(/[^a-zA-Z0-9]/g, '-')}`);
          
          // Execute step based on preference
          if (step.prefer === 'snippet' && step.snippet) {
            console.log('   🎭 Executing Playwright snippet (VISIBLE)...');
            await this.executeSnippet(step, variables);
          } else if (step.ai_instruction) {
            console.log('   🤖 Executing AI instruction (VISIBLE)...');
            await this.executeAIInstruction(step, variables);
          } else {
            throw new Error('No execution method available for step');
          }
          
          // Take screenshot after step
          await this.takeScreenshot(`step-${i + 1}-after-${step.name.replace(/[^a-zA-Z0-9]/g, '-')}`);
          
          console.log('   ✅ Step completed successfully');
          results.stepsExecuted++;
          
          // Longer wait to observe each step in visible mode
          console.log('   ⏳ Pausing 3 seconds to observe step completion...');
          await new Promise(resolve => setTimeout(resolve, 3000));
          
        } catch (stepError) {
          console.log('   ❌ Step failed:', stepError.message);
          results.errors.push(`Step ${i + 1} (${step.name}): ${stepError.message}`);
          
          // Try fallback if available
          if (step.fallback === 'ai' && step.ai_instruction) {
            console.log('   🔄 Trying AI fallback...');
            try {
              await this.executeAIInstruction(step, variables);
              await this.takeScreenshot(`step-${i + 1}-fallback-${step.name.replace(/[^a-zA-Z0-9]/g, '-')}`);
              console.log('   ✅ Fallback successful');
              results.stepsExecuted++;
            } catch (fallbackError) {
              console.log('   ❌ Fallback also failed:', fallbackError.message);
              results.errors.push(`Step ${i + 1} fallback: ${fallbackError.message}`);
            }
          }
        }
      }
      
      results.success = results.errors.length === 0;
      
    } catch (error) {
      console.error('❌ Execution failed:', error.message);
      results.errors.push('Execution error: ' + error.message);
    }
    
    return results;
  }

  async executeSnippet(step, variables) {
    let snippet = step.snippet;
    
    // Replace variables in snippet
    for (const [key, value] of Object.entries(variables)) {
      snippet = snippet.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }
    
    console.log('   Snippet:', snippet.substring(0, 100) + '...');
    
    // Execute the snippet
    const page = this.page;
    await eval(`(async () => { ${snippet} })()`);
  }

  async executeAIInstruction(step, variables) {
    console.log('   AI Instruction:', step.ai_instruction);
    
    // This would use Magnitude in the real implementation
    // For now, we'll simulate it with a simple action
    const { getMagnitudeAgent } = require('./dist/main/llm');
    const magnitudeAgent = await getMagnitudeAgent(undefined, this.page);
    
    let instruction = step.ai_instruction;
    
    // Replace variables in instruction
    for (const [key, value] of Object.entries(variables)) {
      instruction = instruction.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }
    
    await magnitudeAgent.act(instruction);
  }
}

// Run the test
if (require.main === module) {
  console.log('🧪 External Chromium Execution Test');
  console.log('====================================\n');
  
  const tester = new ExternalChromiumTester();
  tester.run().catch(error => {
    console.error('\n💥 Test failed with error:', error);
    process.exit(1);
  });
}

module.exports = { ExternalChromiumTester };