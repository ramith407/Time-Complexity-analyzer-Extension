/**
 * server.js
 * ─────────────────────────────────────────────────────────────
 * Express server for the Big O Analyzer Chrome Extension.
 * Analysis is 100% AI-powered via Gemini — no rule-based fallback.
 *
 * Routes
 * ──────
 * POST /analyze   → Analyze code and return complexity info
 * GET  /health    → Health check
 *
 * Start: node server.js
 * ─────────────────────────────────────────────────────────────
 */

require('dotenv').config();

const express = require('express');
const cors    = require('cors');
const { analyze } = require('./analyzer');
const { isAiEnabled } = require('./ai');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ──────────────────────────────────────────────
app.use(cors({
  origin:         '*',
  methods:        ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
}));

app.use(express.json({ limit: '1mb' }));

// ── Routes ──────────────────────────────────────────────────

/**
 * Health check
 */
app.get('/health', (req, res) => {
  const aiEnabled = isAiEnabled();
  res.status(aiEnabled ? 200 : 503).json({
    status:    aiEnabled ? 'ok' : 'no_api_key',
    message:   aiEnabled
      ? 'Big O Analyzer backend is running — Gemini AI enabled.'
      : 'Gemini API key not configured. Add GEMINI_API_KEY to backend/.env.',
    aiEnabled,
  });
});

/**
 * POST /analyze
 * Body: { "code": "<string>" }
 */
app.post('/analyze', async (req, res) => {
  try {
    const { code } = req.body;

    if (code === undefined || code === null) {
      return res.status(400).json({
        error:   'Missing required field: "code"',
        example: { code: 'for(let i=0;i<n;i++) { }' },
      });
    }

    const result = await analyze(code);
    return res.json(result);

  } catch (err) {
    const status = err.statusCode || 500;
    console.error(`[/analyze] Error (${status}):`, err.message);
    return res.status(status).json({ error: err.message });
  }
});

// ── 404 fallback ────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
});

// ── Start server ─────────────────────────────────────────────
app.listen(PORT, () => {
  const aiStatus = isAiEnabled()
    ? '✅ Gemini AI ENABLED'
    : '❌ No API key — requests will fail';
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║       Big O Analyzer Backend (AI-only mode)      ║');
  console.log(`║  http://localhost:${PORT}                            ║`);
  console.log('╠══════════════════════════════════════════════════╣');
  console.log(`║  ${aiStatus.padEnd(48)}║`);
  console.log('║  POST /analyze  →  Analyze code                  ║');
  console.log('║  GET  /health   →  Health check                  ║');
  console.log('╚══════════════════════════════════════════════════╝');
});
