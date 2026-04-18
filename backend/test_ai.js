require('dotenv').config();
const { generateAiExplanation } = require('./ai');

const code = `for (let i = 0; i < n; i++) {
  for (let j = 0; j < n; j++) {
    sum += arr[i][j];
  }
}`;

generateAiExplanation(code).then(r => {
  console.log('\n======== PARSED FIELDS ========');
  console.log('timeComplexity:',          r.timeComplexity          || '(empty)');
  console.log('spaceComplexity:',         r.spaceComplexity         || '(empty)');
  console.log('\n--- EXPLANATION ---');
  console.log(r.explanation               || '(empty)');
  console.log('\n--- WALKTHROUGH ---');
  console.log(r.codeWalkthrough           || '(empty)');
  console.log('\n--- JUSTIFICATION ---');
  console.log(r.complexityJustification   || '(empty)');
  console.log('\n--- SUGGESTIONS ---');
  console.log(r.suggestions               || '(empty)');
}).catch(e => console.error('ERROR:', e.message));
