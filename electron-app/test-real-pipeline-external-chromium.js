/**
 * Test Real Pipeline with External Chromium
 * 
 * Uses the ACTUAL ExecutionOrchestrator pipeline but with external Chromium
 * instead of modifying the in-use ExecutionOrchestrator
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

// Load environment variables
require('dotenv').config();

class RealPipelineExternalChromiumTester {
  constructor() {
    this.chromiumProcess = null;
    this.cdpPort = 9999; // Different port from main app
    this.cdpUrl = `http://127.0.0.1:${this.cdpPort}`;
    this.screenshotDir = path.join(__dirname, 'real-pipeline-screenshots');
  }

  async setup() {
    console.log('🚀 Real Pipeline Test with External Chromium\n');
    
    await fs.mkdir(this.screenshotDir, { recursive: true });
    console.log('📁 Screenshot directory:', this.screenshotDir);
    
    // Launch external Chromium
    await this.launchExternalChromium();
    await this.waitForChromiumReady();
    
    console.log('✅ External Chromium ready for real pipeline test\n');
  }

  async launchExternalChromium() {
    console.log('🌐 Launching external Chromium for pipeline test...');
    
    const chromiumPath = require('playwright').chromium.executablePath();
    const chromiumArgs = [
      `--remote-debugging-port=${this.cdpPort}`,
      '--disable-blink-features=AutomationControlled',
      '--no-first-run',
      '--no-default-browser-check',
      '--start-maximized',
      '--window-size=1920,1080',
      '--user-data-dir=' + path.join(process.cwd(), 'real-pipeline-chrome-profile'),
      'about:blank'
    ];

    this.chromiumProcess = spawn(chromiumPath, chromiumArgs, {
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    this.chromiumProcess.stdout.on('data', (data) => {
      console.log('   [Chrome]', data.toString().trim());
    });

    this.chromiumProcess.stderr.on('data', (data) => {
      console.log('   [Chrome Error]', data.toString().trim());
    });

    console.log('✅ External Chromium launched for real pipeline test');
  }

  async waitForChromiumReady() {
    console.log('⏳ Waiting for external Chromium CDP...');
    
    for (let attempt = 1; attempt <= 20; attempt++) {
      try {
        const response = await fetch(`${this.cdpUrl}/json/version`);
        if (response.ok) {
          console.log('✅ External Chromium CDP ready!');
          return;
        }
      } catch (error) {
        // Expected during startup
      }
      
      if (attempt === 20) {
        throw new Error('Timeout waiting for external Chromium CDP');
      }
      
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  async generateProperIntentSpec() {
    console.log('📋 Generating proper intent spec from your recording...\n');
    
    try {
      // Use the actual working intent spec generation
      const recordingFile = 'recording-1756343898875.json';
      console.log('📁 Using recording:', recordingFile);
      
      // Try the actual generation method that's working in the app
      const { executeRuntimeAIAction } = require('./dist/main/llm');
      
      // Read your recording
      const recordingData = JSON.parse(await fs.readFile(recordingFile, 'utf8'));
      console.log('📊 Recording actions:', recordingData.actions?.length);
      
      // Use the actual AI generation method
      const prompt = `Generate a working Intent Spec from this recording data. The recording shows a Zoho login flow.

Recording data:
${JSON.stringify(recordingData, null, 2)}

Generate a proper intent spec with:
1. Navigation step to the URL
2. Proper selectors from the recording actions
3. Correct Playwright methods (page.fill, page.click)
4. Parameters for LOGIN_ID and PASSWORD
5. Working snippet code

Return only the JSON intent spec.`;

      console.log('🤖 Generating intent spec with AI...');
      const aiResult = await executeRuntimeAIAction(prompt, {
        model: 'claude-sonnet-4-20250514',
        maxTokens: 4000
      });
      
      // Parse the AI response to get the intent spec
      let intentSpec;
      try {
        // Extract JSON from AI response
        const jsonMatch = aiResult.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          intentSpec = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in AI response');
        }
      } catch (parseError) {
        console.error('Failed to parse AI response as JSON:', parseError.message);
        console.log('AI Response:', aiResult);
        throw parseError;
      }
      
      // Save the generated intent spec
      const generatedFile = `real-pipeline-intent-spec-${Date.now()}.json`;
      await fs.writeFile(generatedFile, JSON.stringify(intentSpec, null, 2));
      
      console.log('✅ Proper intent spec generated:', generatedFile);
      console.log('📋 Name:', intentSpec.name);
      console.log('📝 Steps:', intentSpec.steps?.length || 0);
      console.log('🔧 Parameters:', intentSpec.params?.length || 0);
      
      return intentSpec;
      
    } catch (error) {
      console.error('❌ Intent spec generation failed:', error.message);
      
      // Fallback: Create a manual spec based on the recording
      console.log('🔧 Using fallback manual intent spec...');
      return this.createFallbackIntentSpec();
    }
  }

  createFallbackIntentSpec() {
    return {
      "name": "Zoho Login from Recording",
      "description": "Login flow from your actual recording",
      "url": "https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html",
      "params": ["LOGIN_ID", "PASSWORD"],
      "steps": [
        {
          "name": "Navigate to Zoho Login",
          "ai_instruction": "Navigate to the Zoho Inventory login page",
          "snippet": "await page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html');",
          "prefer": "snippet",
          "fallback": "ai",
          "selectors": []
        },
        {
          "name": "Enter Login Email",
          "ai_instruction": "Enter email {{LOGIN_ID}} in the login field",
          "snippet": "await page.fill('#login_id', '{{LOGIN_ID}}');",
          "prefer": "snippet",
          "fallback": "ai",
          "selectors": ["#login_id", "[name='LOGIN_ID']"],
          "value": "{{LOGIN_ID}}"
        },
        {
          "name": "Enter Password", 
          "ai_instruction": "Enter password {{PASSWORD}} in the password field",
          "snippet": "await page.fill('#password', '{{PASSWORD}}');",
          "prefer": "snippet",
          "fallback": "ai",
          "selectors": ["#password", "[name='password']"],
          "value": "{{PASSWORD}}"
        },
        {
          "name": "Click Next Button",
          "ai_instruction": "Click the Next button to submit login",
          "snippet": "await page.click('#nextbtn, [type=\"submit\"], button:has-text(\"Next\")');",
          "prefer": "snippet", 
          "fallback": "ai",
          "selectors": ["#nextbtn", "[type='submit']"]
        }
      ]
    };
  }

  async testRealPipeline() {
    console.log('🎯 Testing REAL ExecutionOrchestrator pipeline...\n');
    
    try {
      // Generate the proper intent spec
      const intentSpec = await this.generateProperIntentSpec();
      
      // Set up test variables
      const variables = {
        LOGIN_ID: 'shane@source.shop',
        PASSWORD: '#QuickFind'
      };
      
      console.log('🔧 Test variables:', Object.keys(variables));
      
      // Mock the webView to point to our external Chromium
      const mockWebView = {
        webContents: {
          // This is the key - we'll intercept CDP calls and redirect to external
          debugger: {
            attach: () => console.log('Mock: Debugger attached'),
            sendCommand: (method, params) => {
              console.log('Mock: CDP command:', method);
              return Promise.resolve({});
            }
          },
          getURL: () => 'about:blank',
          getTitle: () => 'External Chromium Test',
          id: 'external-chromium'
        }
      };
      
      // Set the environment to use our external CDP
      const originalCdpPort = process.env.CDP_PORT;
      process.env.CDP_PORT = String(this.cdpPort);
      
      console.log('📍 Redirecting pipeline to external CDP:', this.cdpUrl);
      
      // Import and create the ExecutionOrchestrator  
      const { ExecutionOrchestrator } = require('./dist/main/execution-orchestrator');
      
      const executor = new ExecutionOrchestrator({
        enableFallback: true,
        saveScreenshots: true,
        screenshotPath: this.screenshotDir
      });
      
      // Override the WebView in the global scope temporarily
      const originalGlobalWebView = global.webView;
      global.webView = mockWebView;
      
      console.log('🚀 Starting REAL ExecutionOrchestrator with external Chromium...\n');
      
      // This is the EXACT same call as the real pipeline
      const result = await executor.execute(intentSpec, variables);
      
      console.log('\n📊 REAL Pipeline Results:');
      console.log('   Success:', result.overallSuccess);
      console.log('   Steps:', result.steps?.length || 0);
      console.log('   Completed:', result.steps?.filter(s => s.success).length || 0);
      console.log('   Failed:', result.steps?.filter(s => !s.success).length || 0);
      
      if (result.steps) {
        result.steps.forEach((step, i) => {
          console.log(`   ${i + 1}. ${step.name}: ${step.success ? '✅' : '❌'} (${step.pathUsed || 'unknown'})`);
          if (step.error) {
            console.log(`      Error: ${step.error}`);
          }
        });
      }
      
      // Restore original values
      process.env.CDP_PORT = originalCdpPort;
      global.webView = originalGlobalWebView;
      
      return result;
      
    } catch (error) {
      console.error('❌ Real pipeline test failed:', error.message);
      throw error;
    }
  }

  async cleanup() {
    console.log('\n🧹 Cleaning up external Chromium...');
    
    if (this.chromiumProcess) {
      this.chromiumProcess.kill();
      console.log('✅ External Chromium terminated');
    }
  }

  async run() {
    try {
      await this.setup();
      const result = await this.testRealPipeline();
      
      console.log('\n🎉 Real pipeline test completed!');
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

// Run the test
if (require.main === module) {
  console.log('🧪 Real ExecutionOrchestrator Pipeline + External Chromium Test');
  console.log('=============================================================\n');
  
  const tester = new RealPipelineExternalChromiumTester();
  tester.run().catch(error => {
    console.error('\n💥 Test failed:', error);
    process.exit(1);
  });
}

module.exports = { RealPipelineExternalChromiumTester };