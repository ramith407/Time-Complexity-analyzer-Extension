/**
 * content.js
 * ─────────────────────────────────────────────────────────────
 * Injected into every page (see manifest.json content_scripts).
 * Listens for a "GET_SELECTION" message from the popup and
 * replies with whatever text the user has currently highlighted.
 *
 * Why a content script instead of scripting.executeScript?
 * → Content scripts run in the page context and can read
 *   window.getSelection(), whereas the service worker cannot.
 *   Using a persistent listener instead of executeScript avoids
 *   CSP issues on strict pages like GitHub.
 * ─────────────────────────────────────────────────────────────
 */

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'GET_SELECTION') {
        const selected = window.getSelection().toString().trim();
        sendResponse({ selectedText: selected });
    }
    // Return true to keep the channel open for async sendResponse (good practice)
    return true;
});
