# Complete Browser Automation Pipeline - Technical Documentation

## System Overview

This is a sophisticated browser automation system built on Electron v30+ with integrated AI capabilities, dual-execution paths (Playwright snippets + AI fallback), and comprehensive recording/replay functionality. The system uses WebContentsView for browser embedding, Chrome DevTools Protocol for automation, and Claude AI models for intelligent task completion.

## Architecture Components

### 1. Electron Application Core

#### Main Process (`main-comprehensive.js`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main-comprehensive.js`

**Key Responsibilities**:
- Electron app initialization with CDP server on dynamic port (9335-9435 range)
- WebContentsView creation and management (replaced BrowserView in Electron v30)
- WebView CDP proxy initialization for isolated browser control
- IPC handler registration for renderer-main communication
- Session management with automatic cleanup on exit

**Critical Functions**:
```javascript
// CDP Server Initialization (line 93)
const CDP_PORT = 9335 + Math.floor(Math.random() * 100); // Random port between 9335-9435
app.commandLine.appendSwitch('remote-debugging-port', String(CDP_PORT));

// WebView Creation (lines 215-230)
const sessionPartition = `session-${Date.now()}`; // Non-persistent session
webView = new WebContentsView({
  webPreferences: {
    preload: path.join(__dirname, 'webview-preload.js'),
    contextIsolation: true,  // Note: true, not false
    nodeIntegration: false,
    sandbox: false,
    partition: sessionPartition,  // Non-persistent (no 'persist:' prefix)
    webSecurity: false,
    webgl: false,
    plugins: false
  }
});
// Line 234: Attach debugger for CDP control
webView.webContents.debugger.attach('1.3');

// WebView CDP Proxy (lines 237-244 in main-comprehensive.js)
const { WebViewCDPProxy } = require('./dist/main/webview-cdp-proxy');
const webViewProxy = new WebViewCDPProxy(webView);
const isolatedCDPUrl = await webViewProxy.startProxy(10000);
// Returns isolated CDP endpoint ws://localhost:10000
```

### 2. Recording System

**Two-Layer Recording Architecture**:
1. **WebView Layer** (webview-preload.js) - Simple action capture
2. **Main Process Layer** (main-comprehensive.js) - Comprehensive recording with network, console, performance data

#### Recording Injection (`webview-preload.js`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\webview-preload.js`

**Injection Method**: Preload script injected into every WebView page load

**Captured Events** (Actual from webview-preload.js):
- `input` - Text field changes with value extraction
- `click` - Mouse clicks with element identification  
- `submit` - Form submissions
- `change` - Select/dropdown changes

**WebView Recording Data Structure** (webview-preload.js):
```javascript
window.__recordingData = {
  actions: [
    {
      type: 'input|click|submit|change',
      timestamp: Date.now(),
      url: window.location.href,
      target: {
        tagName: element.tagName,
        id: element.id || '',
        name: element.name || '',
        type: element.type || '',
        placeholder: element.placeholder || '',
        value: element.value || '',
        className: element.className || ''
      }
    }
  ],
  inputs: {
    // Key-value pairs of input field data
    [fieldId]: {
      value: element.value,
      type: element.type,
      name: element.name,
      id: element.id,
      url: window.location.href
    }
  }
}
```

#### Main Process Recording Structure (`main-comprehensive.js`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main-comprehensive.js` (lines 51-89)

**Comprehensive Recording Data**:
```javascript
let recordingData = {
  actions: [],               // User interactions
  domSnapshots: [],         // DOM state captures
  domMutations: [],         // DOM change tracking
  visibilityChanges: [],    // Element visibility changes
  network: {                // Network activity
    requests: [],
    responses: [],
    failures: [],
    timing: []
  },
  console: {                // Console output
    logs: [],
    errors: [],
    warnings: [],
    info: []
  },
  screenshots: [],          // Visual captures
  viewportStates: [],       // Viewport tracking
  performance: [],          // Performance metrics
  memory: [],               // Memory usage
  startTime: null,
  endTime: null,
  url: null,
  title: null
}
```

**Note**: This comprehensive structure in main-comprehensive.js is for advanced recording features, while the simpler webview-preload.js structure handles basic user interaction capture.

#### Recording Processing Pipeline

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\recording-processor.ts`

**Processing Steps**:
1. Raw recording data collection from WebView
2. Action deduplication and normalization
3. Selector optimization (ID > class > data-attr > XPath)
4. Variable extraction (emails, passwords, dynamic values)
5. Flow pattern recognition
6. Intent specification generation

### 3. Intent Specification System

#### Intent Spec Generator (`intent-spec-generator.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\intent-spec-generator.ts`

**Generation Process**:
```typescript
// Main generation function
async generateIntentSpec(recording: Recording): Promise<IntentSpec> {
  // 1. Parse Playwright recording file (.spec.ts)
  const playwrightSteps = parsePlaywrightRecording(recording);
  
  // 2. Extract variables and parameters
  const params = extractParameters(playwrightSteps);
  
  // 3. Generate dual-path steps
  const steps = playwrightSteps.map(step => ({
    name: generateStepName(step),
    snippet: step.code,                    // Playwright code
    ai_instruction: generateAIInstruction(step), // AI fallback
    prefer: 'snippet',                      // Default preference
    fallback: 'ai',
    selectors: extractSelectors(step),
    value: step.value,
    successCriteria: defineSuccessCriteria(step)
  }));
  
  return { name, url, params, steps };
}
```

#### Enhanced Prompt Generation (`enhanced-intent-spec-prompt.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\enhanced-intent-spec-prompt.ts`

**AI Analysis Features**:
- Complex interaction pattern recognition
- Multi-step flow analysis
- Dynamic variable extraction
- Context-aware instruction generation
- Success criteria definition

### 4. Execution Pipeline

#### Execution Orchestrator (`execution-orchestrator.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\execution-orchestrator.ts`

**Core Architecture**:
```typescript
class ExecutionOrchestrator {
  private playwrightExecutor: PlaywrightExecutor;
  private autonomousExecutor: AutonomousAIExecutor;
  // TwoPhaseRecovery is instantiated within executeStepWithSnippet on failure
  
  async execute(intentSpec: IntentSpec, variables: Record<string, string>) {
    // 1. Connect Playwright to main CDP port
    const cdpPort = process.env.CDP_PORT || '9335';
    await this.playwrightExecutor.initializeWithMainCDP(`http://127.0.0.1:${cdpPort}`);
    
    // 2. Find WebView target among browser contexts
    const webViewPage = await this.findWebViewTarget();
    
    // 3. Execute each step with preference logic
    for (const step of intentSpec.steps) {
      const result = await this.executeStepWithFallback(step, variables);
    }
  }
  
  private async executeStepWithFallback(step, variables) {
    // Preference-based execution (respects step.prefer field)
    const preferSnippet = step.prefer === 'snippet';
    const preferAI = step.prefer === 'ai' || !step.prefer; // Default to AI
    
    if (preferSnippet) {
      // Try snippet first
      try {
        const snippetResult = await this.executeStepWithSnippet(step, variables);
        if (snippetResult.success) return snippetResult;
      } catch (error) {
        // If failed and fallback enabled, try AI
        if (step.fallback === 'ai') {
          return await this.executeStepWithAI(step, variables);
        }
      }
    } else {
      // Try AI first
      try {
        const aiResult = await this.executeStepWithAI(step, variables);
        if (aiResult.success) return aiResult;
      } catch (error) {
        // If failed and fallback enabled, try snippet
        if (step.fallback === 'snippet') {
          return await this.executeStepWithSnippet(step, variables);
        }
      }
    }
  }
  
  private async executeStepWithSnippet(step, variables) {
    try {
      // Execute snippet directly on Playwright page
      // ... snippet execution code ...
    } catch (snippetError) {
      // Two-phase recovery is called HERE when snippet fails
      const recovery = new TwoPhaseRecovery(cdpUrl, true);
      const recoveryResult = await recovery.recover({
        step, error: snippetError, variables, page
      });
      return { success: recoveryResult.success, usedRecovery: true };
    }
  }
}
```

**Execution Flow**:
1. **Connection Phase**: Connects to Electron's main CDP port (9335+)
2. **Target Discovery**: Finds WebView page among browser contexts  
3. **Step Execution**: Preference-based execution order:
   - If `step.prefer === 'snippet'`: Try snippet → On failure, fallback to AI (if enabled)
   - If `step.prefer === 'ai'` or undefined: Try AI → On failure, fallback to snippet (if enabled)
4. **Two-Phase Recovery**: When snippet execution fails:
   - Phase 1: AI navigates to correct page/state (navigation only)
   - Phase 2: Retry original snippet
   - Final fallback: AI completes the action if snippet still fails
5. **Reporting**: Screenshot capture, execution report with success metrics

### 5. Two-Phase Recovery System

#### Recovery Implementation (`two-phase-recovery.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\two-phase-recovery.ts`

**Recovery Strategy**:

```typescript
class TwoPhaseRecovery {
  async recover(context: RecoveryContext): Promise<RecoveryResult> {
    const errorType = this.classifyError(context.error);
    
    if (errorType === 'timeout' || errorType === 'selector_not_found') {
      // Phase 1: Navigation Recovery
      const navResult = await this.phaseOneNavigation(context);
      
      if (navResult.success) {
        // Phase 2: Retry Original Snippet
        const retryResult = await this.phaseTwoRetry(context);
        
        if (!retryResult.success) {
          // Final Fallback: AI completes action
          return await this.aiActionFallback(context);
        }
      }
    }
    
    return await this.directRecovery(context);
  }
  
  private buildNavigationContext(context) {
    // Smart context building for auth flows
    const isAuthField = context.step.selectors?.some(sel => 
      sel.includes('password') || sel.includes('login')
    );
    
    if (isAuthField) {
      // Special handling for multi-step auth
      return {
        aiInstruction: 'Navigate through auth flow, click Next to reveal fields'
      };
    }
    
    // Standard navigation instructions
    return {
      aiInstruction: 'Navigate to element location, DO NOT interact with target'
    };
  }
}
```

**Error Classification**:
- `timeout` - Element not found in time
- `selector_not_found` - Selector doesn't match
- `navigation` - Page navigation issues
- `network` - Network failures
- `click_failed` - Click interaction failed
- `input_failed` - Text input failed

### 6. AI Execution Systems

#### Autonomous AI Executor (`autonomous-ai-executor.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\autonomous-ai-executor.ts`

**Magnitude Integration**:
```typescript
class AutonomousAIExecutor {
  private magnitudeAgent: any;
  private playwrightPage: Page;
  
  constructor(cdpEndpoint: string, options: { playwrightPage?: Page }) {
    this.playwrightPage = options.playwrightPage;
  }
  
  async executeAutonomously(failureContext, variables) {
    // Initialize Magnitude with Playwright page
    this.magnitudeAgent = await this.initMagnitudeAgent();
    
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      const instruction = this.buildGenericInstruction(failureContext, attempt);
      
      try {
        // Execute with Magnitude's act() function
        const result = await this.magnitudeAgent.act(instruction);
        
        // Verify success with multiple methods
        if (await this.verifySuccess(failureContext)) {
          return { success: true, finalAction: result };
        }
      } catch (error) {
        // Continue to next attempt
      }
    }
  }
  
  private async initMagnitudeAgent() {
    const { getMagnitudeAgent } = require('./llm');
    return await getMagnitudeAgent(this.playwrightPage);
  }
}
```

**Dual-Model Architecture**:
- **Primary**: Claude Sonnet 3.5 - Fast execution, vision capabilities
- **Fallback**: Claude Opus 4.1 - Complex reasoning, problem-solving

#### LLM Integration (`llm.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\llm.ts`

**Model Configuration** (lines 142-143 in llm.ts):
```typescript
const OPUS_MODEL = 'claude-opus-4-1-20250805';     // Complex reasoning fallback
const SONNET_MODEL = 'claude-sonnet-4-20250514';   // Primary execution model

async function getMagnitudeAgent(playwrightPage?: Page) {
  const magnitude = require('magnitude-sdk');
  
  if (playwrightPage) {
    // Use existing Playwright page
    return await magnitude.createAgent({
      page: playwrightPage,
      model: MODELS.SONNET_4,
      fallbackModel: MODELS.OPUS_4_1
    });
  } else {
    // Connect via CDP
    return await magnitude.createAgent({
      cdpUrl: process.env.WEBVIEW_CDP_URL,
      model: MODELS.SONNET_4
    });
  }
}
```

### 7. Browser Control Layer

#### Critical: How Playwright and Magnitude Connect to WebView in Electron

**The Challenge**: WebView (WebContentsView) in Electron is an embedded browser that's not directly accessible like a standalone browser. Both Playwright and Magnitude need special connection approaches.

#### Playwright WebView Connection Architecture

**File**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\playwright-executor.ts`

**Method 1: Via Main Electron CDP** (Primary approach - lines 195-246):

```typescript
async initializeWithMainCDP(cdpUrl: string) {
  // Step 1: Connect to Electron's main CDP (NOT WebView directly)
  // Electron exposes ALL browser contexts via port 9335+
  this.browser = await chromium.connectOverCDP('http://127.0.0.1:9335');
  
  // Step 2: Find WebView among all browser contexts
  const contexts = this.browser.contexts();
  for (const context of contexts) {
    const pages = context.pages();
    for (const page of pages) {
      const url = page.url();
      // WebView pages have http/https URLs
      // UI pages have file:// URLs
      if (url.startsWith('http://') || url.startsWith('https://')) {
        this.page = page;  // Found the WebView!
        return;
      }
    }
  }
}
```

**Why This Works**:
1. Electron's `--remote-debugging-port=9335` exposes ALL browser contexts
2. WebView appears as a regular page within these contexts
3. Playwright can control it once found
4. No need for separate WebView CDP connection

**Method 2: Via WebView CDP Proxy** (Fallback - not currently used):
- WebView CDP Proxy creates isolated endpoint at ws://localhost:10000
- Would connect via `chromium.connectOverCDP('http://localhost:10000')`
- Proxy bridges to `webContents.debugger` API
- Limited by Electron's debugger API capabilities

#### Magnitude WebView Connection Architecture

**The Problem**: Magnitude SDK normally creates its own browser connection, which would result in a SEPARATE browser instance.

**The Solution**: Pass Playwright's already-connected page to Magnitude.

**Implementation** (llm.ts lines 278-298):

```typescript
export async function getMagnitudeAgent(cdpEndpoint?: string, playwrightPage?: any) {
  // CRITICAL: Use the Playwright page that's already connected to WebView
  if (playwrightPage) {
    browserConfig = {
      // Pass the existing page's context
      context: playwrightPage.context(),
      // Tell Magnitude to use THIS page, not create a new one
      page: playwrightPage
    };
    // Magnitude now controls the SAME WebView as Playwright
  }
}
```

**Connection Flow**:
1. ExecutionOrchestrator connects Playwright to WebView (via main CDP)
2. Playwright finds and controls the WebView page
3. On AI execution, Playwright's page is passed to Magnitude
4. Magnitude uses the SAME page object, controlling the SAME WebView
5. Both tools manipulate the exact same browser instance

**Why This Architecture is Essential**:
- WebView is embedded in Electron, not a separate process
- Only ONE WebView exists (the one user sees)
- Both tools MUST control this single WebView
- Without this approach, Magnitude would launch/connect to a different browser
  
  async executeAction(action: string, params: any) {
    // Direct page manipulation
    switch(action) {
      case 'click':
        await this.page.click(params.selector, { force: params.force });
        break;
      case 'fill':
        await this.page.fill(params.selector, params.value);
        break;
      case 'goto':
        await this.page.goto(params.url);
        break;
    }
  }
}
```

#### WebView CDP Proxy (`webview-cdp-proxy.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\webview-cdp-proxy.ts`

**Current Status**: Created but NOT actively used - Playwright connects via main CDP instead

**Why It Exists**: Backup approach for isolated WebView control

**Proxy Architecture**:
```typescript
class WebViewCDPProxy {
  private webContents: WebContents;
  private wsServer: WebSocket.Server;
  private httpServer: http.Server;
  private port: number = 10000;
  
  async start() {
    // HTTP server for Playwright's connectOverCDP
    this.httpServer = http.createServer((req, res) => {
      if (req.url === '/json/version') {
        res.end(JSON.stringify({
          webSocketDebuggerUrl: `ws://localhost:${this.port}/devtools/browser/webview`
        }));
      }
    });
    
    // WebSocket server for CDP commands
    this.wsServer = new WebSocket.Server({ port: this.port });
    
    this.wsServer.on('connection', (ws) => {
      // Bridge between WebSocket and webContents.debugger
      ws.on('message', async (message) => {
        const { method, params, id } = JSON.parse(message);
        
        try {
          const result = await this.webContents.debugger.sendCommand(method, params);
          ws.send(JSON.stringify({ id, result }));
        } catch (error) {
          ws.send(JSON.stringify({ id, error }));
        }
      });
    });
  }
}
```

### 8. IPC Communication Layer

#### IPC Handlers (`ipc.ts`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\main\ipc.ts`

**Handler Registry** (main-comprehensive.js):
```typescript
// Flow Execution (line 2420)
ipcMain.handle('run-magnitude-webview', async (event, params) => {
  const { ExecutionOrchestrator } = require('./dist/main/execution-orchestrator');
  const executor = new ExecutionOrchestrator();
  
  // Line 2486: Execute with two-phase recovery
  const result = await executor.execute(params.flowSpec, params.variables);
  return result;
});

// Tab Management
ipcMain.handle('createNewTab', async (event, url) => {
  const tabId = `tab-${Date.now()}`;
  const webview = createWebView(url, tabId);
  return { tabId, webview };
});

// Progress Reporting
ipcMain.on('execution-progress', (event, data) => {
  // Real-time progress updates to UI
  mainWindow.webContents.send('progress-update', data);
});
```

### 9. UI Components

#### Tab Management (`ui/tabbar.js`)

**Location**: `C:\client\bua\cua-clean-final-20250821_124832\electron-app\ui\tabbar.js`

**Key Functions**:
```javascript
// Intent Spec Loading (lines 11-46)
async function loadFullIntentSpec() {
  // Primary spec: 1755985558961 (corrected Zoho flow)
  const paths = [
    './intent-spec-1755985558961.json',
    '../intent-spec-1755985558961.json',
    'intent-spec-1755985558961.json',
    // Fallback specs
    './intent-spec-1756112504684.json',
    '../intent-spec-1756112504684.json',
    './intent-spec-1756111425721.json'
  ];
  
  for (const path of paths) {
    try {
      const response = await fetch(path);
      const spec = await response.json();
      return spec;
    } catch (e) {
      continue;
    }
  }
}

// Test Flow Execution (lines 49-146)
testButton.addEventListener('click', async () => {
  const intentSpec = await loadFullIntentSpec();
  const testValues = {
    LOGIN_ID: 'shane@quickfindai.com',
    PASSWORD: '#QuickFind2024',
    ITEM_NAME: `Test Box ${Math.floor(Math.random() * 10000)}`,
    SELLING_PRICE: '400',
    PURCHASE_PRICE: '300'
  };
  
  // Line 111: IPC call to main process
  window.electronAPI.runMagnitudeWithWebView(intentSpec, testValues);
}
```

### 10. Critical Implementation Details

#### Variable Substitution System

**Implementation** (execution-orchestrator.ts lines 389-396):
```typescript
// Variables are replaced throughout the pipeline using {{VARIABLE}} syntax
let snippetToExecute = step.snippet;
for (const [key, value] of Object.entries(variables)) {
  snippetToExecute = snippetToExecute.replace(
    new RegExp(`{{${key}}}`, 'g'),  // Global replacement
    value
  );
}
```

**Variable Flow**:
1. User provides variables in UI (vars-panel.js)
2. Variables passed via IPC to main process
3. ExecutionOrchestrator replaces {{VARIABLE}} in snippets
4. AI instructions also receive variables for context
5. Two-phase recovery passes variables through all phases

#### Worker Process for Large Prompts (Windows CLI Limitation)

**Implementation** (llm.ts lines 5-118):
```typescript
// Large prompts (>7KB) use file-based approach to avoid Windows CLI limits
if (promptSize > 7000) {
  const tempFile = path.join(os.tmpdir(), `claude-prompt-${Date.now()}.txt`);
  fs.writeFileSync(tempFile, options.prompt);
  messageToSend.promptFile = tempFile;  // Pass file path instead of content
}
```

**Why This Exists**:
- Windows command line has character limits
- Large recording data exceeds these limits
- Solution: Write to temp file, pass file path to worker
- Worker reads from file instead of CLI arguments

#### Multi-Tab Support Architecture

**Current Status**: Single WebView implementation
- One WebView instance active at a time
- Tab UI exists but doesn't create multiple WebViews
- Future enhancement planned for true multi-tab

**Tab Management** (main-comprehensive.js):
```javascript
const tabs = new Map();  // Tab tracking
let activeTabId = 'tab-initial';
```

#### Security Settings Explained

**WebView Configuration** (lines 218-227 main-comprehensive.js):
```javascript
webPreferences: {
  contextIsolation: true,   // Isolates preload from page context (security)
  nodeIntegration: false,   // Prevents page from accessing Node.js
  sandbox: false,           // Allows debugger API access
  webSecurity: false,       // Allows cross-origin requests for automation
  webgl: false,            // Disabled for performance
  plugins: false           // Disabled for security
}
```

**Trade-offs**:
- `webSecurity: false` - Required for automation across domains
- `sandbox: false` - Required for debugger API
- `contextIsolation: true` - Maintains security boundary

#### Session Management

**Non-Persistent Sessions** (line 223 main-comprehensive.js):
```javascript
const sessionPartition = `session-${Date.now()}`;  // Unique per session
// No 'persist:' prefix = temporary session
```

**Benefits**:
- Clean state for each test run
- No cookie/cache persistence
- Automatic cleanup on app exit
- Prevents authentication persistence issues

#### Force Click for Hidden Elements

**Implementation** (two-phase-recovery.ts lines 188-221):
```typescript
// When elements are found but not visible (e.g., dropdown menus)
if (snippetToExecute.includes('.click(')) {
  const forceClickSnippet = snippetToExecute.replace(
    /\.click\(/g, 
    '.click({ force: true, '  // Force click bypasses visibility checks
  );
  await executeForceClick(page);
}
```

**Use Cases**:
- Dropdown menu items that are present but hidden
- Elements behind overlays
- Elements with display:none that are interactive

#### Multi-Step Authentication Handling

**Challenge**: Zoho uses two-page login (email → Next → password)

**Solution** (two-phase-recovery.ts lines 337-376):
```typescript
// Detect authentication fields
const isAuthField = step.selectors?.some(sel => 
  sel.includes('password') || sel.includes('login')
);

if (isAuthField) {
  // Special instructions for multi-step auth
  aiInstruction: 'Click Next/Continue to reveal more fields'
}
```

**Flow**:
1. Email field snippet executes
2. Password field snippet fails (not visible)
3. Recovery detects auth scenario
4. AI clicks "Next" to reveal password field
5. Password snippet retries successfully

#### Progress Reporting System

**IPC Events** (main-comprehensive.js line 2480):
```javascript
executor.on('step-progress', (progress) => {
  event.sender.send('flow-progress', progress);
});
```

**Progress Structure**:
```typescript
{
  stepIndex: number,
  totalSteps: number,
  stepName: string,
  status: 'started' | 'completed' | 'failed',
  pathUsed: 'snippet' | 'ai',
  duration: number
}
```

#### Fallback Selector Arrays

**Intent Spec Structure**:
```json
{
  "selectors": [
    "#login_id",           // Primary selector
    "[name='LOGIN_ID']",   // Fallback by name
    "[type='email']",      // Fallback by type
    ".email-input"         // Fallback by class
  ]
}
```

**Usage**:
- Selectors tried in order until one matches
- Provides resilience against DOM changes
- AI receives all selectors for context

#### Screenshot Comparison (Not Currently Active)

**Planned Implementation**:
```typescript
// execution-orchestrator.ts
async compareScreenshots(current: Buffer, expected: Buffer): Promise<number> {
  // Pixel-by-pixel comparison
  // Returns similarity score 0-1
}
```

**Status**: Infrastructure exists but comparison not actively used

#### Debug Mode and Logging

**Control** (Throughout codebase):
```typescript
private debug: boolean = options.debug || false;

if (this.debug) {
  console.log('🔧 Detailed debug information');
}
```

**Debug Output Includes**:
- CDP connection details
- Step-by-step execution flow
- AI instructions sent
- Recovery phases
- Selector attempts
- Error details

#### Error Classification System

**Implementation** (two-phase-recovery.ts lines 372-384):
```typescript
private classifyError(error: Error): string {
  const message = error.message?.toLowerCase() || '';
  
  if (message.includes('timeout')) return 'timeout';
  if (message.includes('not found')) return 'selector_not_found';
  if (message.includes('waiting for locator')) return 'selector_not_found';
  if (message.includes('navigation')) return 'navigation';
  if (message.includes('network')) return 'network';
  if (message.includes('click')) return 'click_failed';
  if (message.includes('fill')) return 'input_failed';
  
  return 'unknown';
}
```

**Error-Specific Recovery**:
- `timeout/selector_not_found` → Two-phase recovery
- `navigation` → Wait and retry
- `network` → Retry with backoff
- Others → Direct AI fallback

#### Success Verification Methods

**Multi-Modal Verification** (autonomous-ai-executor.ts):
1. **Element Presence**: Check if target element exists
2. **URL Change**: Verify navigation occurred
3. **Content Change**: Check for expected text/elements
4. **AI Vision**: Use AI to verify visual success
5. **Error Absence**: No error messages visible

#### Cleanup and Resource Management

**Automatic Cleanup** (execution-orchestrator.ts):
```typescript
finally {
  await this.cleanup();
}

private async cleanup() {
  // Close browser if not via CDP
  if (!this.isConnectedViaCDP && this.browser) {
    await this.browser.close();
  }
  // Kill worker processes
  if (workerProcess) {
    workerProcess.kill();
  }
  // Clear temp files
  // Release memory
}
```

**App Exit Cleanup** (main-comprehensive.js):
```javascript
app.on('window-all-closed', () => {
  // Clean up CDP proxy
  if (webViewProxy) webViewProxy.stop();
  // Clear session data
  // Kill processes
  app.quit();
});
```

### 11. Data Flow Pipelines

#### Recording → Intent Spec Pipeline

```
1. User Interaction (WebView)
   ↓
2. webview-preload.js captures events
   ↓
3. Recording data accumulated in window.__recordingData
   ↓
4. IPC message to main process
   ↓
5. Recording saved to file system
   ↓
6. Intent Spec Generator processes recording
   ↓
7. AI analysis via Claude Code SDK
   ↓
8. Enhanced prompt generation
   ↓
9. Intent Spec JSON output
```

#### Execution Pipeline (Complete Flow)

```
1. User clicks "Test Zoho Flow" button (ui/tabbar.js line 49)
   ↓
2. tabbar.js loads intent-spec-1755985558961.json
   ↓
3. IPC call: window.electronAPI.runMagnitudeWithWebView(spec, variables)
   ↓
4. Preload exposes: ipcRenderer.invoke('run-magnitude-webview', params)
   ↓
5. Main process handler (main-comprehensive.js line 2420)
   ↓
6. Creates ExecutionOrchestrator instance
   ↓
7. executor.execute(params.flowSpec, params.variables) (line 2486)
   ↓
8. Orchestrator connects Playwright to main CDP (port 9335+)
   ↓
9. Finds WebView page among browser contexts
   ↓
10. For each step in intent spec:
    a. Check step.prefer field ('snippet' or 'ai')
    b. Execute with preferred method
    c. On snippet failure: Two-phase recovery (line 453-493)
       - Phase 1: AI navigates to correct state
       - Phase 2: Retry original snippet
       - Final fallback: AI completes action
    d. On AI failure with snippet fallback: Try snippet
   ↓
11. Generate execution report with metrics
   ↓
12. Return results via IPC to renderer
```

#### CDP Connection Architecture

```
Electron Main Process
├── CDP Server (Port 9335-9435)
│   ├── Main Browser Context
│   └── WebView Context
│       └── Target Pages
│
├── WebContentsView (WebView)
│   ├── webContents.debugger API
│   └── Preload Script Injection
│
└── WebView CDP Proxy (Port 10000+)
    ├── HTTP Server (/json/version, /json/list)
    ├── WebSocket Server (CDP commands)
    └── Bridge to webContents.debugger
```

### 11. Configuration and Environment

#### Environment Variables
```
CDP_PORT=9335-9435         # Main CDP port (random in range)
WEBVIEW_CDP_URL=ws://localhost:10000  # WebView proxy (fixed)
ANTHROPIC_API_KEY=xxx      # Claude AI API key (required)
DEBUG=true                 # Debug logging
```

**Note**: CDP_PORT is dynamically assigned as `9335 + Math.floor(Math.random() * 100)` to avoid port conflicts

#### Build Configuration (`tsconfig.json`)
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020", "DOM"],
    "outDir": "./dist",
    "rootDir": "./",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["main/**/*", "cli/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### 12. Critical Integration Points

#### Magnitude SDK Integration with Playwright Page Patch

**CRITICAL PATCH**: Magnitude was patched to accept an existing Playwright page instead of creating its own browser connection. This ensures both Playwright and Magnitude control the SAME WebView.

**Implementation** (llm.ts lines 278-298):
```typescript
export async function getMagnitudeAgent(cdpEndpoint?: string, playwrightPage?: any) {
  // OPTION 1: If we have a Playwright page, use it directly
  if (playwrightPage) {
    console.log('🎯 Using provided Playwright page for Magnitude');
    browserConfig = {
      // Pass the existing Playwright page's browser context
      context: playwrightPage.context(),
      // Tell Magnitude to use the existing page instead of creating a new one
      page: playwrightPage
    };
  }
  // OPTION 2: CDP endpoint connection (fallback)
}
```

**Usage in AutonomousAIExecutor** (lines 80-81):
```typescript
if (this.playwrightPage) {
  this.magnitudeAgent = await getMagnitudeAgent(undefined, this.playwrightPage);
}
```

**Usage in TwoPhaseRecovery** (lines 104-108):
```typescript
const aiExecutor = new AutonomousAIExecutor(this.cdpEndpoint, {
  maxAttempts: 3,
  debug: this.debug,
  playwrightPage: context.page // Pass the Playwright page
});
```

This patch is **ESSENTIAL** for the two-phase recovery system to work correctly, ensuring both tools manipulate the same browser instance.

**Why This Patch is Critical**:
1. Without it, Magnitude would try to create its own browser connection
2. This would result in two different browser instances (Playwright's and Magnitude's)
3. Actions performed by one tool wouldn't be visible to the other
4. The WebView being controlled by the user would not be affected by Magnitude

**Flow**: ExecutionOrchestrator → PlaywrightExecutor.page → TwoPhaseRecovery → AutonomousAIExecutor → getMagnitudeAgent(page)

#### Claude Code SDK Integration
- Worker process for large prompts
- File-based prompt handling (Windows CLI limitation)
- Advanced recording analysis
- Intent Spec generation
- Context-aware instruction creation

#### Playwright Integration
- CDP-based connection to existing browser
- Target discovery in browser contexts
- Direct WebView manipulation
- Force click for hidden elements
- Screenshot and state extraction

### 13. Error Handling and Recovery

#### Error Types and Handlers
```typescript
// Timeout errors - Element not appearing
if (error.message.includes('Timeout')) {
  // Two-phase recovery: Navigate then retry
}

// Selector errors - Element not found
if (error.message.includes('no element')) {
  // AI fallback with alternative selectors
}

// Navigation errors - Page changes
if (error.message.includes('Navigation')) {
  // Wait for stability then retry
}

// Authentication errors - Multi-step login
if (isAuthenticationFlow) {
  // Special handling for step-by-step auth
}
```

### 14. Success Validation

#### Multi-Modal Verification
```typescript
async verifySuccess(context) {
  // 1. Element presence check
  const elementExists = await page.$(context.selector);
  
  // 2. Screenshot comparison
  const screenshot = await page.screenshot();
  const similarity = await compareScreenshots(screenshot, context.expectedScreenshot);
  
  // 3. URL verification
  const currentUrl = page.url();
  const urlMatches = currentUrl.includes(context.expectedUrl);
  
  // 4. AI vision verification (if needed)
  if (context.requiresVisionCheck) {
    const result = await magnitudeAgent.verify(context.successCriteria);
  }
  
  return elementExists && similarity > 0.9 && urlMatches;
}
```

### 15. Performance Optimizations

- **CDP Connection Pooling**: Reuses existing connections
- **Lazy Loading**: Components loaded on-demand
- **Parallel Execution**: Multiple steps when independent
- **Caching**: Intent Specs and recordings cached
- **Cleanup**: Automatic resource cleanup on exit

## Critical Architecture: WebView Connection Strategy

### The WebView Control Challenge

Electron's WebView (WebContentsView) is an embedded browser that requires special handling:
- It's not a separate browser process
- It's embedded within the Electron app
- Traditional browser automation tools can't connect directly

### Solution: Main CDP Discovery

**Primary Approach** (Currently Used):
1. Electron starts with `--remote-debugging-port=9335+`
2. This exposes ALL browser contexts (including WebView)
3. Playwright connects to main CDP: `chromium.connectOverCDP('http://127.0.0.1:9335')`
4. Playwright searches contexts to find WebView page (has http/https URL)
5. Playwright controls WebView through this discovered page

**Key Insight**: WebView appears as a regular page in Electron's CDP contexts

### Magnitude Integration

**Challenge**: Magnitude normally creates its own browser connection

**Solution**: Pass Playwright's page to Magnitude
```javascript
// Instead of Magnitude creating a browser:
magnitude.connect(cdpUrl)  // ❌ Would create separate browser

// We pass Playwright's page:
getMagnitudeAgent(undefined, playwrightPage)  // ✅ Uses same WebView
```

**Result**: Both tools control the SAME WebView the user sees

## Operational Requirements

### API Key Management

**Anthropic API Key** (Required):
```javascript
// Checked at startup (main-comprehensive.js line 8)
if (process.env.ANTHROPIC_API_KEY) {
  console.log('ANTHROPIC_API_KEY loaded successfully');
}

// Fallback to .env file (line 2476)
if (!process.env.ANTHROPIC_API_KEY) {
  require('dotenv').config();
}
```

**Setting the API Key**:
- Environment variable: `set ANTHROPIC_API_KEY=sk-ant-...` (Windows)
- Or create `.env` file with: `ANTHROPIC_API_KEY=sk-ant-...`

### Timeout Configurations

**Default Timeouts**:
- Playwright actions: 30 seconds (configurable)
- AI execution: 60 seconds per attempt
- Worker process: 120 seconds
- CDP connection: 5 seconds

### Retry Logic

**AI Execution** (autonomous-ai-executor.ts):
- Max attempts: 5 (configurable)
- No exponential backoff (immediate retry)
- Context accumulation between attempts

**Two-Phase Recovery**:
- Phase 1: 3 attempts for navigation
- Phase 2: 1 attempt for snippet retry
- Final fallback: AI completion

### Intent Spec Naming Convention

**Format**: `intent-spec-{timestamp}.json`
- Timestamp: `Date.now()` (milliseconds since epoch)
- Example: `intent-spec-1755985558961.json`
- Purpose: Unique identification, chronological ordering

## Complete System Flow

1. **Application Start**: Electron app launches with CDP server
2. **WebView Creation**: WebContentsView with preload script
3. **Recording**: User interactions captured via injection
4. **Intent Generation**: AI analyzes recording, creates dual-path spec
5. **Execution**: Orchestrator runs steps with intelligent fallback
6. **Recovery**: Two-phase system handles failures
7. **Validation**: Multi-modal success verification
8. **Reporting**: Detailed execution reports with screenshots

This architecture provides a robust, AI-enhanced browser automation system with multiple fallback mechanisms, comprehensive error recovery, and detailed execution tracking.