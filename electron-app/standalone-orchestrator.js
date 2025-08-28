#!/usr/bin/env node

/**
 * STANDALONE ExecutionOrchestrator - Copy of original with external Chromium support
 * Tests REAL AI vs snippet preferences with evidence-based validation
 */

// Load environment variables from .env file
require('dotenv').config();

const { EventEmitter } = require('events');
const fs = require('fs').promises;
const path = require('path');

// Import the compiled components with correct paths
const { MagnitudeExecutor } = require('./dist/main/magnitude-executor');
const { PlaywrightExecutor } = require('./dist/main/playwright-executor');
const { ScreenshotComparator } = require('./dist/main/screenshot-comparator');

/**
 * Standalone ExecutionOrchestrator that uses external Chromium instead of WebView CDP
 */
class StandaloneExecutionOrchestrator extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = {
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: 30000,
      ...options
    };

    this.magnitudeExecutor = new MagnitudeExecutor({
      headless: false,
      timeout: this.options.timeout,
      saveScreenshots: this.options.saveScreenshots
    });

    this.playwrightExecutor = new PlaywrightExecutor({
      headless: false,
      timeout: this.options.timeout,
      saveScreenshots: this.options.saveScreenshots
    });

    this.screenshotComparator = new ScreenshotComparator();
  }

  /**
   * Execute an Intent Spec with REAL evidence-based validation
   */
  async execute(intentSpec, variables = {}) {
    const executionId = this.generateExecutionId();
    const startTime = Date.now();
    
    const report = {
      executionId,
      steps: [],
      aiUsageCount: 0,
      snippetUsageCount: 0,
      fallbackCount: 0,
      screenshots: [],
      overallSuccess: true,
      suggestions: [],
      totalDuration: 0
    };

    this.emit('execution-started', { executionId, intentSpec });

    console.log(`🚀 STANDALONE EXECUTION STARTED: ${intentSpec.name}`);
    console.log(`📋 Steps to execute: ${intentSpec.steps.length}`);

    try {
      // STANDALONE VERSION: Use external Chromium instead of CDP connection
      console.log(`🔌 Initializing standalone Playwright browser...`);
      
      await this.playwrightExecutor.initialize();
      console.log(`✅ Playwright standalone browser initialized`);
      
      // Navigate to the initial URL from intent spec
      if (intentSpec.url) {
        console.log(`🌐 Navigating to: ${intentSpec.url}`);
        const navResult = await this.playwrightExecutor.navigate(intentSpec.url);
        console.log(`✅ Navigation completed - Success: ${navResult.success}`);
        
        if (!navResult.success) {
          throw new Error(`Navigation failed: ${navResult.error}`);
        }
      }
      
      // Execute each step with REAL fallback handling
      for (let i = 0; i < intentSpec.steps.length; i++) {
        const step = intentSpec.steps[i];
        
        console.log(`\n📍 STEP ${i + 1}/${intentSpec.steps.length}: ${step.name}`);
        console.log(`   Preference: ${step.prefer}`);
        console.log(`   Fallback: ${step.fallback}`);
        
        this.emit('step-started', { 
          stepIndex: i, 
          step, 
          totalSteps: intentSpec.steps.length 
        });

        const stepResult = await this.executeStepWithFallback(
          step, 
          variables, 
          i, 
          intentSpec
        );

        // Track REAL usage statistics
        if (stepResult.pathUsed === 'ai') {
          report.aiUsageCount++;
          console.log(`   🤖 Used AI execution`);
        } else {
          report.snippetUsageCount++;
          console.log(`   📝 Used snippet execution`);
        }

        if (stepResult.fallbackOccurred) {
          report.fallbackCount++;
          console.log(`   🔄 Fallback occurred`);
        }

        if (!stepResult.success) {
          report.overallSuccess = false;
          console.log(`   ❌ Step failed: ${stepResult.error}`);
        } else {
          console.log(`   ✅ Step succeeded in ${stepResult.duration}ms`);
        }

        stepResult.stepIndex = i;
        report.steps.push(stepResult);

        // Take screenshot after each step for evidence
        const screenshotPath = `standalone-step-${i + 1}-${Date.now()}.png`;
        try {
          const currentUrl = await this.playwrightExecutor.getCurrentUrl();
          await this.playwrightExecutor.page.screenshot({ path: screenshotPath, fullPage: true });
          report.screenshots.push({
            stepIndex: i + 1,
            stepName: step.name,
            path: screenshotPath,
            url: currentUrl,
            timestamp: new Date().toISOString()
          });
          console.log(`   📸 Evidence screenshot: ${screenshotPath}`);
        } catch (screenshotError) {
          console.log(`   ⚠️ Screenshot failed: ${screenshotError.message}`);
        }

        this.emit('step-completed', { stepIndex: i, stepResult });

        // Delay between steps for stability
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      report.totalDuration = Date.now() - startTime;
      
      console.log(`\n🏁 STANDALONE EXECUTION COMPLETED`);
      console.log(`   Overall Success: ${report.overallSuccess}`);
      console.log(`   Duration: ${report.totalDuration}ms`);
      console.log(`   AI Usage: ${report.aiUsageCount}`);
      console.log(`   Snippet Usage: ${report.snippetUsageCount}`);
      console.log(`   Fallbacks: ${report.fallbackCount}`);
      console.log(`   Screenshots: ${report.screenshots.length}`);

    } catch (error) {
      console.log(`\n❌ EXECUTION FAILED: ${error.message}`);
      report.overallSuccess = false;
      report.totalDuration = Date.now() - startTime;
      
      // Add error step
      report.steps.push({
        name: 'Execution Error',
        pathUsed: 'error',
        fallbackOccurred: false,
        success: false,
        duration: report.totalDuration,
        error: error.message
      });
    } finally {
      // Cleanup
      try {
        await this.playwrightExecutor.cleanup?.();
        console.log(`🔧 Playwright cleaned up`);
      } catch (cleanupError) {
        console.log(`⚠️ Cleanup warning: ${cleanupError.message}`);
      }
    }

    this.emit('execution-completed', { executionId, report });
    return report;
  }

  /**
   * REAL step execution with preferences and fallbacks
   */
  async executeStepWithFallback(step, variables, stepIndex, intentSpec) {
    const stepStartTime = Date.now();
    const stepName = step.name || `Step ${stepIndex + 1}`;

    // Determine which execution method to use based on step.prefer (REAL LOGIC)
    const preferSnippet = step.prefer === 'snippet';
    const preferAI = step.prefer === 'ai' || !step.prefer; // Default to AI if not specified

    let result = {
      name: stepName,
      pathUsed: preferSnippet ? 'snippet' : 'ai',
      fallbackOccurred: false,
      success: false,
      duration: 0,
      error: null
    };

    console.log(`   🎯 Preference: ${preferSnippet ? 'SNIPPET' : 'AI'}`);

    // Execute based on preference (REAL PREFERENCE LOGIC)
    if (preferSnippet) {
      // Try snippet-based execution first
      try {
        console.log(`   📝 Trying snippet execution...`);
        this.emit('snippet-execution-started', { stepIndex, step });
        
        const snippetResult = await this.executeStepWithSnippet(step, variables);
        
        result.pathUsed = 'snippet';
        result.success = snippetResult.success;
        result.error = snippetResult.error;
        result.duration = Date.now() - stepStartTime;

        if (result.success) {
          console.log(`   ✅ Snippet execution succeeded`);
          return result;
        } else {
          console.log(`   ❌ Snippet execution failed: ${result.error}`);
        }
      } catch (error) {
        result.error = error.message;
        console.log(`   ❌ Snippet execution threw error: ${error.message}`);
      }

      // If snippet failed and fallback is enabled, try AI
      if (!result.success && this.options.enableFallback && step.fallback === 'ai') {
        try {
          console.log(`   🔄 Falling back to AI execution...`);
          this.emit('fallback-started', { stepIndex, step, fallbackTo: 'ai' });

          const aiResult = await this.executeStepWithAI(step, variables);
          
          result.pathUsed = 'ai';
          result.fallbackOccurred = true;
          result.success = aiResult.success;
          result.error = aiResult.error;
          result.duration = Date.now() - stepStartTime;

          console.log(`   ${result.success ? '✅' : '❌'} AI fallback result: ${result.success}`);

        } catch (fallbackError) {
          result.error = `Snippet failed: ${result.error}. AI fallback failed: ${fallbackError.message}`;
          console.log(`   ❌ AI fallback also failed: ${fallbackError.message}`);
        }
      }
    } else {
      // Try AI-driven execution first
      try {
        console.log(`   🤖 Trying AI execution...`);
        const aiResult = await this.executeStepWithAI(step, variables);
        
        result.pathUsed = 'ai';
        result.success = aiResult.success;
        result.error = aiResult.error;
        result.duration = Date.now() - stepStartTime;

        if (result.success) {
          console.log(`   ✅ AI execution succeeded`);
          return result;
        } else {
          console.log(`   ❌ AI execution failed: ${result.error}`);
        }
      } catch (error) {
        result.error = error.message;
        console.log(`   ❌ AI execution threw error: ${error.message}`);
      }

      // If AI execution failed and fallback is enabled, try snippet-based execution
      if (!result.success && this.options.enableFallback && step.fallback === 'snippet') {
        try {
          console.log(`   🔄 Falling back to snippet execution...`);
          this.emit('fallback-started', { stepIndex, step, fallbackTo: 'snippet' });

          const fallbackResult = await this.executeStepWithSnippet(step, variables);
          
          result.pathUsed = 'snippet';
          result.fallbackOccurred = true;
          result.success = fallbackResult.success;
          result.error = fallbackResult.error;
          result.duration = Date.now() - stepStartTime;

          console.log(`   ${result.success ? '✅' : '❌'} Snippet fallback result: ${result.success}`);

        } catch (fallbackError) {
          result.error = `AI failed: ${result.error}. Snippet fallback failed: ${fallbackError.message}`;
          console.log(`   ❌ Snippet fallback also failed: ${fallbackError.message}`);
        }
      }
    }

    if (!result.duration) {
      result.duration = Date.now() - stepStartTime;
    }

    return result;
  }

  /**
   * Execute step with snippet (PlaywrightExecutor)
   */
  async executeStepWithSnippet(step, variables) {
    try {
      // Execute snippet directly using Playwright page (bypass executeAction)
      if (!this.playwrightExecutor.page) {
        throw new Error('Playwright page not available');
      }

      // Process variables in snippet
      let snippet = step.snippet || '';
      if (step.value) {
        snippet = snippet
          .replace(/\{\{LOGIN_ID\}\}/g, variables.LOGIN_ID || '')
          .replace(/\{\{PASSWORD\}\}/g, variables.PASSWORD || '');
      }

      // Process variables in step.value for fill operations
      let processedValue = step.value || '';
      processedValue = processedValue
        .replace(/\{\{LOGIN_ID\}\}/g, variables.LOGIN_ID || '')
        .replace(/\{\{PASSWORD\}\}/g, variables.PASSWORD || '');

      console.log(`     Executing snippet: ${snippet}`);
      
      // Execute the snippet directly with the Playwright page
      const page = this.playwrightExecutor.page;
      
      try {
        // Create a safe execution function
        const executeSnippet = new Function('page', `
          return (async () => {
            ${snippet}
          })();
        `);
        
        await executeSnippet(page);
        
        return {
          success: true,
          error: null,
          screenshot: null
        };
      } catch (snippetError) {
        return {
          success: false,
          error: `Snippet execution failed: ${snippetError.message}`,
          screenshot: null
        };
      }
      
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Execute step with AI (MagnitudeExecutor) using shared Playwright page
   */
  async executeStepWithAI(step, variables) {
    try {
      console.log(`     Executing AI instruction: ${step.ai_instruction || 'No AI instruction'}`);
      
      // Pass the Playwright page to MagnitudeExecutor for shared browser control
      if (this.playwrightExecutor.page) {
        console.log(`     Using shared Playwright page for AI execution`);
        
        // Import getMagnitudeAgent to create agent with shared page
        const { getMagnitudeAgent } = require('./dist/main/llm');
        
        // Create Magnitude agent that uses the same browser page
        const magnitudeAgent = await getMagnitudeAgent(undefined, this.playwrightExecutor.page);
        
        // Execute the AI instruction directly with the agent
        const instruction = step.ai_instruction || step.name || 'Complete this step';
        const actionResult = await magnitudeAgent.act(instruction);
        
        return {
          success: actionResult.success !== false,
          error: actionResult.error,
          screenshot: actionResult.screenshot
        };
      } else {
        // Fallback to MagnitudeExecutor if page not available
        const aiSpec = {
          name: step.name,
          steps: [step]
        };
        
        const result = await this.magnitudeExecutor.executeFlow(aiSpec, variables);
        
        return {
          success: result.success,
          error: result.error,
          screenshot: result.screenshot
        };
      }
    } catch (error) {
      console.log(`     AI execution error: ${error.message}`);
      return {
        success: false,
        error: error.message
      };
    }
  }

  generateExecutionId() {
    return `standalone-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

module.exports = { StandaloneExecutionOrchestrator };