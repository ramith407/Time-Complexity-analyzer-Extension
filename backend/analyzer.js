/**
 * analyzer.js
 * ─────────────────────────────────────────────────────────────
 * Orchestrates the full analysis pipeline using Gemini AI only.
 *
 * No rule-based fallback — Gemini handles everything:
 *   • Time & space complexity detection
 *   • Explanation, walkthrough, justification, suggestions
 *
 * Graph data is built here from pure math (no regex engine needed).
 * ─────────────────────────────────────────────────────────────
 */

const { generateAiExplanation, isAiEnabled } = require('./ai');

// ── Graph builder (pure math — not rule-based) ───────────────
function buildGraphData(timeComplexity) {
  // Smaller n values so O(2ⁿ) is visible without crushing polynomial curves
  const nValues = [5, 10, 15, 20, 25];
  const CAP = 1e8;

  const computations = {
    'O(1)':       (n) => 1,
    'O(log n)':   (n) => Math.log2(n),
    'O(n)':       (n) => n,
    'O(n log n)': (n) => n * Math.log2(n),
    'O(n²)':      (n) => n * n,
    'O(2ⁿ)':      (n) => Math.min(Math.pow(2, n), CAP),
  };

  const datasets = Object.entries(computations).map(([label, fn]) => ({
    label,
    values: nValues.map(n => Math.min(fn(n), CAP)),
  }));

  return {
    labels:      nValues.map(n => `n=${n}`),
    datasets,
    detectedKey: timeComplexity,
  };
}

/**
 * Run full AI-powered analysis on a code string.
 * Throws if the Gemini API key is not configured.
 * @param {string} code - User-submitted code
 * @returns {Promise<object>} Full analysis result
 */
async function analyze(code) {
  // ── Guard: empty code ─────────────────────────────────────
  if (!code || typeof code !== 'string' || code.trim().length === 0) {
    throw Object.assign(
      new Error('No code was provided. Please select some code on the page and try again.'),
      { statusCode: 400 }
    );
  }

  // ── Guard: no API key ─────────────────────────────────────
  if (!isAiEnabled()) {
    throw Object.assign(
      new Error('Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.'),
      { statusCode: 503 }
    );
  }

  // ── Call Gemini (throws on failure) ───────────────────────
  const ai = await generateAiExplanation(code);

  return {
    timeComplexity:  ai.timeComplexity,
    spaceComplexity: ai.spaceComplexity,
    explanation:     ai.explanation,
    suggestions:     ai.suggestions,
    graphData:       buildGraphData(ai.timeComplexity),
    aiUsed:          true,
    meta: { analyzedAt: new Date().toISOString() },
  };
}

module.exports = { analyze };
