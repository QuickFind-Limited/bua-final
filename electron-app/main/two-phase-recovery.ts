/**
 * Two-Phase Recovery System for intelligent error handling
 * Phase 1: Navigate to correct page/state
 * Phase 2: Retry original Playwright snippet
 */

import { AutonomousAIExecutor } from './autonomous-ai-executor';
import { PlaywrightExecutor } from './playwright-executor';
import { Page } from 'playwright';

export interface RecoveryContext {
  step: any;
  error: Error;
  variables: Record<string, string>;
  page?: Page;
}

export interface RecoveryResult {
  success: boolean;
  phaseCompleted: 'navigation' | 'action' | 'failed';
  data?: any;
  error?: string;
  recoveryActions?: string[];
}

export class TwoPhaseRecovery {
  private cdpEndpoint: string;
  private debug: boolean;

  constructor(cdpEndpoint?: string, debug = true) {
    this.cdpEndpoint = cdpEndpoint || process.env.CDP_ENDPOINT || 'http://127.0.0.1:9335';
    this.debug = debug;
  }

  /**
   * Main recovery method - handles two-phase recovery
   */
  async recover(context: RecoveryContext): Promise<RecoveryResult> {
    const { step, error, variables, page } = context;
    
    // Analyze the error
    const errorType = this.classifyError(error);
    const isElementMissing = errorType === 'timeout' || errorType === 'selector_not_found';
    
    if (this.debug) {
      console.log(`\n🔧 Two-Phase Recovery Started`);
      console.log(`   Error Type: ${errorType}`);
      console.log(`   Failed Step: ${step.name || 'Unknown'}`);
      console.log(`   Error Message: ${error.message}`);
    }

    // Phase 1: Navigation Recovery (if element is missing)
    if (isElementMissing && step.selectors?.length > 0) {
      const navResult = await this.phaseOneNavigation(context);
      
      if (!navResult.success) {
        return {
          success: false,
          phaseCompleted: 'failed',
          error: navResult.error,
          recoveryActions: navResult.recoveryActions
        };
      }

      // Phase 2: Retry Original Action with Playwright
      if (this.debug) {
        console.log(`\n📍 Phase 2: Retrying original Playwright snippet...`);
        console.log(`   Original snippet: ${step.snippet}`);
        console.log(`   ⚡ IMPORTANT: This MUST execute via Playwright, NOT AI`);
        console.log(`   🎯 Target element should now be visible after navigation`);
      }

      const retryResult = await this.phaseTwoRetry(context);
      
      return {
        ...retryResult,
        recoveryActions: [
          ...(navResult.recoveryActions || []),
          ...(retryResult.recoveryActions || [])
        ]
      };
    }

    // For non-navigation errors, try direct recovery
    return await this.directRecovery(context);
  }

  /**
   * Phase 1: Navigate to correct page/state
   */
  private async phaseOneNavigation(context: RecoveryContext): Promise<RecoveryResult> {
    const { step, variables } = context;
    
    if (this.debug) {
      console.log(`\n📍 Phase 1: Navigation Recovery`);
      console.log(`   Target Element: ${step.selectors?.[0]}`);
    }

    // Build navigation-specific context
    const navigationContext = this.buildNavigationContext(context);
    
    try {
      // Use AI to navigate to the correct page
      // Pass the Playwright page to Magnitude for proper control
      const aiExecutor = new AutonomousAIExecutor(this.cdpEndpoint, {
        maxAttempts: 3,
        debug: this.debug,
        playwrightPage: context.page // Pass the Playwright page
      });

      const result = await aiExecutor.executeAutonomously(navigationContext, variables);
      
      if (result.success) {
        if (this.debug) {
          console.log(`   ✅ Navigation successful!`);
          console.log(`   Actions taken: ${result.allActions?.join(', ')}`);
        }

        // Wait for page to stabilize
        if (context.page) {
          await context.page.waitForTimeout(2000);
        }

        // Verify element now exists
        const elementExists = await this.checkElementExists(
          context.page!, 
          step.selectors[0]
        );

        if (elementExists) {
          return {
            success: true,
            phaseCompleted: 'navigation',
            recoveryActions: result.allActions
          };
        } else {
          return {
            success: false,
            phaseCompleted: 'navigation',
            error: 'Navigation completed but element still not found',
            recoveryActions: result.allActions
          };
        }
      }

      return {
        success: false,
        phaseCompleted: 'failed',
        error: result.error || 'Navigation recovery failed'
      };

    } catch (error) {
      return {
        success: false,
        phaseCompleted: 'failed',
        error: `Navigation recovery error: ${error.message}`
      };
    }
  }

  /**
   * Phase 2: Retry original Playwright snippet
   */
  private async phaseTwoRetry(context: RecoveryContext): Promise<RecoveryResult> {
    const { step, variables, page } = context;
    
    if (!page) {
      return {
        success: false,
        phaseCompleted: 'failed',
        error: 'No page available for retry'
      };
    }

    try {
      // Replace variables in snippet
      let snippetToExecute = step.snippet || '';
      for (const [key, value] of Object.entries(variables)) {
        snippetToExecute = snippetToExecute.replace(
          new RegExp(`{{${key}}}`, 'g'), 
          value
        );
      }

      if (this.debug) {
        console.log(`   Executing: ${snippetToExecute.substring(0, 100)}...`);
      }

      // For clicks on potentially hidden elements, try force click first
      if (snippetToExecute.includes('.click(')) {
        // Try with force click for hidden elements
        const forceClickSnippet = snippetToExecute.replace(/\.click\(/g, '.click({ force: true, ');
        
        if (this.debug) {
          console.log(`   🔧 Trying force click for potentially hidden element...`);
        }

        try {
          const executeForceClick = new Function('page', `
            return (async () => {
              ${forceClickSnippet}
              return { success: true };
            })();
          `);
          
          const result = await executeForceClick(page);
          
          if (this.debug) {
            console.log(`   ✅ Force click succeeded!`);
          }
          
          return {
            success: true,
            phaseCompleted: 'action',
            data: result,
            recoveryActions: ['Executed snippet with force click after navigation']
          };
        } catch (forceError) {
          if (this.debug) {
            console.log(`   ⚠️ Force click also failed, trying regular click...`);
          }
        }
      }

      // Execute the snippet directly with Playwright
      // Create a function context with page available
      const executeSnippet = new Function('page', `
        return (async () => {
          ${snippetToExecute}
          return { success: true };
        })();
      `);

      const result = await executeSnippet(page);

      if (this.debug) {
        console.log(`   ✅ Snippet executed successfully!`);
      }

      return {
        success: true,
        phaseCompleted: 'action',
        data: result,
        recoveryActions: ['Executed original snippet after navigation']
      };

    } catch (error) {
      // If snippet still fails, fall back to AI for the action
      if (this.debug) {
        console.log(`   ⚠️ Snippet still failed: ${error.message}`);
        console.log(`   🤖 Using AI for the action...`);
      }

      return await this.aiActionFallback(context);
    }
  }

  /**
   * Direct recovery for non-navigation errors
   */
  private async directRecovery(context: RecoveryContext): Promise<RecoveryResult> {
    const { step, error, variables } = context;
    
    if (this.debug) {
      console.log(`\n🔧 Direct Recovery (non-navigation error)`);
    }

    // Build full context for AI
    const fullContext = this.buildFullContext(context);
    
    try {
      const aiExecutor = new AutonomousAIExecutor(this.cdpEndpoint, {
        maxAttempts: 5,
        debug: this.debug,
        playwrightPage: context.page // Pass the Playwright page
      });

      const result = await aiExecutor.executeAutonomously(fullContext, variables);
      
      return {
        success: result.success,
        phaseCompleted: result.success ? 'action' : 'failed',
        data: result.finalAction,
        error: result.error,
        recoveryActions: result.allActions
      };

    } catch (error) {
      return {
        success: false,
        phaseCompleted: 'failed',
        error: `Direct recovery failed: ${error.message}`
      };
    }
  }

  /**
   * AI fallback for action execution
   */
  private async aiActionFallback(context: RecoveryContext): Promise<RecoveryResult> {
    const fullContext = this.buildFullContext(context);
    
    try {
      const aiExecutor = new AutonomousAIExecutor(this.cdpEndpoint, {
        maxAttempts: 3,
        debug: this.debug
      });

      const result = await aiExecutor.executeAutonomously(
        fullContext, 
        context.variables
      );
      
      return {
        success: result.success,
        phaseCompleted: result.success ? 'action' : 'failed',
        data: result.finalAction,
        error: result.error,
        recoveryActions: result.allActions
      };

    } catch (error) {
      return {
        success: false,
        phaseCompleted: 'failed',
        error: `AI action fallback failed: ${error.message}`
      };
    }
  }

  /**
   * Build navigation-specific context for Phase 1
   */
  private buildNavigationContext(context: RecoveryContext): any {
    const { step, error, page } = context;
    
    // Check if we're dealing with authentication fields
    const isAuthField = step.selectors?.some(sel => 
      sel.includes('password') || 
      sel.includes('login') || 
      sel.includes('signin') ||
      sel.includes('submit')
    );
    
    // For auth fields, we need different instructions
    if (isAuthField) {
      return {
        step: {
          ...step,
          aiInstruction: 
            `🔐 AUTHENTICATION NAVIGATION PHASE\n\n` +
            `The element "${step.selectors?.[0]}" is not present on the current page.\n` +
            `This appears to be part of an authentication flow.\n\n` +
            `✅ ALLOWED ACTIONS:\n` +
            `✓ Click "Next" or "Continue" buttons to reveal more fields\n` +
            `✓ Navigate through multi-step login processes\n` +
            `✓ Complete prior authentication steps if needed\n\n` +
            `🎯 SUCCESS CRITERIA:\n` +
            `Once the element "${step.selectors?.[0]}" becomes VISIBLE:\n` +
            `1. STOP and let Playwright handle it\n` +
            `2. Do NOT fill the target field itself\n` +
            `3. Only navigate TO it, don't interact WITH it\n\n` +
            `Example: If password field is hidden until after clicking "Next", click Next but don't fill the password.`
        },
        error: {
          message: error.message,
          type: this.classifyError(error)
        },
        attemptedSelectors: step.selectors || [],
        currentPageState: {
          url: page ? page.url() : 'unknown',
          title: page ? page.title() : 'unknown',
          visibleElements: null
        }
      };
    }
    
    // Original strict navigation for non-auth scenarios
    return {
      step: {
        ...step,
        aiInstruction: 
          `🛑 CRITICAL: NAVIGATION PHASE ONLY - STOP BEFORE ACTION!\n\n` +
          `The element "${step.selectors?.[0]}" is not present on the current page.\n` +
          `Your ONLY task is to navigate to where this element would exist.\n\n` +
          `🚫 FORBIDDEN ACTIONS:\n` +
          `❌ DO NOT click on "${step.selectors?.[0]}"\n` +
          `❌ DO NOT fill any form fields\n` +
          `❌ DO NOT enter any text or passwords\n` +
          `❌ DO NOT submit any forms\n` +
          `❌ DO NOT complete the intended action\n\n` +
          `✅ ALLOWED ACTIONS:\n` +
          `✓ Click navigation links (Home, Dashboard, Menu items)\n` +
          `✓ Click Sign In/Login buttons to reach login pages\n` +
          `✓ Navigate through app sections\n` +
          `✓ Open dropdown menus to reveal navigation options\n` +
          `✓ Complete authentication if required to reach the target\n\n` +
          `🎯 SUCCESS CRITERIA:\n` +
          `Once the element "${step.selectors?.[0]}" becomes VISIBLE on the page:\n` +
          `1. STOP IMMEDIATELY\n` +
          `2. Do NOT interact with it\n` +
          `3. Return success\n` +
          `4. Let Playwright handle the actual action\n\n` +
          `Remember: You are ONLY setting up the page state. The actual action will be performed by Playwright in Phase 2.`
      },
      error: {
        message: error.message,
        type: this.classifyError(error)
      },
      attemptedSelectors: step.selectors || [],
      currentPageState: {
        url: page ? page.url() : 'unknown',
        title: page ? page.title() : 'unknown',
        visibleElements: null
      }
    };
  }

  /**
   * Build full context for direct AI execution
   */
  private buildFullContext(context: RecoveryContext): any {
    const { step, error, page } = context;
    
    return {
      step: {
        name: step.name || 'Unknown step',
        snippet: step.snippet,
        aiInstruction: step.ai_instruction || step.aiInstruction,
        selectors: step.selectors || [],
        value: step.value,
        successCriteria: step.successCriteria
      },
      error: {
        message: error.message,
        type: this.classifyError(error)
      },
      attemptedSelectors: step.selectors || [],
      currentPageState: {
        url: page ? page.url() : 'unknown',
        title: page ? page.title() : 'unknown',
        visibleElements: null
      }
    };
  }

  /**
   * Check if an element exists on the page
   */
  private async checkElementExists(page: Page, selector: string): Promise<boolean> {
    try {
      const count = await page.locator(selector).count();
      return count > 0;
    } catch {
      return false;
    }
  }

  /**
   * Classify error type for context
   */
  private classifyError(error: Error): string {
    const message = error.message?.toLowerCase() || '';
    
    if (message.includes('timeout')) return 'timeout';
    if (message.includes('not found') || message.includes('no element')) return 'selector_not_found';
    if (message.includes('waiting for locator')) return 'selector_not_found';
    if (message.includes('navigation')) return 'navigation';
    if (message.includes('network')) return 'network';
    if (message.includes('click')) return 'click_failed';
    if (message.includes('fill') || message.includes('type')) return 'input_failed';
    
    return 'unknown';
  }
}