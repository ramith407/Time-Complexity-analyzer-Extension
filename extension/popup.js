/**
 * popup.js
 * ─────────────────────────────────────────────────────────────
 * Drives the AnalzyO popup UI.
 * Analysis is 100% Gemini AI — gemini-2.0-flash (fast).
 * ─────────────────────────────────────────────────────────────
 */

const BACKEND_URL = 'http://localhost:3001';

// ── DOM references ──────────────────────────────────────────
const introBox       = document.getElementById('introBox');
const codeHeader     = document.getElementById('codeHeader');
const codeLang       = document.querySelector('.code-lang');   // language label
const codePreview    = document.getElementById('codePreview');
const charCount      = document.getElementById('charCount');
const analyzeBtn     = document.getElementById('analyzeBtn');
const btnLabel       = document.getElementById('btnLabelText');
const btnSpinner     = document.getElementById('btnSpinner');
const btnIconRight   = document.getElementById('btnIconRightEl');
const progressBar    = document.getElementById('progressBar');
const errorBanner    = document.getElementById('errorBanner');
const errorText      = document.getElementById('errorText');
const results        = document.getElementById('results');
const timeEl         = document.getElementById('timeComplexity');
const spaceEl        = document.getElementById('spaceComplexity');
const explanationEl  = document.getElementById('explanation');
const suggestionsEl  = document.getElementById('suggestions');
const statusDot      = document.getElementById('statusDot');

let chartInstance = null;

// ── Chart.js color map for Light Theme ───────────────────────
const CURVE_COLORS = {
  'O(1)':       { color: '#34A853', fill: 'rgba(52,168,83,0.1)'   },  // green
  'O(log n)':   { color: '#FBBC05', fill: 'rgba(251,188,5,0.1)'   },  // yellow
  'O(n)':       { color: '#EA4335', fill: 'rgba(234,67,53,0.1)'   },  // red
  'O(n log n)': { color: '#0B57D0', fill: 'rgba(11,87,208,0.1)'   },  // blue (primary)
  'O(n²)':      { color: '#9334E6', fill: 'rgba(147,52,230,0.1)'  },  // purple
  'O(2ⁿ)':      { color: '#F4B400', fill: 'rgba(244,180,0,0.1)'   },  // orange
};

// ══════════════════════════════════════════════════════════════
// 1. INIT — runs when popup opens
// ══════════════════════════════════════════════════════════════
async function init() {
  pingBackend();
  await loadSelectedText();

  // Auto-analyze if code is present on load
  const code = codePreview.value.trim();
  if (code) {
    analyzeBtn.click();
  }
}

// ── Backend health check ────────────────────────────────────
async function pingBackend() {
  try {
    const res  = await fetch(`${BACKEND_URL}/health`, { signal: AbortSignal.timeout(2500) });
    const data = await res.json();
    if (res.ok) {
      statusDot.classList.add('ok');
      statusDot.title = 'Backend running ✓ · Gemini AI enabled';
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
  handleCodeChange(text);
}

function updateCharCount(text) {
  charCount.textContent = `${text.length}`;
}

function handleCodeChange(text) {
  const hasText = text.trim().length > 0;
  updateCharCount(text);

  analyzeBtn.disabled = !hasText;

  if (hasText) {
    codePreview.classList.add('has-code');
    introBox.hidden = true;
    codeHeader.hidden = false;
  } else {
    codePreview.classList.remove('has-code');
    introBox.hidden = false;
    codeHeader.hidden = true;
    // Reset language label when code is cleared
    if (codeLang) codeLang.textContent = '—';
  }
}

codePreview.addEventListener('input', () => {
  handleCodeChange(codePreview.value);
  if (codeLang) codeLang.textContent = '—'; // Reset to neutral since code changed
  hideResults(); // Hide outdated results on input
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

    // Update the language label with the AI-detected language
    if (codeLang && data.language) {
      codeLang.textContent = data.language.toUpperCase();
    }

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
  suggestionsEl.innerHTML   = data.suggestions ? data.suggestions.replace(/\n/g, '<br>') : '—';

  if (data.graphData) renderChart(data.graphData, data.timeComplexity);

  results.hidden = false;
  results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ══════════════════════════════════════════════════════════════
// 4. CHART.JS GRAPH
// ══════════════════════════════════════════════════════════════

// ── Closest complexity mapper for graph display ────────────────
function getClosestComplexityKey(c) {
  if (!c) return 'O(n)';
  const normalized = c.trim().toLowerCase();
  if (normalized.includes('1')) return 'O(1)';
  if (normalized.includes('log') && !normalized.includes('n log')) return 'O(log n)';
  if (normalized.includes('n log') || normalized.includes('nlog')) return 'O(n log n)';
  if (normalized.includes('²') || normalized.includes('2') || normalized.includes('n^2')) return 'O(n²)';
  if (normalized.includes('ⁿ') || normalized.includes('^n') || normalized.includes('2^') || normalized.includes('n!')) return 'O(2ⁿ)';
  return 'O(n)';
}

// ── Math function curves for standard scale plotting ──────────
const N_POINTS = 50;
const X_VALUES = Array.from({ length: N_POINTS + 1 }, (_, i) => i);

const MATH_CURVES = {
  'O(1)':       (x) => 8,
  'O(log n)':   (x) => 2 + 15 * Math.log2(x + 1) / Math.log2(N_POINTS + 1),
  'O(n)':       (x) => 1.2 * x,
  'O(n log n)': (x) => 1.2 * x * Math.log2(x + 2) / Math.log2(N_POINTS + 2),
  'O(n²)':      (x) => 100 * Math.pow(x / N_POINTS, 2),
  'O(2ⁿ)':      (x) => 100 * (Math.pow(1.15, x) - 1) / (Math.pow(1.15, N_POINTS) - 1),
};

function renderChart(graphData, detectedComplexity) {
  const ctx = document.getElementById('complexityChart').getContext('2d');
  const titleEl = document.getElementById('graphComplexityTitle');

  if (titleEl) {
    titleEl.textContent = detectedComplexity || '—';
  }

  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }

  const targetKey = getClosestComplexityKey(detectedComplexity);
  const datasets = [];

  Object.entries(MATH_CURVES).forEach(([label, fn]) => {
    const isDetected = label === targetKey;
    const values = X_VALUES.map(x => fn(x));

    if (isDetected) {
      // Glowing line effect:
      // 1. Semi-transparent thick background line (glow)
      datasets.push({
        label: `${label} (glow)`,
        data: values,
        borderColor: 'rgba(11, 87, 208, 0.18)',
        borderWidth: 10,
        pointRadius: 0,
        tension: 0.3,
        fill: false,
        order: 1
      });

      // 2. Main sharp blue line
      datasets.push({
        label,
        data: values,
        borderColor: '#0B57D0',
        borderWidth: 3.5,
        pointRadius: 0,
        tension: 0.3,
        fill: false,
        order: 0
      });
    } else {
      // Muted background curves
      datasets.push({
        label,
        data: values,
        borderColor: '#E2E8F0', // light gray
        borderWidth: 1.5,
        pointRadius: 0,
        tension: 0.3,
        fill: false,
        order: 2
      });
    }
  });

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: { 
      labels: X_VALUES, 
      datasets 
    },
    options: {
      responsive:          true,
      maintainAspectRatio: false,
      animation: {
        duration: 1000,
        easing: 'easeOutQuart'
      },
      interaction:         { mode: 'none' },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      },
      scales: {
        x: { display: false },
        y: { 
          display: false,
          min: 0,
          max: 105
        }
      }
    }
  });
}

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════
function setLoading(on) {
  analyzeBtn.disabled = on;
  if (on) {
    btnLabel.textContent = 'Analyzing Code...';
    if (btnIconRight) btnIconRight.hidden = true;
    progressBar.hidden = false;
  } else {
    btnLabel.textContent = 'ANALYZE';
    if (btnIconRight) btnIconRight.hidden = false;
    progressBar.hidden = true;
  }
}

function showError(msg) {
  errorText.textContent = msg;
  errorBanner.hidden    = false;
}
function hideError()   { errorBanner.hidden = true;  }
function hideResults() { results.hidden     = true;  }

// ── Kick everything off ──────────────────────────────────────
init();
