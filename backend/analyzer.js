/**
 * analyzer.js
 * ─────────────────────────────────────────────────────────────
 * Orchestrates the full analysis pipeline using LangChain + Gemini AI.
 *
 * Pipeline:
 *   1. Validate input code
 *   2. Run LangChain chain (prompt → Gemini → structured output parser)
 *   3. Build complexity growth-curve graph data (pure math)
 *   4. Return unified result to the Express route
 *
 * Graph data is built from pure math — not AI-generated.
 * ─────────────────────────────────────────────────────────────
 */

const { generateAiExplanation, isAiEnabled } = require('./ai');

// ── Complexity growth-curve data (pure math) ─────────────────
// These curves are always rendered in the chart; the detected
// complexity is visually highlighted by the frontend.

const N_VALUES = [5, 10, 15, 20, 25];
const OPERATIONS_CAP = 1e8;

const COMPLEXITY_CURVES = {
  'O(1)':       (n) => 1,
  'O(log n)':   (n) => Math.log2(n),
  'O(n)':       (n) => n,
  'O(n log n)': (n) => n * Math.log2(n),
  'O(n²)':      (n) => n * n,
  'O(2ⁿ)':      (n) => Math.min(Math.pow(2, n), OPERATIONS_CAP),
};

function buildGraphData(timeComplexity) {
  const datasets = Object.entries(COMPLEXITY_CURVES).map(([label, fn]) => ({
    label,
    values: N_VALUES.map((n) => Math.min(fn(n), OPERATIONS_CAP)),
  }));

  return {
    labels:      N_VALUES.map((n) => `n=${n}`),
    datasets,
    detectedKey: timeComplexity,
  };
}

// ── Input validation ─────────────────────────────────────────

function validateCode(code) {
  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    const err = new Error(
      'No code was provided. Please select some code on the page and try again.'
    );
    err.statusCode = 400;
    throw err;
  }
}

function requireApiKey() {
  if (!isAiEnabled()) {
    const err = new Error(
      'Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.'
    );
    err.statusCode = 503;
    throw err;
  }
}

// ── Main analysis function ───────────────────────────────────

/**
 * Analyze a code string for time/space complexity using
 * LangChain + Gemini AI.
 *
 * @param {string} code - User-submitted code snippet
 * @returns {Promise<object>} Full analysis result with graph data
 */
async function analyze(code) {
  // 1. Validate
  validateCode(code);
  requireApiKey();

  // 2. Run LangChain chain → structured AI result
  const ai = await generateAiExplanation(code);

  // 3. Assemble response with graph data
  return {
    language:        ai.language,
    timeComplexity:  ai.timeComplexity,
    spaceComplexity: ai.spaceComplexity,
    explanation:     ai.explanation,
    suggestions:     ai.suggestions,
    graphData:       buildGraphData(ai.timeComplexity),
    aiUsed:          true,
    meta: {
      analyzedAt: new Date().toISOString(),
      engine:     'langchain + gemini-2.5-flash',
    },
  };
}

module.exports = { analyze };
