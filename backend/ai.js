/**
 * ai.js
 * ─────────────────────────────────────────────────────────────
 * Google Gemini API integration — sole analysis engine.
 *
 * Gemini determines:
 *   • Time & space complexity
 *   • Plain-English explanation
 *   • Optimization suggestions
 *
 * Model: gemini-2.5-flash (free tier)
 * Docs:  https://ai.google.dev/
 * ─────────────────────────────────────────────────────────────
 */

const fetch = require('node-fetch');

const GEMINI_MODEL   = 'gemini-2.5-flash';
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function isAiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

// ── Prompt ─────────────────────────────────────────────────
function buildPrompt(code) {
  return `You are an expert computer science educator helping a DSA student understand algorithmic complexity.

Analyze the following code:

CODE:
${code.slice(0, 3000)}

Reply using EXACTLY these 4 section headers (in this order). Use plain text only — no markdown, no asterisks, no backticks.

TIME: <complexity only, e.g. O(n log n)>
SPACE: <complexity only, e.g. O(1)>
EXPLANATION: <3-5 sentences explaining what the code does and why its time complexity is what it is>
SUGGESTIONS: <If already optimal start with "This code is already optimal!" and explain why. Otherwise list 2-4 concrete improvements, one per line starting with a hyphen ->`;
}

// ── Gemini API call ─────────────────────────────────────────
async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;

  const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
    }),
    timeout: 15000,
  });

  if (!response.ok) {
    const body = await response.text();
    if (response.status === 429 || body.includes('RESOURCE_EXHAUSTED'))
      throw new Error('Gemini free-tier quota exceeded for today. Resets at midnight PST.');
    if (body.includes('API_KEY_INVALID'))
      throw new Error('Gemini API key is invalid. Check your .env file.');
    throw new Error(`Gemini API error ${response.status}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned an empty response.');

  // Log raw response so any remaining parsing issues are visible in the terminal
  console.log('\n[AI] ── RAW GEMINI RESPONSE ──────────────────────');
  console.log(text);
  console.log('[AI] ──────────────────────────────────────────────\n');

  return text;
}

// ── Parser (regex section-splitter — robust to formatting quirks) ──
function parseResponse(rawText) {

  // Finds all section headers like TIME:, **TIME:**, ## SPACE:, etc.
  // Captures label + everything until the next label (or end of string).
  const HEADER_RE = /(?:^|\n)\s*#{0,3}\s*\*{0,2}(TIME|SPACE|EXPLANATION|SUGGESTIONS)\*{0,2}\s*:[ \t]*/gi;

  const sectionMap = {};
  const headerMatches = [...rawText.matchAll(HEADER_RE)];

  for (let i = 0; i < headerMatches.length; i++) {
    const label    = headerMatches[i][1].toUpperCase();
    const start    = headerMatches[i].index + headerMatches[i][0].length;
    const end      = i + 1 < headerMatches.length ? headerMatches[i + 1].index : rawText.length;
    sectionMap[label] = rawText.slice(start, end).trim();
  }

  console.log('[AI] Detected sections:', Object.keys(sectionMap));

  // Strip markdown from a text block
  function cleanBlock(text) {
    return (text || '')
      .replace(/\*\*(.+?)\*\*/gm, '$1')   // bold
      .replace(/\*(.+?)\*/gm,     '$1')   // italic
      .replace(/`(.+?)`/g,        '$1')   // code
      .replace(/^#{1,6}\s+/gm,    '')     // headings
      .trim();
  }

  // Extract the O(...) notation from a single-value section
  function extractComplexity(raw) {
    const cleaned = cleanBlock(raw);
    // Try to grab O(...)
    const match = cleaned.match(/O\s*\([^)]+\)/i);
    if (match) return match[0].replace(/\s+/g, ' ').trim();
    // Fallback: first line
    return cleaned.split('\n')[0].trim();
  }

  // Build bullet-formatted suggestions
  function formatSuggestions(raw) {
    const cleaned = cleanBlock(raw);
    if (!cleaned) return '';
    return cleaned
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => {
        // Already a bullet
        if (s.startsWith('•')) return s;
        // Hyphen bullet
        if (/^[-–]/.test(s)) return '• ' + s.replace(/^[-–]\s*/, '');
        return '• ' + s;
      })
      .join('\n');
  }

  const timeComplexity  = extractComplexity(sectionMap['TIME']  || '');
  const spaceComplexity = extractComplexity(sectionMap['SPACE'] || '');
  const explanation     = cleanBlock(sectionMap['EXPLANATION']  || '');
  const suggestions     = formatSuggestions(sectionMap['SUGGESTIONS'] || '');

  // Validate
  if (!timeComplexity && !explanation) {
    throw new Error('Could not parse Gemini response.\n\nRaw text:\n' + rawText.slice(0, 300));
  }

  // Normalise complexity notation (handle model quirks)
  const normalise = (s) => s
    .replace(/O\(N\)/gi,                'O(n)')
    .replace(/O\(N\^2\)/gi,             'O(n²)')
    .replace(/O\(N\^3\)/gi,             'O(n³)')
    .replace(/O\(N\s*log\s*N\)/gi,      'O(n log n)')
    .replace(/O\(N\s*log\s*n\)/gi,      'O(n log n)')
    .replace(/O\(n\s*log\s*N\)/gi,      'O(n log n)')
    .replace(/O\(log\s*N\)/gi,          'O(log n)')
    .replace(/O\(2\s*\^\s*[Nn]\)/g,     'O(2ⁿ)')
    .replace(/O\(2\s*\*\*\s*[Nn]\)/g,   'O(2ⁿ)')
    .trim();

  console.log(`[AI] Parsed → TIME: "${normalise(timeComplexity)}", SPACE: "${normalise(spaceComplexity)}"`);
  console.log(`[AI] Explanation length: ${explanation.length}, Suggestions length: ${suggestions.length}`);

  return {
    timeComplexity:  normalise(timeComplexity),
    spaceComplexity: normalise(spaceComplexity),
    explanation,
    suggestions,
  };
}

// ── Public API ──────────────────────────────────────────────
async function generateAiExplanation(code) {
  const prompt  = buildPrompt(code);
  const rawText = await callGemini(prompt);
  return parseResponse(rawText);
}

module.exports = { generateAiExplanation, isAiEnabled };
