/**
 * Cola - service worker (v0.13.11)
 * The dock (content script) owns the in-page surface. The toolbar icon toggles
 * that dock on the active tab; "detach" opens the full extension in its own
 * window (popout/panel.html), bound to the tab it left. No engine logic here.
 *
 * The detached window id is mirrored into chrome.storage.session so that
 * closing it still restores the previous dock mode even after this MV3 worker
 * has been evicted and restarted.
 */

// ---- detached Cola window (the dock "leaves" the page) ----
var detachedWinId = null;

function readState(cb) {
  try { chrome.storage.local.get(['q4_dock_state'], function (r) { cb((r && r.q4_dock_state) || {}); }); }
  catch (_) { cb({}); }
}
function writeState(patch) {
  readState(function (s) { Object.assign(s, patch); try { chrome.storage.local.set({ q4_dock_state: s }); } catch (_) {} });
}

function setDetached(id) {
  detachedWinId = id;
  try {
    if (id == null) chrome.storage.session.remove('q4_detached_win');
    else chrome.storage.session.set({ q4_detached_win: id });
  } catch (_) {}
}
function getDetachedId(cb) {
  if (detachedWinId != null) return cb(detachedWinId);
  try {
    chrome.storage.session.get(['q4_detached_win'], function (r) {
      cb(r && r.q4_detached_win != null ? r.q4_detached_win : null);
    });
  } catch (_) { cb(null); }
}

// The window runs the dock UI against a specific CMS tab (passed as ?tab=<id>).
function openDetached(tabId) {
  readState(function (s) {
    var w = Math.max(360, Math.min(1200, s.detachedWidth || 480));
    var h = Math.max(400, Math.min(1400, s.detachedHeight || 780));
    var url = chrome.runtime.getURL('popout/panel.html') + (tabId != null ? '?tab=' + encodeURIComponent(tabId) : '');
    try {
      chrome.windows.create({ url: url, type: 'popup', width: w, height: h }, function (win) {
        setDetached(win && win.id != null ? win.id : null);
      });
    } catch (_) {}
  });
}

function restoreMode() {
  readState(function (s) { if (s.mode === 'detached') writeState({ mode: s.prevMode || 'bottom' }); });
}

function toggleOnTab(tab) {
  var tabId = tab && tab.id != null ? tab.id : null;
  if (tabId == null) { openDetached(null); return; }
  try {
    chrome.tabs.sendMessage(tabId, { action: 'TOGGLE_DOCK' }, function () {
      if (chrome.runtime.lastError) openDetached(tabId);
    });
  } catch (_) { openDetached(tabId); }
}

// Toolbar icon: open or close the extension. If a detached window is open, close
// it (reattach); otherwise toggle the dock on the page, falling back to opening
// the detached window when the tab has no Cola surface.
chrome.action.onClicked.addListener(function (tab) {
  getDetachedId(function (wid) {
    if (wid == null) return toggleOnTab(tab);
    try {
      chrome.windows.get(wid, function (win) {
        if (chrome.runtime.lastError || !win) { setDetached(null); toggleOnTab(tab); return; }
        try { chrome.windows.remove(wid); } catch (_) { setDetached(null); toggleOnTab(tab); }
      });
    } catch (_) { setDetached(null); toggleOnTab(tab); }
  });
});

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (msg && msg.type === 'OPEN_DETACHED') {
    var tabId = sender && sender.tab && sender.tab.id != null ? sender.tab.id : null;
    openDetached(tabId);
    sendResponse({ ok: true });
    return true;
  }
  return false;
});

// Closing the detached window returns the dock to its previous position.
chrome.windows.onRemoved.addListener(function (winId) {
  getDetachedId(function (wid) {
    if (wid != null && wid === winId) { setDetached(null); restoreMode(); }
  });
});
