/**
 * Test using the ACTUAL LATEST intent spec generation
 * Uses analyzeRecording from llm.ts - the same function the running app uses
 */

const fs = require('fs').promises;
const path = require('path');

async function testLatestIntentGeneration() {
  console.log('🧪 Testing LATEST Intent Spec Generation');
  console.log('=======================================\n');
  
  try {
    // Load your recording
    const recordingFile = 'recording-1756343898875.json';
    const recordingData = JSON.parse(await fs.readFile(recordingFile, 'utf8'));
    
    console.log('📁 Recording loaded:');
    console.log(`   File: ${recordingFile}`);
    console.log(`   Actions: ${recordingData.actions?.length || 0}`);
    console.log(`   URL: ${recordingData.url}`);
    console.log(`   Duration: ${recordingData.duration}ms\n`);
    
    // Use the ACTUAL analyzeRecording function from the running app
    console.log('🤖 Using ACTUAL analyzeRecording from llm.ts...');
    const { analyzeRecording } = require('./dist/main/llm');
    
    const intentSpec = await analyzeRecording(recordingData);
    
    console.log('\n✅ Intent Spec Generated Successfully!');
    console.log('=====================================');
    console.log('📋 Name:', intentSpec.name);
    console.log('🌐 URL:', intentSpec.url || intentSpec.startUrl);
    console.log('📝 Steps:', intentSpec.steps?.length || 0);
    console.log('🔧 Parameters:', intentSpec.params?.length || 0);
    
    if (intentSpec.params && intentSpec.params.length > 0) {
      console.log('   Parameters found:', intentSpec.params);
    }
    
    if (intentSpec.steps && intentSpec.steps.length > 0) {
      console.log('\n📋 Steps Summary:');
      intentSpec.steps.forEach((step, i) => {
        console.log(`   ${i + 1}. ${step.name || step.action}`);
        console.log(`      Preference: ${step.prefer || 'not specified'}`);
        console.log(`      Snippet: ${step.snippet?.substring(0, 60) || 'not provided'}...`);
      });
    }
    
    // Save the result
    const outputFile = `latest-intent-spec-${Date.now()}.json`;
    await fs.writeFile(outputFile, JSON.stringify(intentSpec, null, 2));
    console.log(`\n💾 Saved to: ${outputFile}`);
    
    return intentSpec;
    
  } catch (error) {
    console.error('❌ Latest intent generation failed:', error.message);
    
    if (error.message.includes('prompt is too long')) {
      console.log('\n💡 The recording is too large for AI analysis.');
      console.log('   This explains why the app falls back to hardcoded generation.');
    }
    
    throw error;
  }
}

// Run the test
if (require.main === module) {
  testLatestIntentGeneration().catch(error => {
    console.error('\n💥 Test failed:', error.message);
    process.exit(1);
  });
}

module.exports = { testLatestIntentGeneration };