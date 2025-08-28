const fs = require('fs');
const path = require('path');

// Since llm.ts is TypeScript, we'll need to test via the API
// Let's simulate what the app does when analyzing a recording

async function testEnhancedPrompt() {
  try {
    // Load the latest Zoho recording
    const recording = JSON.parse(fs.readFileSync('recording-1756111399203.json', 'utf8'));
    
    console.log('=== RECORDING SUMMARY ===');
    console.log(`Actions captured: ${recording.actions?.length || 0}`);
    console.log(`URL: ${recording.url}`);
    
    // Check what inputs were captured
    if (recording.actions) {
      const inputActions = recording.actions.filter(a => a.type === 'input');
      console.log(`\n=== INPUT FIELDS IN RECORDING ===`);
      inputActions.forEach(action => {
        const field = action.target;
        console.log(`Field ID: ${field.id || field.name || 'unknown'}`);
        console.log(`  Value: ${action.value || field.value}`);
        console.log(`  Type: ${field.type}`);
        console.log(`  Placeholder: ${field.placeholder || 'none'}`);
        console.log(`  Dynamic ID: ${field.id?.match(/^[a-f0-9]{8,}$/) ? 'YES' : 'NO'}`);
        console.log('---');
      });
    }
    
    // Check captured inputs
    if (recording.capturedInputs) {
      console.log(`\n=== CAPTURED INPUTS ===`);
      Object.entries(recording.capturedInputs).forEach(([field, data]) => {
        console.log(`Field: ${field}`);
        console.log(`  Value: ${data.value}`);
        console.log(`  Type: ${data.type}`);
        console.log(`  URL: ${data.url}`);
        console.log('---');
      });
    }
    
    // To actually test the prompt, we need to call the API endpoint
    // that triggers Intent Spec generation
    console.log('\n=== TESTING PROMPT ===');
    console.log('The enhanced prompt will now:');
    console.log('1. Detect dynamic field IDs (like a79a2b315)');
    console.log('2. Analyze context from URLs, values, and page purpose');
    console.log('3. Generate semantic variable names like:');
    console.log('   - ITEM_NAME (instead of field_a79a2b315)');
    console.log('   - SELL_PRICE (instead of generic PRICE)');
    console.log('   - INITIAL_STOCK_QUANTITY (instead of generic QUANTITY)');
    console.log('   - SKU, UNIT_TYPE, etc.');
    
    // Check if we have the Intent Spec that was generated
    const intentSpecFiles = fs.readdirSync('.').filter(f => f.startsWith('intent-spec-') && f.endsWith('.json'));
    const latestIntentSpec = intentSpecFiles.sort().pop();
    
    if (latestIntentSpec) {
      console.log(`\n=== LATEST INTENT SPEC: ${latestIntentSpec} ===`);
      const intentSpec = JSON.parse(fs.readFileSync(latestIntentSpec, 'utf8'));
      
      if (intentSpec.params) {
        console.log('Variables extracted:');
        intentSpec.params.forEach(param => {
          console.log(`  - ${param}`);
        });
        
        // Check if we got semantic names
        const hasSemanticNames = intentSpec.params.some(p => 
          ['ITEM_NAME', 'SKU', 'SELL_PRICE', 'COST_PRICE', 'INITIAL_STOCK', 'UNIT_TYPE'].includes(p)
        );
        
        if (hasSemanticNames) {
          console.log('\n✅ SUCCESS: Semantic variable names detected!');
        } else {
          console.log('\n⚠️  WARNING: No semantic Zoho field names found. Prompt may need more enhancement.');
        }
      }
    }
    
  } catch (error) {
    console.error('Error:', error);
  }
}

testEnhancedPrompt();