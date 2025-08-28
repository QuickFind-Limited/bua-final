#!/usr/bin/env node

/**
 * Debug script to analyze Zoho authentication flow issues
 * Tests actual network behavior and authentication state
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;

async function debugAuthenticationFlow() {
  console.log('🔍 Debugging Zoho Authentication Flow');
  console.log('=====================================\n');
  
  let browser = null;
  let context = null;
  let page = null;
  
  try {
    // Launch browser with network logging
    browser = await chromium.launch({
      headless: false,
      args: ['--disable-blink-features=AutomationControlled']
    });
    
    context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    });
    
    page = await context.newPage();
    
    // Monitor network requests
    const networkLogs = [];
    page.on('request', request => {
      networkLogs.push({
        type: 'request',
        url: request.url(),
        method: request.method(),
        timestamp: Date.now()
      });
    });
    
    page.on('response', response => {
      networkLogs.push({
        type: 'response',
        url: response.url(),
        status: response.status(),
        timestamp: Date.now()
      });
    });
    
    console.log('🌐 Navigating to Zoho sign-in page...');
    await page.goto('https://accounts.zoho.com/signin?servicename=ZohoInventory&signupurl=https://www.zoho.com/us/inventory/signup/index.html');
    await page.waitForLoadState('networkidle');
    
    // Take initial screenshot
    await page.screenshot({ path: `debug-auth-1-initial-${Date.now()}.png`, fullPage: true });
    console.log('📸 Initial page screenshot taken');
    
    // Wait for login field
    console.log('⏳ Waiting for login field...');
    await page.waitForSelector('#login_id', { timeout: 10000 });
    
    // Enter credentials
    console.log('📝 Entering email address...');
    await page.fill('#login_id', 'shane@source.shop');
    await page.waitForTimeout(1000);
    
    // Take screenshot after email entry
    await page.screenshot({ path: `debug-auth-2-email-entered-${Date.now()}.png` });
    
    // Enter password
    console.log('🔐 Entering password...');
    await page.fill('#password', '#QuickFind');
    await page.waitForTimeout(1000);
    
    // Take screenshot before button click
    await page.screenshot({ path: `debug-auth-3-before-click-${Date.now()}.png` });
    
    // Clear network logs before click
    networkLogs.length = 0;
    
    console.log('🖱️ Clicking Sign In button...');
    
    // Click and monitor what happens
    const clickPromise = page.click('#nextbtn');
    
    // Wait for either success or error
    const resultPromise = Promise.race([
      // Success case - redirect to inventory
      page.waitForURL(/inventory\.zoho\.com/, { timeout: 15000 }).then(() => 'success'),
      // Error case - stay on login page with error message
      page.waitForSelector('.error-msg, .alert-error, [class*="error"]', { timeout: 5000 }).then(() => 'error'),
      // Loading case - button becomes disabled or spinner appears
      page.waitForSelector('#nextbtn:disabled, .loading, [class*="loading"]', { timeout: 3000 }).then(() => 'loading'),
      // Timeout case
      new Promise(resolve => setTimeout(() => resolve('timeout'), 20000))
    ]);
    
    await clickPromise;
    console.log('✅ Button clicked successfully');
    
    // Take screenshot immediately after click
    await page.screenshot({ path: `debug-auth-4-after-click-${Date.now()}.png` });
    
    const result = await resultPromise;
    console.log(`📊 Authentication result: ${result}`);
    
    // Wait a bit more and take final screenshot
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `debug-auth-5-final-${Date.now()}.png`, fullPage: true });
    
    // Check final state
    const finalUrl = page.url();
    console.log(`🔗 Final URL: ${finalUrl}`);
    
    // Check for error messages
    const errorMessages = await page.locator('.error-msg, .alert-error, [class*="error"]').allTextContents();
    if (errorMessages.length > 0) {
      console.log('❌ Error messages found:');
      errorMessages.forEach(msg => console.log(`   "${msg}"`));
    }
    
    // Check for success indicators
    const successIndicators = await page.locator('.user-menu, #logout-btn, [data-test="user-menu"]').count();
    if (successIndicators > 0) {
      console.log('✅ Success indicators found');
    }
    
    // Save network log
    await fs.writeFile(
      `debug-auth-network-${Date.now()}.json`, 
      JSON.stringify(networkLogs, null, 2)
    );
    
    console.log('\n📋 Debug Summary:');
    console.log(`   Result: ${result}`);
    console.log(`   Final URL: ${finalUrl}`);
    console.log(`   Network requests: ${networkLogs.length}`);
    console.log(`   Error messages: ${errorMessages.length}`);
    console.log(`   Success indicators: ${successIndicators}`);
    
    // Analyze network activity
    const authRequests = networkLogs.filter(log => 
      log.url.includes('signin') || 
      log.url.includes('auth') || 
      log.url.includes('login')
    );
    
    if (authRequests.length > 0) {
      console.log('\n🌐 Authentication-related requests:');
      authRequests.forEach(req => {
        console.log(`   ${req.type}: ${req.status || req.method} ${req.url}`);
      });
    }
    
    return {
      result,
      finalUrl,
      errorMessages,
      successIndicators,
      networkActivity: networkLogs.length
    };
    
  } catch (error) {
    console.error('❌ Debug failed:', error.message);
    
    if (page) {
      await page.screenshot({ path: `debug-auth-error-${Date.now()}.png` });
      console.log('📸 Error screenshot taken');
    }
    
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Run the debug
if (require.main === module) {
  debugAuthenticationFlow().then(result => {
    console.log('\n🎉 Debug completed successfully!');
    console.log('Check the generated screenshots and network log for details.');
  }).catch(error => {
    console.error('\n💥 Debug failed:', error.message);
    process.exit(1);
  });
}

module.exports = { debugAuthenticationFlow };