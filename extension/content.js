/**
 * content.js
 * ─────────────────────────────────────────────────────────────
 * Injected into every page.
 *
 * 1. Listens for GET_SELECTION from popup → returns selected text.
 * 2. Watches for text selection and auto-opens the extension popup
 *    after 2 seconds of the user leaving the mouse still with
 *    a selection active (mouseup + 2s idle timer).
 * ─────────────────────────────────────────────────────────────
 */

// ── 1. Handle GET_SELECTION from popup ──────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_SELECTION') {
    const selected = window.getSelection().toString().trim();
    sendResponse({ selectedText: selected });
  }
  return true;
});

// ── 2. Auto-open popup 2s after code selection stops ─────────
let autoOpenTimer = null;
const MIN_SELECTION_LENGTH = 10; // Ignore single-word double clicks

document.addEventListener('mouseup', () => {
  clearTimeout(autoOpenTimer);

  const selected = window.getSelection().toString().trim();

  // Only trigger if a meaningful amount of text is selected
  if (selected.length < MIN_SELECTION_LENGTH) return;

  autoOpenTimer = setTimeout(() => {
    // Ask the background to open the popup
    chrome.runtime.sendMessage({ type: 'OPEN_POPUP' });
  }, 2000);
});

// Clear the timer if the user starts a new selection
document.addEventListener('mousedown', () => {
  clearTimeout(autoOpenTimer);
});
