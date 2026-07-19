/**
 * background.js
 * ─────────────────────────────────────────────────────────────
 * MV3 Service Worker.
 *
 * Handles OPEN_POPUP message from content.js to programmatically
 * open the extension popup after a code selection is detected.
 * ─────────────────────────────────────────────────────────────
 */

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'OPEN_POPUP') {
    // openPopup() is only available on some platforms/builds,
    // so we use action.openPopup() with a fallback.
    if (chrome.action && chrome.action.openPopup) {
      chrome.action.openPopup().catch(() => {
        // Silently fail — user may have already opened it
      });
    }
  }
});
