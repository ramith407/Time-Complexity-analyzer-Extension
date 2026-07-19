/**
 * ai.js
 * ─────────────────────────────────────────────────────────────
 * LangChain + Google Gemini integration for code complexity analysis.
 *
 * Uses:
 *   • @langchain/google-genai  → ChatGoogleGenerativeAI
 *   • @langchain/core          → ChatPromptTemplate
 *   • langchain                → StructuredOutputParser
 *   • zod                      → Output schema validation
 *
 * Model: gemini-2.0-flash (fast, no thinking overhead)
 * ─────────────────────────────────────────────────────────────
 */

const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { ChatPromptTemplate }     = require('@langchain/core/prompts');
const { StructuredOutputParser } = require('@langchain/core/output_parsers');
const { z }                      = require('zod');

// ── Zod schema for the AI response ──────────────────────────
const complexitySchema = z.object({
  language: z
    .string()
    .describe('The programming language of the code, e.g. JavaScript, Python, Java, C++, C, Go. If unknown, return "Unknown".'),
  timeComplexity: z
    .string()
    .describe('The time complexity in Big O notation, e.g. O(n log n), O(n²), O(1)'),
  spaceComplexity: z
    .string()
    .describe('The space complexity in Big O notation, e.g. O(n), O(1)'),
  explanation: z
    .string()
    .describe('A clear 3-5 sentence explanation of what the code does and why its time complexity is what it is'),
  suggestions: z
    .string()
    .describe('If already optimal, start with "This code is already optimal!" and explain why. Otherwise, list 2-4 concrete improvements, each on a new line starting with a bullet point (•)'),
});

// ── Output parser from the zod schema ────────────────────────
const outputParser = StructuredOutputParser.fromZodSchema(complexitySchema);

// ── Helper to clean JSON string from markdown wrappers ─────────
function cleanJsonString(text) {
  if (typeof text !== 'string') return '';
  let cleaned = text.trim();
  // Remove markdown code block formatting if present
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '');
  cleaned = cleaned.replace(/\s*```$/, '');
  return cleaned.trim();
}

// ── Prompt template ──────────────────────────────────────────
const promptTemplate = ChatPromptTemplate.fromMessages([
  [
    'system',
    `You are an expert computer science educator helping a DSA student understand algorithmic complexity.
Analyze code snippets quickly and precisely: detect the programming language, determine time and space complexity, explain clearly, and suggest optimizations.
Always use standard Big O notation with lowercase n (e.g., O(n), O(n²), O(n log n), O(2ⁿ), O(log n), O(1)).
Use unicode superscripts: n² (not n^2), 2ⁿ (not 2^n), n³ (not n^3).

{format_instructions}`,
  ],
  [
    'human',
    `Analyze the following code:

\`\`\`
{code}
\`\`\`

Respond with the JSON immediately.`,
  ],
]);

// ── Check if API key is available ────────────────────────────
function isAiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

// ── Build the LangChain model instance ───────────────────────
// Using gemini-2.0-flash: fast response, no thinking overhead
function createModel() {
  return new ChatGoogleGenerativeAI({
    model:           'gemini-2.5-flash',
    apiKey:          process.env.GEMINI_API_KEY,
    temperature:     0.1,   // Lower = more deterministic = faster
    maxOutputTokens: 2048,
  });
}

// ── Main analysis function ───────────────────────────────────
async function generateAiExplanation(code) {
  const model = createModel();

  const cleanAndParse = async (msg) => {
    const rawText = typeof msg.content === 'string' ? msg.content : String(msg);
    const cleanedText = cleanJsonString(rawText);
    return outputParser.parse(cleanedText);
  };

  // Build the chain: prompt → model → custom parser
  const chain = promptTemplate.pipe(model).pipe(cleanAndParse);

  const startTime = Date.now();

  // Invoke the chain
  const result = await chain.invoke({
    code:                code.slice(0, 3000),
    format_instructions: outputParser.getFormatInstructions(),
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n[AI] ── RESULT (${elapsed}s) ────────────────────────`);
  console.log(`  Language: ${result.language}`);
  console.log(`  Time:     ${result.timeComplexity}`);
  console.log(`  Space:    ${result.spaceComplexity}`);
  console.log('[AI] ─────────────────────────────────────────────\n');

  // Normalise complexity notation (handle model quirks)
  const normalise = (s) =>
    s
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

  return {
    language:        result.language || 'Unknown',
    timeComplexity:  normalise(result.timeComplexity),
    spaceComplexity: normalise(result.spaceComplexity),
    explanation:     result.explanation,
    suggestions:     result.suggestions,
  };
}

module.exports = { generateAiExplanation, isAiEnabled };
