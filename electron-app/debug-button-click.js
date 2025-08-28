/**
 * Debug Button Click Issue
 * 
 * Investigates why the Playwright snippet click failed on step 4
 */

const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

require('dotenv').config();

class ButtonClickDebugger {
  constructor() {
    this.chromiumProcess = null;
    this.cdpPort = 9877;
    this.cdpUrl = `http://127.0.0.1:${this.cdpPort}`;
    this.browser = null;
    this.page = null;
  }

  async setup() {
    console.log('🔍 DEBUG: Button Click Investigation\n');
    
    // Launch Chromium
    const chromiumPath = require('playwright').chromium.executablePath();
    const chromiumArgs = [
      `--remote-debugging-port=${this.cdpPort}`,
      '--start-maximized',
      '--window-size=1920,1080',
      '--user-data-dir=' + path.join(process.cwd(), 'debug-chrome-profile'),
      'about:blank'
    ];

    this.chromiumProcess = spawn(chromiumPath, chromiumArgs, {
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    // Wait for CDP
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Connect Playwright
    this.browser = await chromium.connectOverCDP(this.cdpUrl);
    const context = this.browser.contexts()[0];
    this.page = context.pages()[0] || await context.newPage();
    
    console.log('✅ Debug setup complete');
  }

  async reproduceIssue() {
    console.log('\n🎯 REPRODUCING: Snippet click failure\n');
    
    try {
      // Step 1: Navigate
      console.log('1. Navigating to Zoho login...');
      await this.page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html');
      await this.page.waitForLoadState('domcontentloaded');
      console.log('   ✅ Navigation complete');
      
      // Step 2: Fill email
      console.log('2. Filling email field...');
      await this.page.fill('#login_id', 'shane@source.shop');
      console.log('   ✅ Email filled');
      
      // Step 3: Fill password  
      console.log('3. Filling password field...');
      await this.page.fill('#password', '#QuickFind');
      console.log('   ✅ Password filled');
      
      // Step 4: Debug button state before clicking
      console.log('4. ANALYZING BUTTON STATE...');
      
      const buttonAnalysis = await this.page.evaluate(() => {
        // Check all potential button selectors
        const selectors = [
          '#nextbtn',
          '[type="submit"]', 
          'button:has-text("Next")',
          'button:has-text("Sign in")',
          'button',
          '.btn',
          '[role="button"]'
        ];
        
        const results = {};
        
        selectors.forEach(selector => {
          try {
            const elements = document.querySelectorAll(selector);
            results[selector] = {
              count: elements.length,
              elements: Array.from(elements).map(el => ({
                tagName: el.tagName,
                id: el.id,
                className: el.className,
                textContent: el.textContent?.trim(),
                type: el.type,
                disabled: el.disabled,
                visible: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden',
                clickable: !el.disabled && getComputedStyle(el).pointerEvents !== 'none'
              }))
            };
          } catch (error) {
            results[selector] = { error: error.message };
          }
        });
        
        return results;
      });
      
      console.log('   📊 BUTTON ANALYSIS:');
      Object.entries(buttonAnalysis).forEach(([selector, info]) => {
        if (info.error) {
          console.log(`     ${selector}: ERROR - ${info.error}`);
        } else if (info.count === 0) {
          console.log(`     ${selector}: ❌ Not found`);
        } else {
          console.log(`     ${selector}: ✅ Found ${info.count} element(s)`);
          info.elements.forEach((el, i) => {
            console.log(`       ${i + 1}. <${el.tagName}> id="${el.id}" class="${el.className}"`);
            console.log(`          Text: "${el.textContent}"`);
            console.log(`          Type: ${el.type}, Disabled: ${el.disabled}, Visible: ${el.visible}, Clickable: ${el.clickable}`);
          });
        }
      });
      
      // Try the exact snippet selector
      console.log('\n5. TESTING SNIPPET SELECTOR...');
      const snippetSelector = '#nextbtn, [type="submit"], button:has-text("Next"), button:has-text("Sign in")';
      console.log(`   Selector: ${snippetSelector}`);
      
      try {
        // Test if selector matches anything
        const matchCount = await this.page.locator(snippetSelector).count();
        console.log(`   ✅ Selector matches ${matchCount} element(s)`);
        
        if (matchCount > 0) {
          // Get info about matched elements
          const matchedElements = await this.page.locator(snippetSelector).all();
          for (let i = 0; i < matchedElements.length; i++) {
            const el = matchedElements[i];
            const text = await el.textContent();
            const isVisible = await el.isVisible();
            const isEnabled = await el.isEnabled();
            
            console.log(`     Element ${i + 1}: Text="${text}", Visible=${isVisible}, Enabled=${isEnabled}`);
          }
          
          // Try to click
          console.log('   🖱️  Attempting click...');
          await this.page.click(snippetSelector, { timeout: 5000 });
          console.log('   ✅ Click successful!');
          
          // Wait and check result
          await new Promise(resolve => setTimeout(resolve, 3000));
          const newUrl = this.page.url();
          console.log(`   📍 New URL: ${newUrl}`);
          
          if (newUrl !== this.page.url()) {
            console.log('   ✅ Navigation occurred - click worked!');
          } else {
            console.log('   ❌ No navigation - click may have failed');
          }
          
        } else {
          console.log('   ❌ No elements match the selector');
        }
        
      } catch (clickError) {
        console.log(`   ❌ Click failed: ${clickError.message}`);
        
        // Try alternative approaches
        console.log('\n6. TRYING ALTERNATIVE CLICK METHODS...');
        
        // Method 1: Try individual selectors
        const individualSelectors = ['#nextbtn', '[type="submit"]', 'button'];
        for (const selector of individualSelectors) {
          try {
            const count = await this.page.locator(selector).count();
            if (count > 0) {
              console.log(`   Trying ${selector}...`);
              await this.page.click(selector, { timeout: 2000 });
              console.log(`   ✅ ${selector} click worked!`);
              break;
            }
          } catch (error) {
            console.log(`   ❌ ${selector} failed: ${error.message}`);
          }
        }
        
        // Method 2: Force click
        try {
          console.log('   Trying force click...');
          await this.page.click('button', { force: true, timeout: 2000 });
          console.log('   ✅ Force click worked!');
        } catch (error) {
          console.log(`   ❌ Force click failed: ${error.message}`);
        }
      }
      
    } catch (error) {
      console.error('❌ Debug failed:', error.message);
    }
  }

  async cleanup() {
    console.log('\n🧹 Cleaning up...');
    if (this.browser) await this.browser.close();
    if (this.chromiumProcess) this.chromiumProcess.kill();
  }

  async run() {
    try {
      await this.setup();
      await this.reproduceIssue();
    } catch (error) {
      console.error('❌ Debug run failed:', error.message);
    } finally {
      await this.cleanup();
    }
  }
}

// Run debug
if (require.main === module) {
  const debugTester = new ButtonClickDebugger();
  debugTester.run().catch(console.error);
}

module.exports = { ButtonClickDebugger };