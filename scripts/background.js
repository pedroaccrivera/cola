/**
 * Cola - service worker (v0.13.8)
 * Minimal: opens the pop-out Library. The dock (content script) owns the
 * in-page surface; no engine logic lives here.
 */
function openPopout() {
  try {
    chrome.tabs.create({ url: chrome.runtime.getURL('popout/popout.html') });
  } catch (_) {}
}

// Toolbar icon opens the Library (the popup is retired).
chrome.action.onClicked.addListener(function () { openPopout(); });

// The dock's "Pop out" button asks the worker to open the Library.
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg && msg.type === 'OPEN_POPOUT') {
    openPopout();
    sendResponse({ ok: true });
    return true;
  }
  return false;
});
