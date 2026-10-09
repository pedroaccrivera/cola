/**
 * Cola - Tab binding (v0.12.4)
 * Runs FIRST in the content-script isolated world (see manifest.json).
 *
 * Problem: long runs (page crawl / page modules paste / bulk inactivate /
 * person bulk copy+paste) persist their state in chrome.storage.local, which
 * is shared across ALL tabs. Every CMS tab boot-resumes any active run, so a
 * run started on tab A is hijacked by tab B as soon as B loads a CMS page.
 *
 * Fix: each run carries a `tabToken` (random). The owner tab also stores that
 * token in its own `sessionStorage` (per-tab storage: it survives same-tab
 * reloads/postbacks but is invisible to other tabs). On every load a tab only
 * resumes a run when its sessionStorage token matches the persisted one.
 *
 * `ownerTabId`/`ownerUrl` are ADVISORY metadata (written by the popup, which
 * knows its pinned tab id). They are only used to render warnings; the token
 * is the hard guard, because content scripts cannot reliably read their own
 * tab id.
 *
 * Legacy runs created before this version have no `tabToken` and are treated
 * as owned (old behaviour) so in-flight runs keep working.
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4TabBinding) return;

  function keyFor(stateKey) {
    return 'cola:owner:' + stateKey;
  }

  function newToken() {
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        var buf = new Uint32Array(2);
        crypto.getRandomValues(buf);
        return 't' + buf[0].toString(36) + buf[1].toString(36) + Date.now().toString(36);
      }
    } catch (_) {}
    return 't' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function claim(stateKey, token) {
    var t = token || newToken();
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(keyFor(stateKey), t);
    } catch (_) {}
    return t;
  }

  function ownToken(stateKey) {
    try {
      if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(keyFor(stateKey));
    } catch (_) {}
    return null;
  }

  /** Hard guard: does THIS tab own the given run state? */
  function owns(stateKey, state) {
    if (!state) return false;
    if (!state.tabToken) return true; // pre-tab-binding run: legacy behaviour
    return ownToken(stateKey) === state.tabToken;
  }

  function release(stateKey) {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(keyFor(stateKey));
    } catch (_) {}
  }

  /**
   * Stamp a fresh run state with a new token (+ optional advisory owner).
   * Returns the token. Mutates `state` in place.
   */
  function bind(stateKey, state, owner) {
    if (!state) return null;
    var t = claim(stateKey);
    state.tabToken = t;
    if (owner && typeof owner === 'object') {
      if (owner.ownerTabId != null) state.ownerTabId = owner.ownerTabId;
      if (owner.ownerUrl) state.ownerUrl = String(owner.ownerUrl).slice(0, 200);
    }
    return t;
  }

  /**
   * Adopt an existing run into THIS tab (used by "Retomar aqui" / claim
   * actions). Generates a fresh token so the previous owner tab stops at its
   * next resume checkpoint. Mutates `state` in place.
   */
  function adopt(stateKey, state, owner) {
    if (!state) return null;
    var t = claim(stateKey);
    state.tabToken = t;
    if (owner && typeof owner === 'object') {
      if (owner.ownerTabId != null) state.ownerTabId = owner.ownerTabId;
      if (owner.ownerUrl) state.ownerUrl = String(owner.ownerUrl).slice(0, 200);
    }
    try {
      state.updatedAt = new Date().toISOString();
    } catch (_) {}
    return t;
  }

  var api = {
    newToken: newToken,
    claim: claim,
    owns: owns,
    release: release,
    bind: bind,
    adopt: adopt
  };

  if (typeof window !== 'undefined') window.Q4TabBinding = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
