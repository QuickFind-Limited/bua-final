import { 
  IntentSpec, 
  IntentStep, 
  ExecutionReport, 
  StepExecutionResult, 
  ExecutionOrchestratorOptions,
  FlowResult 
} from '../flows/types';
import { MagnitudeExecutor } from './magnitude-executor';
import { PlaywrightExecutor } from './playwright-executor';
import { TwoPhaseRecovery } from './two-phase-recovery';
import { ScreenshotComparator } from './screenshot-comparator';
import { TimeoutConfig } from './timeout-config';
import * as path from 'path';
import * as fs from 'fs';
import { EventEmitter } from 'events';

/**
 * ExecutionOrchestrator manages the execution of Intent Specs with fallback handling
 * and comprehensive reporting. It coordinates between AI-driven execution and 
 * snippet-based fallbacks while tracking usage patterns and success rates.
 */
export class ExecutionOrchestrator extends EventEmitter {
  private magnitudeExecutor: MagnitudeExecutor;
  private playwrightExecutor: PlaywrightExecutor;
  private screenshotComparator: ScreenshotComparator;
  private options: ExecutionOrchestratorOptions;

  constructor(options: ExecutionOrchestratorOptions = {}) {
    super();
    this.options = {
      enableFallback: true,
      screenshotComparison: true,
      saveScreenshots: true,
      timeout: TimeoutConfig.navigation.pageLoad,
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
   * Execute an Intent Spec with fallback handling and comprehensive reporting
   */
  async execute(
    intentSpec: IntentSpec,
    variables: Record<string, string> = {}
  ): Promise<ExecutionReport> {
    const executionId = this.generateExecutionId();
    const startTime = Date.now();
    
    const report: ExecutionReport = {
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

    try {
      // Connect Playwright to the main Electron CDP port and find the WebView target
      console.log(`🔌 Connecting Playwright to main CDP port...`);
      
      // Get the main CDP port from environment
      const cdpPort = process.env.CDP_PORT || '9335';
      const mainCdpUrl = `http://127.0.0.1:${cdpPort}`;
      
      console.log(`🔗 Connecting to main CDP endpoint: ${mainCdpUrl}`);
      
      // Initialize Playwright with the main CDP connection
      await this.playwrightExecutor.initializeWithMainCDP(mainCdpUrl);
      
      console.log(`✅ Playwright connected to WebView target`);
      
      // Note: Don't navigate here - WebView already has the page loaded
      // The WebView is controlled by the UI and already showing the target page
      
      // Execute each step with fallback handling
      for (let i = 0; i < intentSpec.steps.length; i++) {
        const step = intentSpec.steps[i];
        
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

        // Track usage statistics
        if (stepResult.pathUsed === 'ai') {
          report.aiUsageCount++;
        } else {
          report.snippetUsageCount++;
        }

        if (stepResult.fallbackOccurred) {
          report.fallbackCount++;
        }

        if (!stepResult.success) {
          report.overallSuccess = false;
        }

        report.steps.push(stepResult);

        this.emit('step-completed', stepResult);

        // Stop execution if step failed and no fallback available
        if (!stepResult.success && !this.options.enableFallback) {
          break;
        }
      }

      // Take final screenshot if enabled
      if (this.options.saveScreenshots) {
        const finalScreenshot = await this.captureScreenshot('final-state');
        if (finalScreenshot) {
          report.screenshots.push(finalScreenshot);
        }

        // Compare with success state if available
        if (this.options.screenshotComparison) {
          const comparisonResult = await this.performScreenshotComparison(
            finalScreenshot,
            intentSpec,
            report
          );
          
          if (comparisonResult) {
            this.emit('screenshot-comparison', comparisonResult);
          }
        }
      }

      report.totalDuration = Date.now() - startTime;

      this.emit('execution-completed', report);
      return report;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('❌ ExecutionOrchestrator.execute() error:', errorMessage);
      console.error('Stack trace:', error instanceof Error ? error.stack : 'No stack trace');
      
      report.overallSuccess = false;
      report.totalDuration = Date.now() - startTime;
      
      this.emit('execution-failed', { error: errorMessage, report });
      
      // Add error to the last step or create a new one
      if (report.steps.length > 0) {
        const lastStep = report.steps[report.steps.length - 1];
        lastStep.success = false;
        lastStep.error = errorMessage;
      } else {
        report.steps.push({
          name: 'Initialization Failed',
          pathUsed: 'ai' as const,
          fallbackOccurred: false,
          success: false,
          error: errorMessage,
          duration: report.totalDuration
        });
      }

      return report;
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Execute a single step with fallback handling
   */
  private async executeStepWithFallback(
    step: IntentStep,
    variables: Record<string, string>,
    stepIndex: number,
    intentSpec: IntentSpec
  ): Promise<StepExecutionResult> {
    const stepStartTime = Date.now();
    const stepName = step.description || `${step.action} on ${step.selector || step.target}`;

    // Determine which execution method to use based on step.prefer
    const preferSnippet = step.prefer === 'snippet';
    const preferAI = step.prefer === 'ai' || !step.prefer; // Default to AI if not specified

    let result: StepExecutionResult = {
      name: stepName,
      pathUsed: preferSnippet ? 'snippet' : 'ai',
      fallbackOccurred: false,
      success: false,
      duration: 0
    };

    // Execute based on preference
    if (preferSnippet) {
      // Try snippet-based execution first
      try {
        this.emit('snippet-execution-started', { stepIndex, step });
        
        const snippetResult = await this.executeStepWithSnippet(step, variables);
        
        result.pathUsed = 'snippet';
        result.success = snippetResult.success;
        result.error = snippetResult.error;
        result.screenshot = snippetResult.screenshot;
        result.duration = Date.now() - stepStartTime;

        // Check if recovery was used
        if (snippetResult.usedRecovery) {
          result.fallbackOccurred = true;
          console.log(`🔧 Two-phase recovery was used for step: ${stepName}`);
        }

        if (result.success) {
          return result;
        }
      } catch (error) {
        result.error = error instanceof Error ? error.message : 'Snippet execution failed';
      }

      // If snippet failed and fallback is enabled, try AI
      if (!result.success && this.options.enableFallback && step.fallback === 'ai') {
        try {
          this.emit('fallback-started', { stepIndex, step, fallbackTo: 'ai' });

          const aiResult = await this.executeStepWithAI(step, variables);
          
          result.pathUsed = 'ai';
          result.fallbackOccurred = true;
          result.success = aiResult.success;
          result.error = aiResult.error;
          result.screenshot = aiResult.screenshot;
          result.duration = Date.now() - stepStartTime;

          this.emit('fallback-completed', { stepIndex, success: result.success });

        } catch (fallbackError) {
          result.error = `Snippet failed: ${result.error}. AI fallback failed: ${
            fallbackError instanceof Error ? fallbackError.message : 'Unknown error'
          }`;
        }
      }
    } else {
      // Try AI-driven execution first
      try {
        const aiResult = await this.executeStepWithAI(step, variables);
        
        result.pathUsed = 'ai';
        result.success = aiResult.success;
        result.error = aiResult.error;
        result.screenshot = aiResult.screenshot;
        result.duration = Date.now() - stepStartTime;

        if (result.success) {
          return result;
        }
      } catch (error) {
        result.error = error instanceof Error ? error.message : 'AI execution failed';
      }

      // If AI execution failed and fallback is enabled, try snippet-based execution
      if (!result.success && this.options.enableFallback && step.fallback === 'snippet') {
        try {
          this.emit('fallback-started', { stepIndex, step, fallbackTo: 'snippet' });

          const fallbackResult = await this.executeStepWithSnippet(step, variables);
          
          result.pathUsed = 'snippet';
          result.fallbackOccurred = true;
          result.success = fallbackResult.success;
          result.error = fallbackResult.error;
          result.screenshot = fallbackResult.screenshot;
          result.duration = Date.now() - stepStartTime;

          this.emit('fallback-completed', { stepIndex, success: result.success });

        } catch (fallbackError) {
          result.error = `AI failed: ${result.error}. Snippet fallback failed: ${
            fallbackError instanceof Error ? fallbackError.message : 'Unknown error'
          }`;
        }
      }
    }

    return result;
  }

  /**
   * Execute step using AI (AutonomousAIExecutor via CDP)
   */
  private async executeStepWithAI(
    step: IntentStep,
    variables: Record<string, string>
  ): Promise<{ success: boolean; error?: string; screenshot?: string }> {
    try {
      // Use AutonomousAIExecutor with WebView CDP
      const { AutonomousAIExecutor } = await import('./autonomous-ai-executor');
      const cdpEndpoint = process.env.WEBVIEW_CDP_URL || 'ws://localhost:10000';
      
      const aiExecutor = new AutonomousAIExecutor(cdpEndpoint, {
        maxAttempts: 3,
        debug: true
      });

      // Build context for AI execution
      const context = {
        step: {
          name: step.name || step.description,
          aiInstruction: step.ai_instruction,
          selectors: step.selector ? [step.selector] : [],
          value: step.value
        },
        error: {
          message: 'Executing with AI',
          type: 'ai_execution'
        },
        attemptedSelectors: [],
        currentPageState: {
          url: 'current', // Will be determined by Magnitude
          title: 'current', // Will be determined by Magnitude
          visibleElements: null
        }
      };

      // Execute with AI
      const result = await aiExecutor.executeAutonomously(context, variables);

      let screenshot: string | undefined;
      if (this.options.saveScreenshots && result.success) {
        // screenshot = await this.magnitudeExecutor.takeScreenshot(`ai-step-${Date.now()}`);
      }

      return {
        success: result.success,
        error: result.error,
        screenshot
      };

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'AI execution error'
      };
    }
  }

  /**
   * Execute step using snippet-based approach (Playwright against WebView)
   */
  private async executeStepWithSnippet(
    step: IntentStep,
    variables: Record<string, string>
  ): Promise<{ success: boolean; error?: string; screenshot?: string; usedRecovery?: boolean }> {
    try {
      // Check if step has a snippet field
      if (!step.snippet) {
        // No snippet available, cannot execute with this method
        return {
          success: false,
          error: 'No snippet available for this step'
        };
      }
      
      // Replace variables in snippet
      let snippetToExecute = step.snippet;
      for (const [key, value] of Object.entries(variables)) {
        snippetToExecute = snippetToExecute.replace(
          new RegExp(`{{${key}}}`, 'g'), 
          value
        );
      }

      // Get the Playwright page
      const page = this.playwrightExecutor.page;
      if (!page) {
        throw new Error('Playwright page not initialized');
      }

      try {
        // Execute the snippet directly with Playwright page
        console.log(`📝 Executing snippet: ${snippetToExecute.substring(0, 100)}...`);
        
        // Parse and execute the snippet properly
        // Extract the method call and parameters from the snippet
        const methodMatch = snippetToExecute.match(/await page\.(\w+)\((.*)\)/);
        if (!methodMatch) {
          throw new Error(`Invalid snippet format: ${snippetToExecute}`);
        }
        
        const [, method, argsString] = methodMatch;
        
        // Parse the arguments (handle both single and multiple arguments)
        const args = argsString.split(',').map(arg => {
          // Remove quotes and trim
          const trimmed = arg.trim();
          if (trimmed.startsWith("'") || trimmed.startsWith('"')) {
            return trimmed.slice(1, -1);
          }
          return trimmed;
        });
        
        // Execute the method on the page object
        if (method === 'goto') {
          await page.goto(args[0]);
        } else if (method === 'fill') {
          await page.fill(args[0], args[1]);
        } else if (method === 'click') {
          await page.click(args[0]);
        } else if (method === 'waitForSelector') {
          await page.waitForSelector(args[0]);
        } else if (method === 'type') {
          await page.type(args[0], args[1]);
        } else {
          throw new Error(`Unsupported page method: ${method}`);
        }
        
        let screenshot: string | undefined;
        if (this.options.saveScreenshots) {
          // screenshot = await this.playwrightExecutor.takeScreenshot(`snippet-step-${Date.now()}`);
        }

        return {
          success: true,
          screenshot
        };

      } catch (snippetError) {
          // Snippet failed - use two-phase recovery
          console.log(`⚠️ Snippet execution failed: ${snippetError.message}`);
          
          // Initialize two-phase recovery with Playwright's CDP
          // const cdpUrl = await this.playwrightExecutor.getCDPUrl();
          const cdpUrl = process.env.WEBVIEW_CDP_URL || 'ws://localhost:10000';
          const recovery = new TwoPhaseRecovery(cdpUrl, true);
          const recoveryResult = await recovery.recover({
            step,
            error: snippetError,
            variables,
            page // Pass the Playwright page for recovery
          });

          if (recoveryResult.success) {
            console.log(`✅ Recovery successful: ${recoveryResult.phaseCompleted}`);
            
            // Log whether this was navigation recovery or action recovery
            if (recoveryResult.phaseCompleted === 'navigation') {
              console.log(`   ℹ️ AI only navigated - snippet should have been retried via Phase 2`);
            } else if (recoveryResult.phaseCompleted === 'action') {
              console.log(`   ℹ️ AI completed the entire action - no snippet retry needed`);
            }
            
            let screenshot: string | undefined;
            if (this.options.saveScreenshots) {
              // screenshot = await this.playwrightExecutor.takeScreenshot(`recovery-step-${Date.now()}`);
            }

            return {
              success: true,
              screenshot,
              usedRecovery: true
            };
          } else {
            return {
              success: false,
              error: recoveryResult.error || snippetError.message,
              usedRecovery: true
            };
          }
        }

    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Snippet execution error'
      };
    }
  }

  /**
   * Capture screenshot with timestamp
   */
  private async captureScreenshot(name: string): Promise<string | null> {
    try {
      if (this.magnitudeExecutor) {
        // return await this.magnitudeExecutor.takeScreenshot(`${name}-${Date.now()}`);
        return undefined;
      }
      return null;
    } catch (error) {
      console.warn('Screenshot capture failed:', error);
      return null;
    }
  }

  /**
   * Substitute variables in step
   */
  private substituteVariables(step: IntentStep, variables: Record<string, string>): IntentStep {
    const substituteInString = (str: string | undefined): string | undefined => {
      if (!str) return str;
      let result = str;
      for (const [key, value] of Object.entries(variables)) {
        const placeholder = `{{${key}}}`;
        result = result.replace(new RegExp(placeholder, 'g'), value);
      }
      return result;
    };

    return {
      ...step,
      selector: substituteInString(step.selector),
      target: substituteInString(step.target),
      value: substituteInString(step.value),
      description: substituteInString(step.description)
    };
  }

  /**
   * Generate unique execution ID
   */
  private generateExecutionId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Perform screenshot comparison with proper threshold handling
   */
  private async performScreenshotComparison(
    finalScreenshot: string,
    intentSpec: IntentSpec,
    report: ExecutionReport
  ): Promise<any | null> {
    try {
      // Find success state screenshot from recordings
      const successScreenshotPath = this.findSuccessScreenshot(intentSpec);
      
      if (!successScreenshotPath) {
        console.warn('No success state screenshot found for comparison');
        report.suggestions = report.suggestions || [];
        report.suggestions.push('No success state screenshot available for comparison');
        return null;
      }

      // Perform the comparison
      const comparison = await this.screenshotComparator.compareScreenshots(
        finalScreenshot,
        successScreenshotPath
      );

      // Apply threshold logic
      const thresholdResult = this.evaluateComparisonThresholds(comparison);
      
      // Update report with comparison results
      report.successStateMatch = thresholdResult.match;
      report.comparisonSimilarity = comparison.similarity;
      report.comparisonStatus = thresholdResult.status;
      report.suggestions = [...(report.suggestions || []), ...comparison.suggestions, ...thresholdResult.suggestions];
      
      console.log(`Screenshot comparison completed: ${thresholdResult.status} (${comparison.similarity}% similarity)`);
      
      return {
        ...comparison,
        thresholdResult,
        successScreenshotPath
      };
      
    } catch (error) {
      console.error('Screenshot comparison failed:', error);
      report.suggestions = report.suggestions || [];
      report.suggestions.push(`Screenshot comparison failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return null;
    }
  }

  /**
   * Find success state screenshot from recordings
   */
  private findSuccessScreenshot(intentSpec: IntentSpec): string | null {
    try {
      // Check if success_screenshot is explicitly defined
      if (intentSpec.success_screenshot && fs.existsSync(intentSpec.success_screenshot)) {
        return intentSpec.success_screenshot;
      }

      // Look for success state screenshot in recordings directory
      const recordingsDir = path.join(__dirname, '..', 'recordings');
      
      if (!fs.existsSync(recordingsDir)) {
        console.warn('Recordings directory not found');
        return null;
      }

      // Try different naming patterns
      const possibleNames = [
        `${intentSpec.name}-success-state.png`,
        `${intentSpec.name.replace(/\s+/g, '-').toLowerCase()}-success-state.png`,
        `${intentSpec.name.replace(/\s+/g, '_').toLowerCase()}-success-state.png`
      ];

      // Look for files with success-state pattern
      const files = fs.readdirSync(recordingsDir);
      const successFiles = files.filter(file => file.includes('success-state.png'));
      
      // Try exact matches first
      for (const name of possibleNames) {
        const filePath = path.join(recordingsDir, name);
        if (fs.existsSync(filePath)) {
          return filePath;
        }
      }
      
      // If no exact match, use the most recent success state screenshot
      if (successFiles.length > 0) {
        const mostRecent = successFiles
          .map(file => ({ 
            file, 
            path: path.join(recordingsDir, file), 
            mtime: fs.statSync(path.join(recordingsDir, file)).mtime 
          }))
          .sort((a, b) => b.mtime.getTime() - a.mtime.getTime())[0];
        
        console.log(`Using most recent success screenshot: ${mostRecent.file}`);
        return mostRecent.path;
      }
      
      return null;
      
    } catch (error) {
      console.error('Error finding success screenshot:', error);
      return null;
    }
  }

  /**
   * Evaluate comparison results against thresholds
   */
  private evaluateComparisonThresholds(comparison: any): {
    match: boolean;
    status: 'success' | 'partial' | 'mismatch';
    suggestions: string[];
  } {
    const similarity = comparison.similarity;
    const suggestions: string[] = [];
    
    if (similarity > 80) {
      return {
        match: true,
        status: 'success',
        suggestions: ['Screenshot comparison successful - execution matches expected state']
      };
    } else if (similarity >= 60) {
      suggestions.push('Partial match detected - execution may be mostly correct with minor differences');
      suggestions.push('Review the differences to determine if they are acceptable');
      
      if (comparison.differences && comparison.differences.length > 0) {
        const highSeverityDiffs = comparison.differences.filter((d: any) => d.severity === 'high');
        if (highSeverityDiffs.length > 0) {
          suggestions.push('High-severity differences found - manual review recommended');
        }
      }
      
      return {
        match: false,
        status: 'partial',
        suggestions
      };
    } else {
      suggestions.push('Significant mismatch detected - execution state differs substantially from expected');
      suggestions.push('Verify that the automation completed successfully');
      suggestions.push('Check for navigation errors or timing issues');
      
      return {
        match: false,
        status: 'mismatch',
        suggestions
      };
    }
  }

  /**
   * Cleanup resources
   */
  private async cleanup(): Promise<void> {
    try {
      await Promise.all([
        this.magnitudeExecutor?.stop(),
        this.playwrightExecutor?.cleanup()
      ]);
    } catch (error) {
      console.warn('Cleanup error:', error);
    }
  }

  /**
   * Get execution statistics
   */
  getStatistics(): {
    totalExecutions: number;
    successRate: number;
    fallbackRate: number;
    aiUsageRate: number;
  } {
    // This would be implemented with persistent storage in a real system
    return {
      totalExecutions: 0,
      successRate: 0,
      fallbackRate: 0,
      aiUsageRate: 0
    };
  }

  /**
   * Stop current execution
   */
  async stop(): Promise<void> {
    this.emit('execution-stopped');
    await this.cleanup();
  }
}