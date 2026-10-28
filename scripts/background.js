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

// Minimal bundle for origin pages (non-Q4) where the declarative content script
// does not run. The FAQ cloner only needs the dock shell + engine; the full CMS
// suite (branding/page/person/bulk) is not injected into arbitrary websites.
var LITE_JS = ['scripts/tab-binding.js', 'scripts/faq.js', 'scripts/dock.js'];
// Only dock.css: floating-toolbar.css defines generic :root tokens (colors,
// fonts) that must never leak into arbitrary origin sites. The dock is fully
// scoped under .cola-dock and falls back to system fonts.
var LITE_CSS = ['scripts/dock.css'];

function sendShow(tabId, tries, cb, tabName) {
  var msg = { action: 'SHOW_DOCK' };
  if (tabName) msg.tab = tabName;
  try {
    chrome.tabs.sendMessage(tabId, msg, function () {
      if (!chrome.runtime.lastError) return cb(true);
      if (tries > 0) setTimeout(function () { sendShow(tabId, tries - 1, cb, tabName); }, 120);
      else cb(false);
    });
  } catch (_) { cb(false); }
}

function isCmsUrl(url) {
  return /^https:\/\/[^/]+\.(?:q4web|q4inc)\.com\//i.test(String(url || ''));
}

function injectDock(tabId, cb, tabName) {
  if (tabId == null) return cb(false);
  try {
    chrome.scripting.insertCSS({ target: { tabId: tabId }, files: LITE_CSS }, function () {
      if (chrome.runtime.lastError) return cb(false);
      chrome.scripting.executeScript({ target: { tabId: tabId }, files: LITE_JS }, function () {
        if (chrome.runtime.lastError) return cb(false);
        // dock.js boots asynchronously (reads storage before mounting), so
        // retry SHOW_DOCK briefly instead of racing the listener registration.
        sendShow(tabId, 12, cb, tabName);
      });
    });
  } catch (_) { cb(false); }
}

function showOnTab(tab, forceFaq, fallbackPopout) {
  var tabId = tab && tab.id != null ? tab.id : null;
  if (tabId == null) { if (fallbackPopout) openDetached(null); return; }
  var tabName = (forceFaq || !isCmsUrl(tab.url)) ? 'faq' : '';
  try {
    chrome.tabs.sendMessage(tabId, { action: 'SHOW_DOCK', tab: tabName || undefined }, function () {
      if (!chrome.runtime.lastError) return;
      injectDock(tabId, function (ok) {
        if (!ok && fallbackPopout) openDetached(tabId);
      }, tabName);
    });
  } catch (_) {
    injectDock(tabId, function (ok) {
      if (!ok && fallbackPopout) openDetached(tabId);
    }, tabName);
  }
}

function toggleOnTab(tab) {
  var tabId = tab && tab.id != null ? tab.id : null;
  if (tabId == null) { openDetached(null); return; }
  try {
    chrome.tabs.sendMessage(tabId, { action: 'TOGGLE_DOCK' }, function () {
      if (!chrome.runtime.lastError) return;
      // No Cola surface on this tab (e.g. a non-Q4 origin site): inject the
      // lite dock, then open it directly on the FAQ tab.
      injectDock(tabId, function (ok) { if (!ok) openDetached(tabId); }, isCmsUrl(tab.url) ? '' : 'faq');
    });
  } catch (_) {
    injectDock(tabId, function (ok) { if (!ok) openDetached(tabId); }, isCmsUrl(tab.url) ? '' : 'faq');
  }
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
        try {
          chrome.windows.remove(wid, function () {
            if (chrome.runtime.lastError) { setDetached(null); toggleOnTab(tab); return; }
            setDetached(null);
            // Reattach: reveal the in-page dock on the tab the user is on. On
            // an origin page that means injecting the lite dock (FAQ tab); on
            // a CMS tab it keeps the dock's last tab.
            showOnTab(tab, !isCmsUrl(tab && tab.url), false);
          });
        } catch (_) { setDetached(null); toggleOnTab(tab); }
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
