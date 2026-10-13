/**
 * Cola - service worker (v0.13.10)
 * Opens the Cola window (Library) and the detached Cola window. The dock
 * (content script) owns the in-page surface; no engine logic lives here.
 */
function openPopout() {
  try {
    chrome.tabs.create({ url: chrome.runtime.getURL('popout/popout.html') });
  } catch (_) {}
}

// ---- detached Cola window (dock "leaves" the page) ----
var detachedWinId = null;

function readState(cb) {
  try { chrome.storage.local.get(['q4_dock_state'], function (r) { cb((r && r.q4_dock_state) || {}); }); }
  catch (_) { cb({}); }
}
function writeState(patch) {
  readState(function (s) { Object.assign(s, patch); try { chrome.storage.local.set({ q4_dock_state: s }); } catch (_) {} });
}

function openDetached() {
  readState(function (s) {
    var w = Math.max(360, Math.min(1200, s.detachedWidth || 480));
    var h = Math.max(400, Math.min(1400, s.detachedHeight || 780));
    try {
      chrome.windows.create({ url: chrome.runtime.getURL('popout/popout.html?detached=1'), type: 'popup', width: w, height: h }, function (win) {
        detachedWinId = win && win.id != null ? win.id : null;
      });
    } catch (_) {}
  });
}

// Toolbar icon opens the Library.
chrome.action.onClicked.addListener(function () { openPopout(); });

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg && msg.type === 'OPEN_POPOUT') { openPopout(); sendResponse({ ok: true }); return true; }
  if (msg && msg.type === 'OPEN_DETACHED') { openDetached(); sendResponse({ ok: true }); return true; }
  return false;
});

// Closing the detached window returns the dock to its previous position.
chrome.windows.onRemoved.addListener(function (winId) {
  if (detachedWinId != null && winId === detachedWinId) {
    detachedWinId = null;
    readState(function (s) {
      if (s.mode === 'detached') writeState({ mode: s.prevMode || 'bottom' });
    });
  }
});
