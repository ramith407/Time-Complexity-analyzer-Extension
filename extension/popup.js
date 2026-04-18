/**
 * popup.js
 * ─────────────────────────────────────────────────────────────
 * Drives the Big O Analyzer popup UI.
 * Analysis is 100% Gemini AI — no rule-based fallback.
 *
 * Responsibilities
 * ─────────────────
 * 1. On open: ping backend health, fetch selected text from page
 * 2. Populate code preview; enable Analyze button when there's code
 * 3. On "Analyze": POST code to backend, display results
 * 4. Render Chart.js complexity growth graph
 * ─────────────────────────────────────────────────────────────
 */

const BACKEND_URL = 'http://localhost:3001';

// ── DOM references ──────────────────────────────────────────
const codePreview    = document.getElementById('codePreview');
const charCount      = document.getElementById('charCount');
const analyzeBtn     = document.getElementById('analyzeBtn');
const btnLabel       = analyzeBtn.querySelector('.btn-label');
const btnIcon        = analyzeBtn.querySelector('.btn-icon');
const btnLoader      = document.getElementById('btnLoader');
const errorBanner    = document.getElementById('errorBanner');
const errorText      = document.getElementById('errorText');
const results        = document.getElementById('results');
const timeEl         = document.getElementById('timeComplexity');
const spaceEl        = document.getElementById('spaceComplexity');
const explanationEl  = document.getElementById('explanation');
const suggestionsEl  = document.getElementById('suggestions');
const statusDot      = document.getElementById('statusDot');

let chartInstance = null;

// ── Chart.js color map ───────────────────────────────────────
const CURVE_COLORS = {
  'O(1)':       { color: '#06b6d4', fill: 'rgba(6,182,212,0.08)'   },  // cyan
  'O(log n)':   { color: '#22c55e', fill: 'rgba(34,197,94,0.08)'   },  // green
  'O(n)':       { color: '#eab308', fill: 'rgba(234,179,8,0.08)'   },  // yellow
  'O(n log n)': { color: '#f97316', fill: 'rgba(249,115,22,0.08)'  },  // orange
  'O(n²)':      { color: '#ef4444', fill: 'rgba(239,68,68,0.08)'   },  // red
  'O(2ⁿ)':      { color: '#7c3aed', fill: 'rgba(124,58,237,0.08)'  },  // purple
};

// ══════════════════════════════════════════════════════════════
// 1. INIT — runs when popup opens
// ══════════════════════════════════════════════════════════════
async function init() {
  pingBackend();
  await loadSelectedText();
}

// ── Backend health check ────────────────────────────────────
async function pingBackend() {
  try {
    const res  = await fetch(`${BACKEND_URL}/health`, { signal: AbortSignal.timeout(2500) });
    const data = await res.json();
    if (res.ok) {
      statusDot.classList.add('ok');
      statusDot.title = 'Backend running ✓ · Gemini AI enabled';
      document.querySelector('.header-subtitle').textContent = 'COMPLEXITY INTELLIGENCE · AI';
    } else {
      statusDot.classList.add('fail');
      statusDot.title = data.message || 'Backend error';
    }
  } catch {
    statusDot.classList.add('fail');
    statusDot.title = 'Backend unreachable — start server on localhost:3001';
  }
}

// ── Retrieve selected text from the active tab ───────────────
async function loadSelectedText() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab || !tab.id || !tab.url || tab.url.startsWith('chrome')) {
      setCode('');
      return;
    }

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_SELECTION' });
    setCode(response?.selectedText || '');
  } catch {
    setCode('');
  }
}

// ── Set code preview and update button state ─────────────────
function setCode(text) {
  codePreview.value = text;
  updateCharCount(text);
  analyzeBtn.disabled = text.trim().length === 0;
}

function updateCharCount(text) {
  charCount.textContent = `${text.length} char${text.length !== 1 ? 's' : ''}`;
}

codePreview.addEventListener('input', () => {
  updateCharCount(codePreview.value);
  analyzeBtn.disabled = codePreview.value.trim().length === 0;
});

// ══════════════════════════════════════════════════════════════
// 2. ANALYZE — POST code to backend, render results
// ══════════════════════════════════════════════════════════════
analyzeBtn.addEventListener('click', async () => {
  const code = codePreview.value.trim();
  if (!code) return;

  setLoading(true);
  hideError();
  hideResults();

  try {
    const res = await fetch(`${BACKEND_URL}/analyze`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ code }),
      signal:  AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || `Server error ${res.status}`);
    }

    const data = await res.json();
    renderResults(data);

  } catch (err) {
    let msg = err.message;
    if (err.name === 'TimeoutError' || msg.includes('fetch')) {
      msg = 'Cannot reach backend. Make sure the Node.js server is running:\ncd backend  →  node server.js';
    }
    showError(msg);
  } finally {
    setLoading(false);
  }
});

// ══════════════════════════════════════════════════════════════
// 3. RENDER RESULTS  (all fields always come from Gemini AI)
// ══════════════════════════════════════════════════════════════
function renderResults(data) {
  timeEl.textContent        = data.timeComplexity  || '—';
  spaceEl.textContent       = data.spaceComplexity || '—';
  explanationEl.textContent = data.explanation     || '—';
  suggestionsEl.textContent = data.suggestions     || '—';

  if (data.graphData) renderChart(data.graphData, data.timeComplexity);

  results.hidden = false;
  results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ══════════════════════════════════════════════════════════════
// 4. CHART.JS GRAPH
// ══════════════════════════════════════════════════════════════
function renderChart(graphData, detectedComplexity) {
  const ctx = document.getElementById('complexityChart').getContext('2d');

  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

  const datasets = graphData.datasets.map((ds) => {
    const palette   = CURVE_COLORS[ds.label] || { color: '#8b949e', fill: 'rgba(139,148,158,0.05)' };
    const isDetected = ds.label === detectedComplexity;

    return {
      label:           ds.label,
      data:            ds.values,
      borderColor:     palette.color,
      backgroundColor: palette.fill,
      borderWidth:     isDetected ? 3 : 1.5,
      pointRadius:     isDetected ? 4 : 2,
      pointHoverRadius: isDetected ? 6 : 4,
      tension:         0.4,
      fill:            false,
      borderDash:      isDetected ? [] : [4, 4],
    };
  });

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { labels: graphData.labels, datasets },
    options: {
      responsive:          true,
      maintainAspectRatio: false,
      interaction:         { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display:  true,
          position: 'top',
          labels: {
            color:         '#8b949e',
            font:          { family: 'Inter', size: 10 },
            boxWidth:      20,
            padding:       8,
            usePointStyle: true,
            pointStyle:    'line',
          },
        },
        tooltip: {
          backgroundColor: '#1c2230',
          titleColor:      '#e6edf3',
          bodyColor:       '#8b949e',
          borderColor:     '#21293a',
          borderWidth:     1,
          padding:         10,
          callbacks: {
            label: (context) => {
              const val   = context.parsed.y;
              const label = context.dataset.label;
              return `  ${label}: ${formatNumber(val)}`;
            },
          },
        },
      },
      scales: {
        x: {
          ticks: { color: '#8b949e', font: { family: 'Inter', size: 10 } },
          grid:  { color: '#21293a' },
        },
        y: {
          ticks: {
            color:    '#8b949e',
            font:     { family: 'Inter', size: 10 },
            callback: (v) => formatNumber(v),
            maxTicksLimit: 6,
          },
          grid: { color: '#21293a' },
          // Logarithmic scale keeps all 6 curves readable simultaneously
          type: 'logarithmic',
          min:  0.5,
        },
      },
    },
  });
}

function formatNumber(n) {
  if (n >= 1e8) return '100M+';
  if (n >= 1e6) return (n / 1e6).toFixed(0) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
  return n.toFixed(n < 10 ? 1 : 0);
}

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════
function setLoading(on) {
  analyzeBtn.disabled    = on;
  btnLabel.style.opacity = on ? '0' : '1';
  btnIcon.hidden         = on;
  btnLoader.hidden       = !on;
}

function showError(msg) {
  errorText.textContent = msg;
  errorBanner.hidden    = false;
}
function hideError()   { errorBanner.hidden = true;  }
function hideResults() { results.hidden     = true;  }

// ── Kick everything off ──────────────────────────────────────
init();
