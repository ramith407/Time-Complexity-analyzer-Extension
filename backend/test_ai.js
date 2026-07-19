/**
 * test_ai.js — Quick smoke test for the LangChain + Gemini pipeline.
 * Run: node test_ai.js
 */

require('dotenv').config();
const { generateAiExplanation } = require('./ai');

const code = `for (let i = 0; i < n; i++) {
  for (let j = 0; j < n; j++) {
    sum += arr[i][j];
  }
}`;

(async () => {
  try {
    console.log('🔗 Testing LangChain + Gemini pipeline...\n');
    const result = await generateAiExplanation(code);

    console.log('======== PARSED FIELDS ========');
    console.log('timeComplexity:',  result.timeComplexity  || '(empty)');
    console.log('spaceComplexity:', result.spaceComplexity || '(empty)');
    console.log('\n--- EXPLANATION ---');
    console.log(result.explanation || '(empty)');
    console.log('\n--- SUGGESTIONS ---');
    console.log(result.suggestions || '(empty)');
    console.log('\n✅ LangChain integration working!');
  } catch (e) {
    console.error('❌ ERROR:', e.message);
  }
})();
