/**
 * Cola
 * Content Script (v0.5.0)
 * - Adds support for Embed HTML (CodeMirror) and WYSIWYG (TinyMCE) content editors
 */

const Q4Cloner = {
  // Find main edit container
  getEditContainer() {
    return document.querySelector('div[id*="_divEdit"]') || 
           document.querySelector('.form--container') || 
           document.body;
  },

  // Expand all closed accordions before injecting or extracting
  openAllAccordions() {
    const root = this.getEditContainer();
    const headers = root.querySelectorAll('.accordion-header');
    headers.forEach(header => {
      const container = header.closest('.accordion-container');
      if (container) {
        if (!container.classList.contains('accordion-container--open')) {
          header.click();
        }
      } else {
        header.click();
      }
    });
  },

  // Safe storage helper with fallback to localStorage
  async getStorage(key) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([key], (res) => resolve(res[key]));
      });
    }
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : null;
    } catch (e) {
      return null;
    }
  },

  async setStorage(key, value) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [key]: value }, resolve);
      });
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  },

  // v0.13.7: which shell is active? 'dock' (default) or 'popup'.
  // The dock replaces the in-page FAB; the popup fallback keeps it.
  _shellMode: null,
  async resolveShellMode() {
    if (this._shellMode) return this._shellMode;
    let mode = 'dock';
    try {
      const shell = await this.getStorage('q4_shell');
      const enabled = await this.getStorage('q4_dock_enabled');
      mode = (shell === 'popup' || enabled === false) ? 'popup' : 'dock';
    } catch (_) { mode = 'dock'; }
    this._shellMode = mode;
    return mode;
  },

  // Helper to save into history (last 10)
  async saveToHistory(moduleData) {
    const history = (await this.getStorage('q4_copy_history')) || [];
    const title = moduleData.topLevel?.title || moduleData.topLevel?.definition?.text || 'Module';
    const contentType = moduleData.contentEditor?.type || null;
    const contentLen = moduleData.contentEditor ? (moduleData.contentEditor.html || moduleData.contentEditor.raw || '').length : 0;
    const newItem = {
      id: Date.now().toString(),
      title,
      definition: moduleData.topLevel?.definition?.text || 'Unknown',
      region: moduleData.topLevel?.region?.text || 'ContentPane',
      propCount: moduleData.propCount || Object.keys(moduleData.properties || {}).length,
      contentType,
      contentLen,
      copiedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      data: moduleData
    };

    // Filter out immediate identical duplicate if same title & def & contentType, then prepend
    const filtered = history.filter(h => h.title !== newItem.title || h.definition !== newItem.definition || h.contentType !== newItem.contentType);
    const updated = [newItem, ...filtered].slice(0, 10);
    await this.setStorage('q4_copy_history', updated);
  },

  // Show in-page toast notification
  showToast(message, type = 'success') {
    const existing = document.querySelector('.q4-cloner-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'q4-cloner-toast q4-toast-' + type;
    
    const icon = type === 'success' ? '✓' : (type === 'warn' ? '⚠️' : 'ℹ️');
    toast.innerHTML = '<span>' + icon + '</span> <span>' + message + '</span>';
    document.body.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 4000);
  },

  // Helper to trigger native & jQuery events
  triggerChange(element) {
    if (!element) return;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));

    // If Select2 is attached, update its UI representation
    if (element.tagName === 'SELECT' && element.classList.contains('select2-hidden-accessible')) {
      const containerId = 'select2-' + element.id + '-container';
      const renderedSpan = document.getElementById(containerId);
      if (renderedSpan && element.selectedIndex >= 0) {
        const selectedOption = element.options[element.selectedIndex];
        renderedSpan.textContent = selectedOption.text;
        renderedSpan.title = selectedOption.text;
      }
    }
  },

  // --- Global Branding (v0.6.0, overlay v0.6.1): delegate to Q4Branding when present ---
  async brandingExtract(selection) {
    if (typeof window !== 'undefined' && window.Q4Branding) {
      const B = window.Q4Branding;
      if (!B.isBrandingPage()) {
        B.failOverlay('This is not a Global Branding page. Open Studio → Global Branding and try again.');
        throw new Error('Not a Global Branding page.');
      }
      const sel = (selection && selection.length ? selection : await B.getSelection());
      B.showOverlay('copy');
      try {
        const snap = await B.extractAll(sel, (m) => B.setOverlayProgress(m));
        await B.setSnapshot(snap);
        const n = Object.keys(snap.panels || {}).length;
        if (!snap.totalCount) {
          B.failOverlay('No fields captured. ' + ((snap.errors || []).join(' | ') || 'Is this a Global Branding page?'));
          throw new Error('Branding copy captured 0 fields.');
        }
        B.completeOverlay({
          title: 'Branding copied!',
          lines: [
            (snap.totalCount || 0) + ' fields across ' + n + ' panels.',
            (snap.errors && snap.errors.length ? snap.errors.length + ' panel(s) reported issues: ' + snap.errors.join(' | ') : null),
            'You can now paste it into the destination CMS.'
          ].filter(Boolean)
        });
        return snap;
      } catch (e) {
        B.failOverlay(String((e && e.message) || e));
        throw e;
      }
    }
    throw new Error('Branding module not loaded. Reload the page.');
  },

  async brandingInject(snapshot, selection) {
    if (typeof window !== 'undefined' && window.Q4Branding) {
      const B = window.Q4Branding;
      if (!B.isBrandingPage()) {
        B.failOverlay('This is not a Global Branding page. Open Studio → Global Branding on the destination project and try again.');
        throw new Error('Not a Global Branding page.');
      }
      const snap = snapshot || await B.getSnapshot();
      if (!snap || !snap.panels) throw new Error('No branding snapshot. Copy branding first.');
      const sel = (selection && selection.length ? selection : await B.getSelection());
      const onlyInSnap = sel.filter(pid => snap.panels[pid]);
      B.showOverlay('paste');
      try {
        const res = await B.injectAll(snap, onlyInSnap.length ? onlyInSnap : Object.keys(snap.panels), (m) => B.setOverlayProgress(m));
        // v0.6.2: persist structured skipped report (all items, no cap)
        const counts = {};
        res.missed.forEach(m => { counts[m.panel] = (counts[m.panel] || 0) + 1; });
        const report = {
          at: new Date().toISOString(),
          projectId: snap.projectId || '',
          selection: onlyInSnap.length ? onlyInSnap : Object.keys(snap.panels),
          applied: res.applied,
          missed: res.missed,
          countsByPanel: counts
        };
        await B.setLastPaste(report);
        try { if (typeof this._updateSkippedBadge === 'function') this._updateSkippedBadge(report); } catch (_) {}
        B.completeOverlay({
          title: res.missed.length ? 'Branding pasted — review skipped fields' : 'Branding pasted!',
          lines: [
            res.applied + ' fields applied' + (res.missed.length ? ', ' + res.missed.length + ' skipped.' : '.'),
            res.missed.length ? 'Skipped fields are marked in red on the panels and listed in the review report (popup → Branding tab, or the ⚠ badge in the toolbar).' : null,
            'Review the fields and click Save in the CMS manually.'
          ].filter(Boolean)
        });
        this.showToast(res.applied + ' branding fields pasted!' + (res.missed.length ? ' (' + res.missed.length + ' skipped — see ⚠ badge)' : ''), res.missed.length ? 'warn' : 'success');
        return { success: true, appliedCount: res.applied, missedProps: res.missed, perPanel: res.perPanel };
      } catch (e) {
        B.failOverlay(String((e && e.message) || e));
        throw e;
      }
    }
    throw new Error('Branding module not loaded. Reload the page.');
  },

  isBrandingPage() {
    try {
      if (typeof window !== 'undefined' && window.Q4Branding) return window.Q4Branding.isBrandingPage();
    } catch (_) {}
    return false;
  },

  /** v0.6.2: navigate to a panel and highlight a skipped field with pinned tooltip. */
  async brandingLocate(panel, id) {
    if (typeof window !== 'undefined' && window.Q4Branding && window.Q4Branding.locateField) {
      return await window.Q4Branding.locateField(panel, id);
    }
    return { ok: false, error: 'Branding module not loaded. Reload the page.' };
  },

  // --- Page properties (v0.7.0, read-only extract) ---
  isPageEditPage() {
    try {
      if (typeof window !== 'undefined' && window.Q4Page) return window.Q4Page.isPageEditPage();
    } catch (_) {}
    return false;
  },

  async pageExtract() {
    if (typeof window !== 'undefined' && window.Q4Page) {
      const P = window.Q4Page;
      if (!P.isPageEditPage()) {
        throw new Error('This is not a page editor. Open a page in the CMS and try again.');
      }
      const snap = await P.extractAll();
      await P.setSnapshot(snap);
      const n = (snap.properties && snap.properties.count) || 0;
      if (!n) {
        throw new Error('Page copy captured 0 fields. Is this a page editor?');
      }
      const mods = (snap.counts && snap.counts.modules) || 0;
      this.showToast('Page copied! ' + n + ' properties' + (mods ? ' + ' + mods + ' modules listed' : '') + '.', 'success');
      return snap;
    }
    throw new Error('Page module not loaded. Reload the page.');
  },

  async pageInject(snapshot, selection) {
    if (typeof window !== 'undefined' && window.Q4Page) {
      const P = window.Q4Page;
      if (!P.isPageEditPage()) {
        throw new Error('This is not a page editor. Open the destination page in the CMS and try again.');
      }
      const snap = snapshot || await P.getSnapshot();
      if (!snap || !snap.properties) throw new Error('No page snapshot. Copy a page first.');
      const sel = selection || await P.getSelection();
      P.showOverlay('Pasting page properties. Please wait…', 'Applying fields…');
      let res;
      try {
        res = await P.injectAll(snap, sel);
      } catch (e) {
        P.failOverlay(String((e && e.message) || e));
        throw e;
      }
      const report = {
        at: new Date().toISOString(),
        projectId: snap.projectId || '',
        selection: sel,
        applied: res.applied,
        missed: res.missed
      };
      await P.setLastPaste(report);
      res.missed.forEach(m => {
        if (m.panel === 'modules') return;
        try { P.markMissedByKey(m.id, m); } catch (_) {}
      });
      try { if (typeof this._updatePageSkippedBadge === 'function') this._updatePageSkippedBadge(report); } catch (_) {}
      const realMissed = res.missed.filter(m => m.panel !== 'modules');
      P.completeOverlay({
        title: realMissed.length ? 'Page pasted — review skipped fields' : 'Page pasted!',
        lines: [
          res.applied + ' fields applied' + (realMissed.length ? ', ' + realMissed.length + ' skipped.' : '.'),
          realMissed.length ? 'Skipped fields are marked in red; review them in the popup Page tab (Locate/Dismiss).' : null,
          res.modulesPending ? 'Modules are provisioned via the Paste gate.' : null,
          'Review the fields and click Save in the CMS manually.'
        ].filter(Boolean)
      });
      this.showToast(res.applied + ' page fields pasted!' + (realMissed.length ? ' (' + realMissed.length + ' skipped)' : ''), realMissed.length ? 'warn' : 'success');
      return { success: true, appliedCount: res.applied, missedProps: res.missed, modulesPending: res.modulesPending };
    }
    throw new Error('Page module not loaded. Reload the page.');
  },

  /** v0.7.2: scroll to a skipped page field and pin its tooltip. */
  async pageLocate(key) {
    if (typeof window !== 'undefined' && window.Q4Page && window.Q4Page.locateField) {
      return await window.Q4Page.locateField(key);
    }
    return { ok: false, reason: 'Page module not loaded. Reload the page.' };
  },

  // --- Person (v0.12.0): full person copy + text paste + ZIP export ---
  isPersonEditPage() {
    try {
      if (typeof window !== 'undefined' && window.Q4Person) return window.Q4Person.isPersonEditPage();
    } catch (_) {}
    return false;
  },

  async personExtract() {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      if (!P.isPersonEditPage()) {
        throw new Error('This is not a Person editor. Open a Person in the CMS and try again.');
      }
      const snap = await P.extractAll();
      await P.setSnapshot(snap);
      const n = (snap.counts && snap.counts.fields) || 0;
      const imgs = (snap.counts && snap.counts.images) || 0;
      this.showToast('Person copied! ' + n + ' fields' + (imgs ? ' + ' + imgs + ' images' : '') + '.', 'success');
      return snap;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  async personInject(snapshot) {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      if (!P.isPersonEditPage()) {
        throw new Error('This is not a Person editor. Open the destination Person in the CMS and try again.');
      }
      const snap = snapshot || await P.getSnapshot();
      if (!snap || !snap.fields) throw new Error('No person snapshot. Copy a person first.');
      const res = await P.injectAll(snap);
      this.showToast(res.appliedCount + ' person fields pasted!' + (res.missedProps.length ? ' (' + res.missedProps.length + ' need review)' : ''), res.missedProps.length ? 'warn' : 'success');
      return res;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  async personExportZip(snapshot) {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      const snap = snapshot || await P.getSnapshot();
      if (!snap || !snap.fields) throw new Error('No person snapshot. Copy a person first.');
      this.showToast('Downloading images and building ZIP…', 'success');
      const zip = await P.exportZip(snap);
      this.showToast('ZIP ready: ' + zip.downloaded + ' images, ' + zip.failed + ' failed.', zip.failed ? 'warn' : 'success');
      return zip;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  // --- Person department bulk (v0.13.0): same-tab crawl, resumed on load ---
  async personBulkStart(owner) {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      const state = await P.startBulk(owner);
      this.showToast('Department copy started: ' + state.total + ' persons. The tab will navigate.', 'success');
      return state;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  async personBulkExportZip() {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      this.showToast('Downloading department images and building ZIP…', 'success');
      const zip = await P.exportBulkZip();
      this.showToast('Department ZIP ready: ' + zip.persons + ' persons, ' + zip.downloaded + ' images.', zip.failed ? 'warn' : 'success');
      return zip;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  // --- Person department bulk paste (assisted, auto-save per person) ---
  async personBulkPasteStart(owner) {
    if (typeof window !== 'undefined' && window.Q4Person) {
      const P = window.Q4Person;
      const state = await P.startBulkPaste(owner);
      this.showToast('Department paste started: ' + state.total + ' persons. The tab will navigate.', 'success');
      return state;
    }
    throw new Error('Person module not loaded. Reload the page.');
  },

  async maybeResumePersonBulkPaste() {
    try {
      if (typeof window === 'undefined') return { resumed: false };
      if (window.__q4personBulkPasteRunning) return { resumed: false, reason: 'already running' };
      window.__q4personBulkPasteRunning = true;
      try {
        if (window.Q4Person && window.Q4Person.resumeBulkPaste) {
          return await window.Q4Person.resumeBulkPaste(this);
        }
      } finally {
        window.__q4personBulkPasteRunning = false;
      }
    } catch (e) {
      try { this.showToast('Department paste failed: ' + String((e && e.message) || e), 'warn'); } catch (_) {}
      return { resumed: false, error: String((e && e.message) || e) };
    }
    return { resumed: false };
  },

  async maybeResumePersonBulk() {
    try {
      if (typeof window === 'undefined') return { resumed: false };
      if (window.__q4personBulkRunning) return { resumed: false, reason: 'already running' };
      window.__q4personBulkRunning = true;
      try {
        if (window.Q4Person && window.Q4Person.resumeBulk) {
          return await window.Q4Person.resumeBulk();
        }
      } finally {
        window.__q4personBulkRunning = false;
      }
    } catch (e) {
      try { this.showToast('Department copy failed: ' + String((e && e.message) || e), 'warn'); } catch (_) {}
      return { resumed: false, error: String((e && e.message) || e) };
    }
    return { resumed: false };
  },

  /**
   * v0.7.8: click Save in the page's MAIN world. The Save anchor uses
   * href="javascript:..." which the isolated world is CSP-forbidden from
   * running; a page-context click behaves exactly like the user's.
   * v0.7.12: returns 'main' | 'isolated' | false; retries the bridge once
   * (slow injection), then falls back (isolated refuses javascript: hrefs,
   * so a stale bridge yields a clean error instead of a CSP violation).
   */
  async mainWorldSave() {
    this._ensureMainBridge();
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await this._callMain('save', null);
        // v0.7.13: Ariadne breadcrumb for the save path.
        try { console.log('[cola:page-paste][save] MAIN bridge -> ' + (r && r.ok ? 'CLICKED' : 'no-response')); } catch (_) {}
        if (r && r.ok) return 'main';
      } catch (_) {}
      if (attempt === 0) {
        try { await new Promise(res => setTimeout(res, 400)); } catch (_) {}
        try { this._ensureMainBridge(); } catch (_) {}
      }
    }
    try {
      if (typeof window !== 'undefined' && window.Q4Page && window.Q4Page.clickSaveButton) {
        return window.Q4Page.clickSaveButton() ? 'isolated' : false;
      }
    } catch (_) {}
    return false;
  },

  /** v0.7.5: resume an active modules paste (inactivate/create) after each navigation. */  async maybeResumePagePaste() {
    try {
      if (typeof window === 'undefined') return { resumed: false };
      if (window.__q4pagePasteRunning) return { resumed: false, reason: 'already running' };
      window.__q4pagePasteRunning = true;
      try {
        if (window.Q4Page && window.Q4Page.resumePaste) {
          return await window.Q4Page.resumePaste(this);
        }
      } finally {
        window.__q4pagePasteRunning = false;
      }
    } catch (e) {
      try { this.showToast('Paste resume failed: ' + String((e && e.message) || e), 'warn'); } catch (_) {}
      return { resumed: false, error: String((e && e.message) || e) };
    }
    return { resumed: false };
  },
  async maybeResumePageCrawl() {
    try {
      if (typeof window === 'undefined') return { resumed: false };
      if (window.__q4pageCrawlRunning) return { resumed: false, reason: 'already running' };
      window.__q4pageCrawlRunning = true;
      try {
        if (window.Q4Page && window.Q4Page.resumeCrawl) {
          return await window.Q4Page.resumeCrawl(this);
        }
      } finally {
        window.__q4pageCrawlRunning = false;
      }
    } catch (e) {
      try { this.showToast('Crawl resume failed: ' + String((e && e.message) || e), 'warn'); } catch (_) {}
      return { resumed: false, error: String((e && e.message) || e) };
    }
    return { resumed: false };
  },
  // --- MAIN world bridge (v0.5.0) ---
  _ensureMainBridge() {
    if (this._mainBridgeReady) return;
    this._mainBridgeReady = true;
    try {
      const src = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('scripts/content-main.js') : null;
      if (src) {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => s.remove();
        (document.head || document.documentElement).appendChild(s);
      }
    } catch (_) {}
  },

  // v0.15.5: wait until the MAIN bridge acks a ping (bounded by the deadline).
  // A fresh content script used to post its first request BEFORE
  // content-main.js registered its listener — the request was lost and the
  // action silently degraded to the weak isolated fallback (the page clone
  // pasted properties without content).
  _pingMain(deadline) {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      let pt = null;
      const handler = (e) => {
        if (!e.data || e.data.type !== 'q4cloner:ping:response' || e.data.id !== id) return;
        window.removeEventListener('message', handler);
        if (pt) clearInterval(pt);
        resolve(true);
      };
      window.addEventListener('message', handler);
      const send = () => { try { window.postMessage({ type: 'q4cloner:ping:request', id: id }, '*'); } catch (_) {} };
      send();
      pt = setInterval(() => {
        if (Date.now() >= deadline) {
          window.removeEventListener('message', handler);
          if (pt) clearInterval(pt);
          resolve(false);
          return;
        }
        send();
      }, 120);
    });
  },

  async _callMain(action, payload) {
    this._ensureMainBridge();
    const id = Math.random().toString(36).slice(2);
    const PAIRS = {
      extract: ['q4cloner:extract:request', 'q4cloner:extract:response'],
      save: ['q4cloner:save:request', 'q4cloner:save:response'],
      inject: ['q4cloner:inject:request', 'q4cloner:inject:response'],
      click: ['q4cloner:click:request', 'q4cloner:click:response'],
      postback: ['q4cloner:postback:request', 'q4cloner:postback:response'],
      faqeditor: ['q4cloner:faqeditor:request', 'q4cloner:faqeditor:response']
    };
    // v0.15.4: per-action budgets. `inject` may wait (bounded) for the page
    // editor to finish initializing — the page clone pastes right after the
    // postback that renders the WYSIWYG/CodeMirror editor.
    const MAIN_TIMEOUTS = { extract: 800, save: 8000, inject: 20000, click: 8000, postback: 15000, faqeditor: 8000 };
    const pair = PAIRS[action] || PAIRS.inject;
    const reqType = pair[0];
    const resType = pair[1];
    const deadline = Date.now() + (MAIN_TIMEOUTS[action] || 800);
    const ready = await this._pingMain(deadline);
    if (!ready) return null;
    const remaining = Math.max(100, deadline - Date.now());
    return new Promise((resolve) => {
      let done = false;
      const handler = (e) => {
        if (!e.data || e.data.type !== resType || e.data.id !== id) return;
        done = true;
        window.removeEventListener('message', handler);
        clearTimeout(timer);
        resolve(('result' in e.data) ? e.data.result : null);
      };
      window.addEventListener('message', handler);
      const timer = setTimeout(() => {
        if (!done) {
          window.removeEventListener('message', handler);
          resolve(null);
        }
      }, remaining);
      try {
        window.postMessage({ type: reqType, id, ce: payload }, '*');
      } catch (_) {
        clearTimeout(timer);
        window.removeEventListener('message', handler);
        resolve(null);
      }
    });
  },

  // Extract all configuration data from the current page
  async extractData() {
    this._ensureMainBridge();
    // Expand all accordions so all fields are available
    this.openAllAccordions();

    const root = this.getEditContainer();
    // Extract projectId from hostname: e.g. novagold2026corp.s4.q4web.com -> novagold2026corp
    let projectId = '';
    try {
      const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
      const m = hostname.match(/^([^.]+)\.s4\.q4web\.com$/i);
      projectId = m ? m[1] : (hostname ? hostname.split('.')[0] : '');
    } catch (_) {}
    const data = {
      version: '0.5.0',
      extractedAt: new Date().toISOString(),
      url: typeof window !== 'undefined' ? window.location.href : '',
      projectId,
      topLevel: { projectId },
      grid: {},
      properties: {},
      contentEditor: null
    };

    // 1. Top Level Fields
    const titleInput = root.querySelector('input[id*="_txtModuleTitle"], input[name*=""]');
    if (titleInput) data.topLevel.title = titleInput.value;

    const defSelect = root.querySelector('select[id*="_ddlModuleDefinition"], select[name*=""]');
    if (defSelect && defSelect.selectedIndex >= 0) {
      data.topLevel.definition = {
        value: defSelect.value,
        text: defSelect.options[defSelect.selectedIndex].text.trim()
      };
    }

    const regionSelect = root.querySelector('select[id*="_ddlRegionName"], select[name*=""]');
    if (regionSelect && regionSelect.selectedIndex >= 0) {
      data.topLevel.region = {
        value: regionSelect.value,
        text: regionSelect.options[regionSelect.selectedIndex].text.trim()
      };
    }

    const hideTitleChk = root.querySelector('input[type="checkbox"][id*="_chkHideTitle"], input[type="checkbox"][name*=""]');
    if (hideTitleChk) data.topLevel.hideTitle = hideTitleChk.checked;

    const activeChk = root.querySelector('input[type="checkbox"][id*="_chkActive"], input[type="checkbox"][name*=""]');
    if (activeChk) data.topLevel.active = activeChk.checked;

    // 2. Grid Layout Fields
    const gridGroupId = root.querySelector('input[id*="_txtGridGroupId"], input[name*=""]');
    if (gridGroupId) data.grid.groupId = gridGroupId.value;

    const desktopWidth = root.querySelector('select[id*="_ddlDesktopGridWidth"], select[name*=""]');
    if (desktopWidth) data.grid.desktopWidth = desktopWidth.value;

    const tabletWidth = root.querySelector('select[id*="_ddlTabletGridWidth"], select[name*=""]');
    if (tabletWidth) data.grid.tabletWidth = tabletWidth.value;

    const paddingLeft = root.querySelector('input[id*="_txtGridPaddingLeft"], input[name*=""]');
    if (paddingLeft) data.grid.paddingLeft = paddingLeft.value;

    const paddingRight = root.querySelector('input[id*="_txtGridPaddingRight"], input[name*=""]');
    if (paddingRight) data.grid.paddingRight = paddingRight.value;

    // 3. Properties from all grid-list tables (Properties, Style Properties, Title Style, etc.)
    const tables = root.querySelectorAll('table.grid-list');
    let propCount = 0;

    tables.forEach(table => {
      const rows = table.querySelectorAll('tr');
      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length < 3) return;

        // First cell has Property Name
        const propName = cells[0].textContent.trim();
        if (!propName || propName === 'Property Name') return;

        const valueCell = cells[2];
        const multiSelect = valueCell.querySelector('select[multiple]');
        const select = valueCell.querySelector('select:not([multiple])');
        const textInput = valueCell.querySelector('input[type="text"], input[type="number"], textarea');
        const checkbox = valueCell.querySelector('input[type="checkbox"]');

        if (multiSelect) {
          const selectedValues = Array.from(multiSelect.selectedOptions).map(opt => opt.value);
          const selectedTexts = Array.from(multiSelect.selectedOptions).map(opt => opt.text.trim());
          data.properties[propName] = {
            type: 'multiselect',
            values: selectedValues,
            texts: selectedTexts
          };
          propCount++;
        } else if (select) {
          const opt = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
          data.properties[propName] = {
            type: 'select',
            value: select.value,
            text: opt ? opt.text.trim() : ''
          };
          propCount++;
        } else if (textInput) {
          data.properties[propName] = {
            type: 'text',
            value: textInput.value
          };
          propCount++;
        } else if (checkbox) {
          data.properties[propName] = {
            type: 'checkbox',
            checked: checkbox.checked
          };
          propCount++;
        }
      });
    });

    data.propCount = propCount;

    // 4. Content Editors — Embed HTML (CodeMirror) and WYSIWYG (TinyMCE) — v0.5.0
    // Bridge: MAIN world has CodeMirror/tinymce; isolated fallback for file:// tests
    try {
      const mainCe = await this._callMain('extract', null);
      if (mainCe && mainCe.type) {
        data.contentEditor = mainCe;
      } else {
        // Fallback isolated (file://, tests, or bridge timeout)
        const cmTextarea = root.querySelector('textarea[id*="_q4Editor_txtBlankText"]')
          || document.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
        if (cmTextarea) {
          let raw = '';
          const cmWrapper = cmTextarea.closest('.q4editor')?.querySelector('.CodeMirror')
            || root.querySelector('.q4editor .CodeMirror')
            || root.querySelector('.CodeMirror')
            || document.querySelector('.CodeMirror');
          const cmInstance = (cmWrapper && cmWrapper.CodeMirror) || cmTextarea.CodeMirror || null;
          if (cmInstance && typeof cmInstance.getValue === 'function') {
            raw = cmInstance.getValue();
          } else {
            raw = cmTextarea.value || '';
            if (!raw) {
              const codeLines = root.querySelectorAll('.CodeMirror-line');
              if (codeLines.length) raw = Array.from(codeLines).map(el => el.textContent).join('\n').replace(/\u200B/g, '');
            }
          }
          if (raw || cmTextarea.value) data.contentEditor = { type: 'embed', raw, html: raw };
        } else {
          const wysiwygTextarea = root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]')
            || document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
          if (wysiwygTextarea) {
            let html = '';
            try {
              const tmce = (typeof window !== 'undefined' && window.tinymce) ? window.tinymce : null;
              if (tmce) {
                const editor = tmce.get(wysiwygTextarea.id) || tmce.activeEditor || null;
                if (editor && typeof editor.getContent === 'function') {
                  if (editor.id === wysiwygTextarea.id) html = editor.getContent();
                  else {
                    const exact = tmce.get(wysiwygTextarea.id);
                    html = exact ? exact.getContent() : editor.getContent();
                  }
                }
              }
            } catch (_) {}
            if (!html) {
              const ifr = document.getElementById(wysiwygTextarea.id + '_ifr');
              if (ifr && ifr.contentDocument && ifr.contentDocument.body) html = ifr.contentDocument.body.innerHTML || '';
            }
            if (!html) html = wysiwygTextarea.value || '';
            if (html) data.contentEditor = { type: 'wysiwyg', raw: html, html };
          }
        }
      }
    } catch (_) {}

    // v0.15.5 clone trace: prove whether the content editor was captured.
    try {
      console.log('[cola:clone][extract] contentEditor=' +
        (data.contentEditor ? data.contentEditor.type + ':' + String(data.contentEditor.html || data.contentEditor.raw || '').length + ' chars' : 'none') +
        ' @ ' + (typeof location !== 'undefined' ? location.href : ''));
    } catch (_) {}

    return data;
  },

  // Apply stored configuration data to the current page
  async injectData(data) {
    if (!data) {
      this.showToast('No configuration data found to paste.', 'warn');
      return { success: false, error: 'No data' };
    }

    // Expand all closed accordions before injecting
    this.openAllAccordions();
    this._ensureMainBridge();

    const root = this.getEditContainer();
    let appliedCount = 0;
    let missedProps = [];

    // Helper to highlight updated field
    const markElement = (el) => {
      if (!el) return;
      el.classList.add('q4-cloner-highlight');
      setTimeout(() => el.classList.remove('q4-cloner-highlight'), 1500);
    };

    // 1. Top Level Fields
    if (data.topLevel) {
      if (data.topLevel.title !== undefined) {
        const titleInput = root.querySelector('input[id*="_txtModuleTitle"], input[name*=""]');
        if (titleInput) {
          titleInput.value = data.topLevel.title;
          this.triggerChange(titleInput);
          markElement(titleInput);
          appliedCount++;
        }
      }

      if (data.topLevel.definition && data.topLevel.definition.value) {
        const defSelect = root.querySelector('select[id*="_ddlModuleDefinition"], select[name*=""]');
        if (defSelect && !defSelect.disabled) {
          let matchedOpt = Array.from(defSelect.options).find(o => 
            o.value === data.topLevel.definition.value || 
            o.text.trim().toLowerCase() === (data.topLevel.definition.text || '').toLowerCase()
          );
          if (matchedOpt) {
            defSelect.value = matchedOpt.value;
            this.triggerChange(defSelect);
            markElement(defSelect);
            appliedCount++;
          }
        }
      }

      if (data.topLevel.region && data.topLevel.region.value) {
        const regionSelect = root.querySelector('select[id*="_ddlRegionName"], select[name*=""]');
        if (regionSelect) {
          let matchedOpt = Array.from(regionSelect.options).find(o => 
            o.value === data.topLevel.region.value || 
            o.text.trim().toLowerCase() === (data.topLevel.region.text || '').toLowerCase()
          );
          if (matchedOpt) {
            regionSelect.value = matchedOpt.value;
            this.triggerChange(regionSelect);
            markElement(regionSelect);
            appliedCount++;
          }
        }
      }

      if (data.topLevel.hideTitle !== undefined) {
        const hideTitleChk = root.querySelector('input[type="checkbox"][id*="_chkHideTitle"], input[type="checkbox"][name*=""]');
        if (hideTitleChk) {
          hideTitleChk.checked = !!data.topLevel.hideTitle;
          this.triggerChange(hideTitleChk);
          markElement(hideTitleChk.parentElement || hideTitleChk);
          appliedCount++;
        }
      }

      if (data.topLevel.active !== undefined) {
        const activeChk = root.querySelector('input[type="checkbox"][id*="_chkActive"], input[type="checkbox"][name*=""]');
        if (activeChk) {
          activeChk.checked = !!data.topLevel.active;
          this.triggerChange(activeChk);
          markElement(activeChk.parentElement || activeChk);
          appliedCount++;
        }
      }
    }

    // 2. Grid Layout Fields
    if (data.grid) {
      if (data.grid.groupId !== undefined) {
        const gridGroupId = root.querySelector('input[id*="_txtGridGroupId"], input[name*=""]');
        if (gridGroupId) {
          gridGroupId.value = data.grid.groupId;
          this.triggerChange(gridGroupId);
          markElement(gridGroupId);
          appliedCount++;
        }
      }

      if (data.grid.desktopWidth !== undefined) {
        const desktopWidth = root.querySelector('select[id*="_ddlDesktopGridWidth"], select[name*=""]');
        if (desktopWidth) {
          desktopWidth.value = data.grid.desktopWidth;
          this.triggerChange(desktopWidth);
          markElement(desktopWidth);
          appliedCount++;
        }
      }

      if (data.grid.tabletWidth !== undefined) {
        const tabletWidth = root.querySelector('select[id*="_ddlTabletGridWidth"], select[name*=""]');
        if (tabletWidth) {
          tabletWidth.value = data.grid.tabletWidth;
          this.triggerChange(tabletWidth);
          markElement(tabletWidth);
          appliedCount++;
        }
      }

      if (data.grid.paddingLeft !== undefined) {
        const paddingLeft = root.querySelector('input[id*="_txtGridPaddingLeft"], input[name*=""]');
        if (paddingLeft) {
          paddingLeft.value = data.grid.paddingLeft;
          this.triggerChange(paddingLeft);
          markElement(paddingLeft);
          appliedCount++;
        }
      }

      if (data.grid.paddingRight !== undefined) {
        const paddingRight = root.querySelector('input[id*="_txtGridPaddingRight"], input[name*=""]');
        if (paddingRight) {
          paddingRight.value = data.grid.paddingRight;
          this.triggerChange(paddingRight);
          markElement(paddingRight);
          appliedCount++;
        }
      }
    }

    // 3. Properties Table Matching
    if (data.properties) {
      const tables = root.querySelectorAll('table.grid-list');
      const propKeys = Object.keys(data.properties);

      propKeys.forEach(propName => {
        const propData = data.properties[propName];
        let found = false;

        tables.forEach(table => {
          if (found) return;
          const rows = table.querySelectorAll('tr');
          rows.forEach(row => {
            if (found) return;
            const cells = row.querySelectorAll('td');
            if (cells.length < 3) return;

            const rowPropName = cells[0].textContent.trim();
            if (rowPropName.toLowerCase() === propName.toLowerCase()) {
              found = true;
              const valueCell = cells[2];

              if (propData.type === 'multiselect') {
                const multiSelect = valueCell.querySelector('select[multiple]');
                if (multiSelect) {
                  const targetValues = new Set(propData.values || []);
                  const targetTexts = new Set((propData.texts || []).map(t => (t || '').trim().toLowerCase()));
                  Array.from(multiSelect.options).forEach(opt => {
                    opt.selected = targetValues.has(opt.value) || targetTexts.has(opt.text.trim().toLowerCase());
                  });
                  this.triggerChange(multiSelect);
                  markElement(multiSelect);
                  appliedCount++;
                  // v0.6.1: report source values that don't exist in the destination options
                  const availVals = new Set(Array.from(multiSelect.options).map(o => o.value));
                  const availTexts = new Set(Array.from(multiSelect.options).map(o => (o.text || '').trim().toLowerCase()));
                  const missingVals = [];
                  (propData.values || []).forEach((v, i) => {
                    const t = (propData.texts || [])[i];
                    if (!availVals.has(v) && !(t && availTexts.has(t.trim().toLowerCase()))) missingVals.push(t || v);
                  });
                  if (missingVals.length) missedProps.push(propName + ' (values not in destination: ' + missingVals.join(', ') + ')');
                }
              } else if (propData.type === 'select') {
                const select = valueCell.querySelector('select:not([multiple])');
                if (select) {
                  const prev = select.value;
                  let matched = Array.from(select.options).find(opt => opt.value === propData.value);
                  if (!matched && propData.text) {
                    matched = Array.from(select.options).find(opt => opt.text.trim().toLowerCase() === propData.text.toLowerCase());
                  }
                  if (matched) {
                    select.value = matched.value;
                  } else if (propData.value !== undefined) {
                    select.value = propData.value;
                  }
                  // v0.6.1: verify the assignment actually took (option may not exist in destination)
                  if (select.selectedIndex === -1 || (matched && select.value !== matched.value)) {
                    select.value = prev;
                    missedProps.push(propName + ' (option not available in destination)');
                  } else {
                    this.triggerChange(select);
                    markElement(select);
                    appliedCount++;
                  }
                }
              } else if (propData.type === 'text') {
                const textInput = valueCell.querySelector('input[type="text"], input[type="number"], textarea');
                if (textInput) {
                  textInput.value = propData.value ?? '';
                  this.triggerChange(textInput);
                  markElement(textInput);
                  appliedCount++;
                }
              } else if (propData.type === 'checkbox') {
                const checkbox = valueCell.querySelector('input[type="checkbox"]');
                if (checkbox) {
                  checkbox.checked = !!propData.checked;
                  this.triggerChange(checkbox);
                  markElement(checkbox.parentElement || checkbox);
                  appliedCount++;
                }
              }
            }
          });
        });

        if (!found) {
          missedProps.push(propName);
        }
      });
    }

    // 4. Content Editors — Embed HTML (CodeMirror) and WYSIWYG (TinyMCE) — v0.5.0 (MAIN bridge)
    if (!data.contentEditor) {
      try { console.log('[cola:clone][inject] contentEditor=none in payload'); } catch (_) {}
    }
    if (data.contentEditor) {
      const ce = data.contentEditor;
      // v0.15.4: wait (bounded) for the destination editor to finish
      // initializing — the page clone pastes immediately after the postback
      // that renders the WYSIWYG/CodeMirror editor.
      const mainRes = await this._callMain('inject', Object.assign({}, ce, { waitMs: 10000 }));
      try {
        console.log('[cola:clone][inject] contentEditor=' + ce.type + ':' + String(ce.html || ce.raw || '').length + ' chars' +
          ' mainRes=' + JSON.stringify(mainRes || null));
      } catch (_) {}
      if (mainRes && mainRes.ok) {
        appliedCount++;
        // Highlight destination element (best effort in isolated)
        try {
          const ta = ce.type === 'embed'
            ? (root.querySelector('textarea[id*="_q4Editor_txtBlankText"]') || document.querySelector('textarea[id*="_q4Editor_txtBlankText"]'))
            : (root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]') || document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]'));
          if (ta) {
            const cmW = ce.type === 'embed' ? (ta.closest('.q4editor')?.querySelector('.CodeMirror') || document.querySelector('.CodeMirror')) : null;
            markElement(cmW || ta);
            this.triggerChange(ta);
          }
        } catch (_) {}
        // The editor never registered within the wait: the content was
        // written to the field, which the editor may not pick up. Say so
        // instead of failing silently.
        if (mainRes.mode === 'textarea') {
          missedProps.push(ce.type === 'embed'
            ? '[HTML] editor did not initialize in time — content written to the field; verify after Save'
            : '[WYSIWYG] editor did not initialize in time — content written to the field; verify after Save');
        }
      } else {
        // Fallback isolated (tests, file://, or bridge timeout but MAIN not available)
        // Check if MAIN was expected but failed — if mainRes null and MAIN should exist, try fallback but also warn
        const isBridgeTimeout = mainRes === null;
        if (ce.type === 'embed') {
          const cmTextarea = root.querySelector('textarea[id*="_q4Editor_txtBlankText"]') || document.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
          if (cmTextarea) {
            const cmWrapper = cmTextarea.closest('.q4editor')?.querySelector('.CodeMirror')
              || root.querySelector('.q4editor .CodeMirror')
              || root.querySelector('.CodeMirror')
              || document.querySelector('.CodeMirror');
            const cmInstance = (cmWrapper && cmWrapper.CodeMirror) || cmTextarea.CodeMirror || (document.querySelector('.CodeMirror')?.CodeMirror) || null;
            const payload = ce.raw ?? ce.html ?? '';
            let injected = false;
            if (!isBridgeTimeout && cmInstance && typeof cmInstance.setValue === 'function') {
              try {
                cmInstance.setValue(payload);
                if (typeof cmInstance.save === 'function') cmInstance.save();
                markElement(cmWrapper || cmTextarea);
                injected = true;
                appliedCount++;
              } catch (_) {}
            }
            if (!injected) {
              cmTextarea.value = payload;
              this.triggerChange(cmTextarea);
              markElement(cmTextarea);
              appliedCount++;
            } else {
              this.triggerChange(cmTextarea);
            }
          } else {
            const hasWysiwyg = !!(root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]') || document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]'));
            if (hasWysiwyg) missedProps.push('[HTML] content skipped — destination is WYSIWYG');
            else missedProps.push('[HTML Content]');
          }
        } else if (ce.type === 'wysiwyg') {
          const wysiwygTextarea = root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]') || document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
          if (wysiwygTextarea) {
            const payload = ce.html ?? ce.raw ?? '';
            let injected = false;
            if (!isBridgeTimeout) {
              try {
                const tmce = (typeof window !== 'undefined' && window.tinymce) ? window.tinymce : null;
                if (tmce) {
                  const editor = tmce.get(wysiwygTextarea.id);
                  if (editor && typeof editor.setContent === 'function') {
                    editor.setContent(payload);
                    if (typeof editor.save === 'function') editor.save();
                    markElement(editor.getContainer ? editor.getContainer() : wysiwygTextarea);
                    injected = true;
                    appliedCount++;
                  } else if (tmce.activeEditor && typeof tmce.activeEditor.setContent === 'function') {
                    tmce.activeEditor.setContent(payload);
                    if (typeof tmce.activeEditor.save === 'function') tmce.activeEditor.save();
                    markElement(wysiwygTextarea);
                    injected = true;
                    appliedCount++;
                  }
                }
              } catch (_) {}
            }
            if (!injected) {
              const ifr = document.getElementById(wysiwygTextarea.id + '_ifr');
              if (ifr && ifr.contentDocument && ifr.contentDocument.body) {
                try { ifr.contentDocument.body.innerHTML = payload; } catch (_) {}
              }
              wysiwygTextarea.value = payload;
              this.triggerChange(wysiwygTextarea);
              markElement(wysiwygTextarea);
              appliedCount++;
            } else {
              this.triggerChange(wysiwygTextarea);
            }
          } else {
            const hasEmbed = !!(root.querySelector('textarea[id*="_q4Editor_txtBlankText"]') || document.querySelector('textarea[id*="_q4Editor_txtBlankText"]'));
            if (hasEmbed) missedProps.push('[WYSIWYG] content skipped — destination is HTML');
            else missedProps.push('[WYSIWYG Content]');
          }
        }
      }
    }

    const summaryMsg = appliedCount + ' fields pasted successfully!' + 
      (missedProps.length > 0 ? ' (' + missedProps.length + ' not present in this module)' : '');
    // Use warn toast when there were skips/mismatches
    this.showToast(summaryMsg, missedProps.length > 0 ? 'warn' : 'success');

    return { success: true, appliedCount, missedProps };
  },

  // Injects collapsible FAB [icon] + [panel] + [arrow] into CMS
  async injectToolbar() {
    // v0.13.7: the DevDock replaces the FAB. Skip the FAB when the dock is the
    // active shell (default). The popup fallback (q4_shell === 'popup', or
    // q4_dock_enabled === false) keeps it.
    try { if ((await this.resolveShellMode()) === 'dock') return; } catch (_) {}
    if (document.querySelector('.q4-cloner-fab-wrapper')) return;
    // Clean up legacy toolbar from <0.5.1 (flat toolbar without wrapper)
    const legacy = document.querySelector('.q4-cloner-toolbar:not(.q4-cloner-panel)');
    if (legacy) legacy.remove();

    const savedTheme = await this.getStorage('q4_theme');
    const isDark = savedTheme === 'dark';

    const wrapper = document.createElement('div');
    wrapper.className = 'q4-cloner-fab-wrapper';
    if (isDark) {
      wrapper.setAttribute('data-theme', 'dark');
      wrapper.classList.add('dark');
    }

    // Icon (inline SVG from icons/icon.svg) — static, not a button
    const iconEl = document.createElement('div');
    iconEl.className = 'q4-cloner-fab-icon';
    iconEl.setAttribute('aria-hidden', 'true');
    iconEl.innerHTML = '<svg width="28" height="28" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="128" height="128" fill="#211E26"/><rect opacity="0.7" x="47" y="32" width="60" height="80" fill="#CFBCFF"/><rect opacity="0.5" x="22" y="16" width="60" height="80" fill="#CFBCFF"/><rect x="47" y="32" width="35" height="64" fill="#D5C86E"/></svg>';

    // Panel reuses .q4-cloner-toolbar styles (preserves radius/badge joining)
    const panel = document.createElement('div');
    panel.className = 'q4-cloner-panel q4-cloner-toolbar';
    panel.hidden = true;
    if (isDark) {
      panel.setAttribute('data-theme', 'dark');
      panel.classList.add('dark');
    }
    panel.innerHTML =
      '<button type="button" class="q4-cloner-btn q4-cloner-btn-copy" id="q4ClonerBtnCopy" title="Copy all module settings">' +
        '📋 Copy Module' +
      '</button>' +
      '<button type="button" class="q4-cloner-btn q4-cloner-btn-paste" id="q4ClonerBtnPaste" title="Paste copied settings into this module">' +
        '📥 Paste Module' +
      '</button>' +
      '<span class="q4-cloner-badge" id="q4ClonerStatusBadge">Cola</span>';

    // Toggle arrow (right when closed, rotates left when open) — inline SVG (icons/chevron_right.svg) to avoid font loading in content script
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'q4-cloner-fab-toggle';
    toggle.id = 'q4ClonerFabToggle';
    toggle.setAttribute('aria-label', 'Toggle toolbar');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.title = 'Toggle toolbar';
    toggle.innerHTML = '<svg class="q4-cloner-fab-arrow" xmlns="http://www.w3.org/2000/svg" height="20" viewBox="0 0 24 24" width="20" fill="currentColor" aria-hidden="true"><path d="M0 0h24v24H0z" fill="none"/><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>';

    // Assemble: [icon] + [panel] + [arrow] — panel hidden initially
    wrapper.appendChild(iconEl);
    wrapper.appendChild(panel);
    wrapper.appendChild(toggle);
    document.body.appendChild(wrapper);

    const btnCopy = panel.querySelector('#q4ClonerBtnCopy');
    const btnPaste = panel.querySelector('#q4ClonerBtnPaste');
    const badge = panel.querySelector('#q4ClonerStatusBadge');

    // v0.6.0: on Global Branding pages, append Copy/Paste Branding buttons.
    // Panel selection lives in popup (q4_branding_selection); toolbar uses it as-is.
    let btnCopyBranding = null, btnPasteBranding = null;
    try {
      const onBranding = this.isBrandingPage();
      if (onBranding) {
        btnCopyBranding = document.createElement('button');
        btnCopyBranding.type = 'button';
        btnCopyBranding.className = 'q4-cloner-btn q4-cloner-btn-copy';
        btnCopyBranding.id = 'q4ClonerBtnCopyBranding';
        btnCopyBranding.title = 'Copy selected Global Branding panels (selection in popup)';
        btnCopyBranding.textContent = '🎨 Copy Branding';
        btnPasteBranding = document.createElement('button');
        btnPasteBranding.type = 'button';
        btnPasteBranding.className = 'q4-cloner-btn q4-cloner-btn-paste';
        btnPasteBranding.id = 'q4ClonerBtnPasteBranding';
        btnPasteBranding.title = 'Paste branding snapshot (manual Save afterwards)';
        btnPasteBranding.textContent = '🎨 Paste Branding';
        panel.appendChild(btnCopyBranding);
        panel.appendChild(btnPasteBranding);
      }
    } catch (_) {}

    // Collapsible state — always starts closed
    let isExpanded = false;
    const arrow = toggle.querySelector('.q4-cloner-fab-arrow');

    const onDocClick = (e) => {
      if (!wrapper.contains(e.target)) closePanel();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && isExpanded) closePanel();
    };
    const openPanel = () => {
      isExpanded = true;
      panel.hidden = false;
      wrapper.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      // arrow rotates via CSS (chevron_right -> left)
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKeyDown);
    };
    const closePanel = () => {
      isExpanded = false;
      panel.hidden = true;
      wrapper.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };

    toggle.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (isExpanded) closePanel();
      else openPanel();
    });
    // Prevent panel clicks from bubbling to document and closing immediately
    panel.addEventListener('click', (e) => e.stopPropagation());
    iconEl.addEventListener('click', (e) => e.stopPropagation());

    // Update badge with currently copied info
    const saved = await this.getStorage('q4_copied_module');
    if (saved) {
      const name = saved.topLevel?.title || saved.topLevel?.definition?.text || 'Module';
      badge.textContent = 'Ready: "' + name + '" (' + (saved.propCount || 0) + ' props)';
    }

    btnCopy.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const extracted = await this.extractData();
      await this.setStorage('q4_copied_module', extracted);
      await this.saveToHistory(extracted);
      const modName = extracted.topLevel?.title || extracted.topLevel?.definition?.text || 'Module';
      const ceTag = extracted.contentEditor ? ` + ${extracted.contentEditor.type} ${((extracted.contentEditor.html||extracted.contentEditor.raw||'').length)} chars` : '';
      badge.textContent = 'Copied: "' + modName + '" (' + extracted.propCount + ' props' + ceTag + ')';
      this.showToast('Module "' + modName + '" copied! (' + extracted.propCount + ' properties' + ceTag + ')', 'success');
    });

    btnPaste.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const savedMod = await this.getStorage('q4_copied_module');
      if (!savedMod) {
        this.showToast('No module previously copied. Copy a module first!', 'warn');
        return;
      }
      await this.injectData(savedMod);
    });

    if (btnCopyBranding) {
      btnCopyBranding.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          const snap = await this.brandingExtract();
          const n = Object.keys(snap.panels || {}).length;
          badge.textContent = 'Branding: ' + n + ' panels (' + (snap.totalCount || 0) + ' fields)';
          this.showToast('Branding copied! ' + n + ' panels, ' + (snap.totalCount || 0) + ' fields.', 'success');
        } catch (err) {
          this.showToast(err.message || 'Branding copy failed', 'warn');
        }
      });
    }
    if (btnPasteBranding) {
      btnPasteBranding.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await this.brandingInject();
        } catch (err) {
          this.showToast(err.message || 'Branding paste failed', 'warn');
        }
      });
    }

    // v0.7.1: on page-editor pages, append Copy/Paste Page buttons.
    // The props/modules selection lives in the popup (q4_page_selection); toolbar uses it as-is.
    let btnCopyPage = null, btnPastePage = null, btnPageContents = null;
    try {
      if (this.isPageEditPage()) {
        btnCopyPage = document.createElement('button');
        btnCopyPage.type = 'button';
        btnCopyPage.className = 'q4-cloner-btn q4-cloner-btn-copy';
        btnCopyPage.id = 'q4ClonerBtnCopyPage';
        btnCopyPage.title = 'Copy page properties (selection in popup)';
        btnCopyPage.textContent = '📄 Copy Page';
        btnPastePage = document.createElement('button');
        btnPastePage.type = 'button';
        btnPastePage.className = 'q4-cloner-btn q4-cloner-btn-paste';
        btnPastePage.id = 'q4ClonerBtnPastePage';
        btnPastePage.title = 'Paste page snapshot (manual Save afterwards)';
        btnPastePage.textContent = '📄 Paste Page';
        btnPageContents = document.createElement('button');
        btnPageContents.type = 'button';
        btnPageContents.className = 'q4-cloner-btn q4-cloner-btn-copy';
        btnPageContents.id = 'q4ClonerBtnPageContents';
        btnPageContents.title = 'Copy all module contents (crawl; tab navigates automatically)';
        btnPageContents.textContent = '📄 Copy contents';
        panel.appendChild(btnCopyPage);
        panel.appendChild(btnPastePage);
        panel.appendChild(btnPageContents);
      }
    } catch (_) {}

    if (btnCopyPage) {
      btnCopyPage.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          const snap = await this.pageExtract();
          const n = (snap.properties && snap.properties.count) || 0;
          badge.textContent = 'Page: ' + n + ' props';
          this.showToast('Page copied! ' + n + ' properties.', 'success');
        } catch (err) {
          this.showToast(err.message || 'Page copy failed', 'warn');
        }
      });
    }
    if (btnPastePage) {
      btnPastePage.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await this.pageInject();
        } catch (err) {
          this.showToast(err.message || 'Page paste failed', 'warn');
        }
      });
    }
    if (btnPageContents) {
      btnPageContents.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (!window.Q4Page) throw new Error('Page module not loaded. Reload the page.');
          const snap = await window.Q4Page.getSnapshot();
          if (!snap) throw new Error('Copy the page first (Copy Page button).');
          const st = await window.Q4Page.startCrawl();
          this.showToast('Crawling ' + st.total + ' modules… the tab will navigate.', 'success');
          const first = st.queue[0];
          setTimeout(() => { try { window.location.href = first.href; } catch (_) {} }, 400);
        } catch (err) {
          this.showToast(err.message || 'Crawl failed', 'warn');
        }
      });
    }

    // v0.7.9: FAB page-run progress (crawl/paste/abort/provision) + Cancel/Resume.
    const pageProgress = document.createElement('div');
    pageProgress.className = 'q4-cloner-review';
    pageProgress.id = 'q4ClonerPageProgress';
    pageProgress.hidden = true;
    panel.appendChild(pageProgress);

    function escFab(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    async function updatePageProgressLocal() {
      try {
        if (!window.Q4Page) return;
        const P = window.Q4Page;
        const crawl = await P.getCrawlState();
        const paste = await P.getPasteState();
        const snap = await P.getSnapshot();
        let html = '';
        if (crawl && crawl.queue) {
          const done = (crawl.done || []).length;
          const errs = Object.keys(crawl.errors || {}).length;
          html += '<div class="q4-cloner-review-head">Crawl: ' + done + '/' + (crawl.total || '?') + ' contents' + (errs ? ' • ' + errs + ' failed' : '') + '</div>';
          html += '<div class="q4-cloner-review-actions"><span class="q4-cloner-review-dismiss" data-fab-page="cancel-crawl">Cancel crawl</span></div>';
        }
        if (paste && paste.phase) {
          const label = paste.phase === 'mother-save' ? 'Saving page properties'
            : (paste.phase === 'inactivate' ? 'Inactivating' : (paste.phase === 'create' ? 'Creating' : paste.phase));
          const done = (paste.done || []).length;
          const errs = Object.keys(paste.errors || {}).length;
          const last = (paste.trace || []).length ? paste.trace[paste.trace.length - 1].msg : '';
          html += '<div class="q4-cloner-review-head">' + escFab(label) + ': ' + done + '/' + (paste.total || '?') + (errs ? ' • ' + errs + ' failed' : '') + '</div>';
          if (last) html += '<div class="q4-cloner-review-more">' + escFab(String(last).slice(0, 90)) + '</div>';
          html += '<div class="q4-cloner-review-actions"><span class="q4-cloner-review-dismiss" data-fab-page="resume-paste">Resume</span>' +
            '<span class="q4-cloner-review-dismiss" data-fab-page="cancel-paste">Cancel paste</span></div>';
        }
        const abort = snap && snap.pasteAbort;
        if (abort) {
          html += '<div class="q4-cloner-review-head">⚠ Last run aborted — wrong page (extension error, nothing else touched)</div>';
        }
        const prov = snap && snap.modulesPaste;
        if (prov && prov.created) {
          const perrs = Object.keys(prov.errors || {}).length;
          html += '<div class="q4-cloner-review-more">Last provision: ' + prov.created.length + ' created' + (perrs ? ' • ' + perrs + ' errors' : '') + '</div>';
        }
        if (!html) {
          pageProgress.hidden = true;
          pageProgress.innerHTML = '';
          return;
        }
        pageProgress.hidden = false;
        pageProgress.innerHTML = html;
        pageProgress.querySelectorAll('[data-fab-page]').forEach(el => {
          el.addEventListener('click', async (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const a = el.getAttribute('data-fab-page');
            try {
              if (a === 'cancel-crawl') {
                await window.Q4Page.cancelCrawl();
                try { window.Q4Page.hideOverlay(); } catch (_) {}
                Q4Cloner.showToast('Crawl cancelled. Contents already copied are kept.', 'success');
              } else if (a === 'cancel-paste') {
                await window.Q4Page.cancelPasteState();
                try { window.Q4Page.hideOverlay(); } catch (_) {}
                Q4Cloner.showToast('Paste cancelled. Progress so far is kept.', 'success');
              } else if (a === 'resume-paste') {
                const r = await Q4Cloner.maybeResumePagePaste();
                if (!r || !r.resumed) Q4Cloner.showToast('Nothing to resume.', 'warn');
              }
              await updatePageProgressLocal();
            } catch (e2) {
              Q4Cloner.showToast(e2.message || 'Action failed', 'warn');
            }
          });
        });
      } catch (_) {}
    }
    this._updatePageProgress = updatePageProgressLocal;
    try { updatePageProgressLocal(); } catch (_) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        if (!this._pageProgressListenerInstalled) {
          this._pageProgressListenerInstalled = true;
          chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && (changes.q4_page_crawl || changes.q4_page_snapshot || changes.q4_page_paste)) {
              try { updatePageProgressLocal(); } catch (_) {}
            }
          });
        }
      }
    } catch (_) {}

    // v0.7.2: page skipped badge (⚠ N) — click locates the first pending field.
    function pageActiveMissed(report) {
      return ((report && report.missed) || []).filter(m => !m.dismissed && m.panel !== 'modules');
    }
    function updatePageSkippedBadgeLocal(report) {
      const existing = panel.querySelector('#q4ClonerPageSkippedBadge');
      if (existing) existing.remove();
      const active = pageActiveMissed(report);
      if (!active.length || !btnPastePage) return;
      const b = document.createElement('span');
      b.className = 'q4-cloner-badge q4-cloner-badge-warn';
      b.id = 'q4ClonerPageSkippedBadge';
      b.textContent = '⚠ ' + active.length + ' page skipped';
      b.title = 'Click to locate the first skipped page field (full list in popup Page tab)';
      b.addEventListener('click', async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const first = active[0];
        if (first && first.id) {
          try {
            const r = await Q4Cloner.pageLocate(first.id);
            if (!r || !r.ok) Q4Cloner.showToast((r && r.reason) || 'Field not found on this page.', 'warn');
          } catch (e2) {
            Q4Cloner.showToast(e2.message || 'Locate failed', 'warn');
          }
        }
      });
      panel.appendChild(b);
    }
    this._updatePageSkippedBadge = updatePageSkippedBadgeLocal;
    try {
      const savedPage = await this.getStorage('q4_page_snapshot');
      if (savedPage && savedPage.lastPaste) updatePageSkippedBadgeLocal(savedPage.lastPaste);
    } catch (_) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        if (!this._pageSnapshotListenerInstalled) {
          this._pageSnapshotListenerInstalled = true;
          chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && changes.q4_page_snapshot) {
              const snap = changes.q4_page_snapshot.newValue;
              // Unmark controls dismissed elsewhere (popup/tooltip).
              try {
                const prevMissed = (((changes.q4_page_snapshot.oldValue || {}).lastPaste || {}).missed) || [];
                const prevActive = new Set(prevMissed.filter(m => !m.dismissed).map(m => m.id));
                (((snap || {}).lastPaste || {}).missed || []).forEach(m => {
                  if (m.dismissed && m.id && prevActive.has(m.id) && window.Q4Page) {
                    const el = document.getElementById(m.id) || (document.getElementsByName(m.id) || [])[0];
                    if (el) window.Q4Page.unmarkMissed(el.parentElement && m.kind === 'radio' ? el.parentElement : el);
                  }
                });
              } catch (_) {}
              updatePageSkippedBadgeLocal((snap && snap.lastPaste) || null);
            }
          });
        }
      }
    } catch (_) {}

    // v0.6.2: skipped-report review panel inside the FAB
    const review = document.createElement('div');
    review.className = 'q4-cloner-review';
    review.hidden = true;
    panel.appendChild(review);

    function escHtml(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function activeMissed(report) {
      return ((report && report.missed) || []).filter(m => !m.dismissed);
    }

    /** Storage-only dismiss; onChanged refreshes badge/review and unmarks in-page fields. */
    async function dismissReportItems(predicate) {
      const snap = await Q4Cloner.getStorage('q4_branding_snapshot');
      const rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return 0;
      let changed = 0;
      rep.missed.forEach(m => { if (!m.dismissed && predicate(m)) { m.dismissed = true; changed++; } });
      if (changed) await Q4Cloner.setStorage('q4_branding_snapshot', snap);
      return changed;
    }

    function renderReview(report) {
      const active = activeMissed(report);
      if (!active.length) {
        review.hidden = true;
        review.innerHTML = '';
        return;
      }
      review.hidden = false;
      const byPanel = {};
      report.missed.forEach(m => {
        if (m.dismissed) return;
        const k = m.panel || 'unknown';
        if (!byPanel[k]) byPanel[k] = [];
        byPanel[k].push(m);
      });
      let html = '<div class="q4-cloner-review-head">⚠ Last paste: ' + ((report && report.applied) || 0) + ' applied, ' +
        active.length + ' skipped — review manually</div>';
      html += '<div class="q4-cloner-review-actions"><span class="q4-cloner-review-dismiss" data-review-action="dismiss-all" title="Dismiss every remaining skipped item">Dismiss all</span></div>';
      Object.keys(byPanel).forEach(pid => {
        const act = byPanel[pid].filter(m => !m.dismissed);
        if (!act.length) return;
        html += '<div class="q4-cloner-review-panel-row"><span class="q4-cloner-review-panel">' + escHtml(pid) + ' (' + act.length + ')</span>' +
          '<span class="q4-cloner-review-dismiss" data-review-action="dismiss-panel" data-panel="' + escHtml(pid) + '" title="Dismiss all remaining items of this panel">Dismiss</span></div>';
        act.forEach(m => {
          html += '<div class="q4-cloner-review-item"' +
            (m.id ? ' data-locate-panel="' + escHtml(pid) + '" data-locate-id="' + escHtml(m.id) + '"' : '') + '>' +
            '<span class="q4-cloner-review-label">' + escHtml(m.label || m.id || 'field') +
              (m.wanted ? '<span class="q4-cloner-review-wanted">copied: ' + escHtml(String(m.wanted).slice(0, 40)) + '</span>' : '') +
            '</span>' +
            '<span class="q4-cloner-review-item-close" data-review-action="dismiss-item" data-panel="' + escHtml(pid) + '" data-label="' + escHtml(m.label || '') + '"' +
            (m.id ? ' data-id="' + escHtml(m.id) + '"' : '') + ' title="Dismiss this item">✕</span>' +
            '</div>';
        });
        const hid = byPanel[pid].length - act.length;
        if (hid > 0) html += '<div class="q4-cloner-review-more">… ' + hid + ' dismissed (see popup)</div>';
      });
      review.innerHTML = html;

      // Locate on item click (dismiss buttons stopPropagation)
      review.querySelectorAll('[data-locate-id]').forEach(el => {
        el.addEventListener('click', async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          try {
            const r = await Q4Cloner.brandingLocate(el.getAttribute('data-locate-panel'), el.getAttribute('data-locate-id'));
            if (!r || !r.ok) Q4Cloner.showToast((r && r.error) || 'Field not found on this page.', 'warn');
          } catch (e2) {
            Q4Cloner.showToast(e2.message || 'Locate failed', 'warn');
          }
        });
      });
      // Dismiss actions (item / panel / all)
      review.querySelectorAll('[data-review-action]').forEach(el => {
        el.addEventListener('click', async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const a = el.getAttribute('data-review-action');
          if (a === 'dismiss-item') {
            const pid = el.getAttribute('data-panel');
            const lab = el.getAttribute('data-label');
            const fid = el.getAttribute('data-id');
            await dismissReportItems(m => {
              if (m.dismissed || m.panel !== pid) return false;
              if (fid) return m.id === fid;
              return (m.label || '') === lab;
            });
          } else if (a === 'dismiss-panel') {
            const pid = el.getAttribute('data-panel');
            await dismissReportItems(m => !m.dismissed && m.panel === pid);
          } else if (a === 'dismiss-all') {
            await dismissReportItems(() => true);
          }
        });
      });
    }

    /** Unmark in-page elements for items dismissed between old/new snapshots. */
    function unmarkDismissedElements(prevSnap, nextSnap) {
      try {
        const prevActive = new Set(((((prevSnap || {}).lastPaste || {}).missed) || [])
          .filter(m => !m.dismissed)
          .map(m => (m.panel || '') + '|' + (m.id || '') + '|' + (m.label || '')));
        ((((nextSnap || {}).lastPaste || {}).missed) || []).forEach(m => {
          if (m.dismissed && m.id && prevActive.has((m.panel || '') + '|' + (m.id || '') + '|' + (m.label || ''))) {
            const el = document.getElementById(m.id);
            if (el && window.Q4Branding && window.Q4Branding.unmarkMissed) window.Q4Branding.unmarkMissed(el);
          }
        });
      } catch (_) {}
    }

    function updateSkippedBadgeLocal(report) {
      const existing = panel.querySelector('#q4ClonerSkippedBadge');
      if (existing) existing.remove();
      const active = activeMissed(report);
      if (active.length) {
        const b = document.createElement('span');
        b.className = 'q4-cloner-badge q4-cloner-badge-warn';
        b.id = 'q4ClonerSkippedBadge';
        b.textContent = '⚠ ' + active.length + ' skipped';
        b.title = 'Click to review skipped fields';
        b.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          review.hidden = !review.hidden;
        });
        panel.appendChild(b);
      }
      renderReview(report);
    }

    // expose for brandingInject + storage.onChanged
    this._updateSkippedBadge = updateSkippedBadgeLocal;

    // initial state (report persisted by a previous paste, possibly another tab)
    try {
      const saved = await this.getStorage('q4_branding_snapshot');
      if (saved && saved.lastPaste) updateSkippedBadgeLocal(saved.lastPaste);
    } catch (_) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && changes.q4_branding_snapshot) {
            unmarkDismissedElements(changes.q4_branding_snapshot.oldValue, changes.q4_branding_snapshot.newValue);
            const snap = changes.q4_branding_snapshot.newValue;
            updateSkippedBadgeLocal((snap && snap.lastPaste) || null);
          }
        });

    // v0.8.6: bulk run row (scan/inactivate) — status + Cancel/Resume, so a run
    // is controllable with the popup closed. Hidden unless a run is active.
    const bulkRow = document.createElement('div');
    bulkRow.className = 'q4-cloner-bulkrow';
    bulkRow.id = 'q4ClonerBulkRow';
    bulkRow.hidden = true;
    bulkRow.innerHTML =
      '<span class="q4-cloner-badge" id="q4ClonerBulkStatus">Bulk</span>' +
      '<button type="button" class="q4-cloner-btn" id="q4ClonerBulkResume" title="Resume bulk run">Resume</button>' +
      '<button type="button" class="q4-cloner-btn" id="q4ClonerBulkCancel" title="Cancel bulk run (progress kept)">Cancel</button>';
    panel.appendChild(bulkRow);

    const bulkStatus = bulkRow.querySelector('#q4ClonerBulkStatus');
    const bulkResume = bulkRow.querySelector('#q4ClonerBulkResume');
    const bulkCancel = bulkRow.querySelector('#q4ClonerBulkCancel');

    async function refreshBulkRow() {
      try {
        const st = await Q4Cloner.getStorage('q4_bulk_inact_state');
        const sc = await Q4Cloner.getStorage('q4_bulk_inact_scan');
        let label = null;
        if (st && st.phase) {
          const done = (st.done || []).length;
          const errs = Object.keys(st.errors || {}).length;
          const runScope = st.scope === 'single' && st.scopePage != null ? ` (page ${st.scopePage})` : '';
          label = (st.phase === 'verify' ? 'Verifying' : 'Inactivating') + ' ' + done + '/' + (st.total || '?') + runScope + (errs ? ' • ' + errs + ' failed' : '');
        } else if (sc && !sc.done) {
          const t = sc.totals || { pending: 0, inactivated: 0 };
          label = 'Scanning… ' + (t.pending + t.inactivated) + ' rows';
        }
        if (!label) {
          bulkRow.hidden = true;
          return false;
        }
        bulkStatus.textContent = 'Bulk: ' + label;
        bulkRow.hidden = false;
        return true;
      } catch (_) {}
      return false;
    }

    bulkCancel.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        if (window.Q4BulkInact) {
          await window.Q4BulkInact.cancelInactState();
          await window.Q4BulkInact.cancelScan();
          try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
        } else {
          await Q4Cloner.setStorage('q4_bulk_inact_state', null);
          await Q4Cloner.setStorage('q4_bulk_inact_scan', null);
        }
        Q4Cloner.showToast('Bulk run cancelled. Progress so far is kept.', 'success');
        await refreshBulkRow();
      } catch (err) {
        Q4Cloner.showToast(err.message || 'Cancel failed', 'warn');
      }
    });

    bulkResume.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        if (window.Q4BulkInact && window.Q4BulkInact.resumeBulk) {
          const r = await window.Q4BulkInact.resumeBulk();
          if (!r || !r.resumed) Q4Cloner.showToast('Nothing to resume.', 'warn');
        } else {
          Q4Cloner.showToast('Bulk module not loaded. Reload the page.', 'warn');
        }
        await refreshBulkRow();
      } catch (err) {
        Q4Cloner.showToast(err.message || 'Resume failed', 'warn');
      }
    });

    try { refreshBulkRow(); } catch (_) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        if (!Q4Cloner._bulkRowListenerInstalled) {
          Q4Cloner._bulkRowListenerInstalled = true;
          chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'local' && (changes.q4_bulk_inact_state || changes.q4_bulk_inact_scan || changes.q4_bulk_inact_last)) {
              try { refreshBulkRow(); } catch (_) {}
            }
          });
        }
      }
    } catch (_) {}
    // v0.8.7: with a bulk run active, load OPEN so Cancel/Resume/progress
    // are visible on every run navigation (default stays closed otherwise).
    try {
      refreshBulkRow().then((active) => {
        if (active && !isExpanded) openPanel();
      }).catch(() => {});
    } catch (_) {}
      }
    } catch (_) {}
  }
};

// Global export for window context
if (typeof window !== 'undefined') {
  window.Q4Cloner = Q4Cloner;
}

// Initialize Toolbar when page is ready
if (typeof document !== 'undefined') {
  const bootPageFlows = () => {
    // v0.7.8: route Save clicks through the MAIN world (javascript: hrefs).
    try {
      if (window.Q4Page && window.Q4Page.setSaveImpl) {
        window.Q4Page.setSaveImpl(() => Q4Cloner.mainWorldSave());
      }
    } catch (_) {}
    // v0.7.13 Fio de Ariadne: boot breadcrumb (filter console by [cola:page-paste]).
    try { console.log('[cola:page-paste][boot] ' + (window.location.href || '').slice(0, 140)); } catch (_) {}
    // Paste first (destructive ops take precedence); crawl only if paste
    // didn't take over this load (navigated/waiting mean it did).
    (async () => {
      // v0.7.9: no more silent gaps — re-show the overlay immediately while
      // a crawl/paste run is active; step handlers overwrite the sub text.
      try {
        if (window.Q4Page) {
          const P = window.Q4Page;
          const ownsRun = (key, state) => {
            try {
              if (typeof window !== 'undefined' && window.Q4TabBinding) return window.Q4TabBinding.owns(key, state);
            } catch (_) {}
            return true;
          };
          const crawl = await P.getCrawlState();
          // v0.7.10: only with pending items — an empty queue means finalize
          // is imminent (which hides the overlay); never orphan a spinner.
          // v0.12.4: only on the owner tab — other tabs must stay quiet.
          if (crawl && crawl.queue && crawl.queue.length && ownsRun('q4_page_crawl', crawl)) {
            const done = (crawl.done || []).length;
            P.showOverlay('Copying module contents. Please wait…',
              'Resuming — ' + done + '/' + (crawl.total || '?') + ' done. Do not close this tab.');
          } else {
            const ps = await P.getPasteState();
            // v0.7.10: only with pending work (same orphan-spinner guard).
            // v0.12.4: only on the owner tab.
            const psPending = ps && ps.phase &&
              ownsRun('q4_page_paste', ps) &&
              ((ps.phase === 'inactivate' && (ps.queue || []).length) ||
               (ps.phase === 'create' && (ps.createQueue || []).length) ||
               (ps.phase !== 'inactivate' && ps.phase !== 'create'));
            if (psPending) {
              const label = ps.phase === 'mother-save' ? 'Saving page properties before modules'
                : (ps.phase === 'inactivate' ? 'Inactivating existing modules'
                : (ps.phase === 'create' ? 'Creating modules' : ps.phase));
              const done = (ps.done || []).length;
              const last = (ps.trace || []).length ? ps.trace[ps.trace.length - 1].msg : '';
              let elapsed = '';
              try {
                if (ps.startedAt) {
                  const s = Math.max(0, Math.round((Date.now() - new Date(ps.startedAt).getTime()) / 1000));
                  elapsed = ' • ' + Math.floor(s / 60) + 'm' + String(s % 60).padStart(2, '0');
                }
              } catch (_) {}
              P.showOverlay(label + '. Please wait…',
                'Resuming — ' + done + '/' + (ps.total || '?') + ' done' + (last ? ' — ' + String(last).slice(0, 90) : '') + elapsed + '. Do not close this tab.');
            }
          }
        }
      } catch (_) {}
      try {
        const r = await Q4Cloner.maybeResumePagePaste();
        if (r && (r.navigated || r.waiting)) return;
      } catch (_) {}
      try { await Q4Cloner.maybeResumePageCrawl(); } catch (_) {}
      try {
        const r = await Q4Cloner.maybeResumePersonBulk();
        if (r && (r.navigated || r.finished)) return;
      } catch (_) {}
      try {
        const rp = await Q4Cloner.maybeResumePersonBulkPaste();
        if (rp && (rp.navigated || rp.waiting || rp.finished)) return;
      } catch (_) {}
    })();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { Q4Cloner.injectToolbar(); bootPageFlows(); });
  } else {
    Q4Cloner.injectToolbar();
    bootPageFlows();
  }

  // Fallback observer for dynamic DOM loads (FAB only; skipped in dock mode)
  const observer = new MutationObserver(() => {
    if (Q4Cloner._shellMode === 'dock') return;
    if (!document.querySelector('.q4-cloner-fab-wrapper') && document.querySelector('div[id*="_divEdit"]')) {
      Q4Cloner.injectToolbar();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  // v0.8.1: bulk resume is owned SOLELY by bulk-inactivate.js self-boot
  // (content.js executes first, when Q4BulkInact is still undefined).
}

// Listen for messages from the extension popup (if in extension environment)
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'EXTRACT_MODULE') {
      (async () => {
        const data = await Q4Cloner.extractData();
        await Q4Cloner.saveToHistory(data);
        sendResponse({ success: true, data });
      })();
      return true; // async
    } else if (request.action === 'INJECT_MODULE') {
      (async () => {
        const result = await Q4Cloner.injectData(request.data);
        sendResponse(result);
      })();
      return true;
    } else if (request.action === 'PING') {
      sendResponse({ success: true, isEditPage: !!document.querySelector('div[id*="_divEdit"]') });
    } else if (request.action === 'BRANDING_PING') {
      sendResponse({ success: true, isBrandingPage: Q4Cloner.isBrandingPage() });
    } else if (request.action === 'BRANDING_LOCATE') {
      (async () => {
        try {
          if (typeof window !== 'undefined' && window.Q4Branding) {
            const r = await window.Q4Branding.locateField(request.panel, request.id);
            if (r && r.ok) sendResponse({ success: true });
            else {
              const msg = (r && r.reason) || 'Field not found.';
              Q4Cloner.showToast(msg, 'warn');
              sendResponse({ success: false, error: msg });
            }
          } else sendResponse({ success: false, error: 'Branding module not loaded.' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true;
    } else if (request.action === 'BRANDING_EXTRACT') {
      (async () => {
        try {
          const snap = await Q4Cloner.brandingExtract(request.selection);
          sendResponse({ success: true, data: snap });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BRANDING_INJECT') {
      (async () => {
        try {
          const result = await Q4Cloner.brandingInject(request.data, request.selection);
          sendResponse(result);
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true;
    } else if (request.action === 'PAGE_PING') {
      sendResponse({ success: true, isPageEditPage: Q4Cloner.isPageEditPage() });
    } else if (request.action === 'PAGE_EXTRACT') {
      (async () => {
        try {
          const snap = await Q4Cloner.pageExtract();
          sendResponse({ success: true, data: snap });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_INJECT') {
      (async () => {
        try {
          const result = await Q4Cloner.pageInject(request.data, request.selection);
          sendResponse(result);
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_LOCATE') {
      (async () => {
        try {
          const r = await Q4Cloner.pageLocate(request.id);
          if (r && r.ok) sendResponse({ success: true });
          else {
            const msg = (r && r.reason) || 'Field not found.';
            Q4Cloner.showToast(msg, 'warn');
            sendResponse({ success: false, error: msg });
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_CRAWL_START') {
      (async () => {
        try {
          if (!window.Q4Page) throw new Error('Page module not loaded. Reload the page.');
          const st = await window.Q4Page.startCrawl(request.owner || null);
          sendResponse({ success: true, total: st.total });
          const first = st.queue[0];
          setTimeout(() => { try { window.location.href = first.href; } catch (_) {} }, 400);
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_CRAWL_STATUS') {
      (async () => {
        try {
          if (!window.Q4Page) throw new Error('Page module not loaded.');
          sendResponse({ success: true, state: await window.Q4Page.getCrawlState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_CRAWL_CANCEL') {
      (async () => {
        try {
          if (window.Q4Page) await window.Q4Page.cancelCrawl();
          try { window.Q4Page.hideOverlay(); } catch (_) {}
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_CRAWL_CLAIM') {
      // v0.12.4: adopt the crawl into this tab (popup "Retomar aqui").
      (async () => {
        try {
          if (!window.Q4Page || !window.Q4Page.claimCrawl) throw new Error('Page module not loaded. Reload the page.');
          await window.Q4Page.claimCrawl(request.owner || null);
          let r = { resumed: false, reason: '' };
          try { r = await Q4Cloner.maybeResumePageCrawl(); } catch (_) {}
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_PASTE_MODULES_START') {
      (async () => {
        try {
          if (!window.Q4Page) throw new Error('Page module not loaded. Reload the page.');
          const st = await window.Q4Page.startModulesPaste(request.selection, request.owner || null,
            { savePropsFirst: !!request.savePropsFirst });
          sendResponse({ success: true, phase: st.phase, total: st.total });
          if (st.phase === 'inactivate' && st.queue.length) {
            const first = st.queue[0];
            setTimeout(() => { try { window.location.href = first.href; } catch (_) {} }, 400);
          } else {
            // Fresh page (nothing to inactivate): finalize inline.
            try { await Q4Cloner.maybeResumePagePaste(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_PASTE_STATUS') {
      (async () => {
        try {
          if (!window.Q4Page) throw new Error('Page module not loaded.');
          sendResponse({ success: true, state: await window.Q4Page.getPasteState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_PASTE_CANCEL') {
      (async () => {
        try {
          if (window.Q4Page) await window.Q4Page.cancelPasteState();
          try { window.Q4Page.hideOverlay(); } catch (_) {}
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_PASTE_RESUME') {
      // v0.7.7: manual recovery lever — re-run the paste machine now.
      (async () => {
        try {
          try { window.__q4pagePasteRunning = false; } catch (_) {}
          const r = await Q4Cloner.maybeResumePagePaste();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PAGE_PASTE_CLAIM') {
      // v0.12.4: adopt the modules paste into this tab (popup "Retomar aqui").
      (async () => {
        try {
          if (!window.Q4Page || !window.Q4Page.claimPaste) throw new Error('Page module not loaded. Reload the page.');
          try { window.__q4pagePasteRunning = false; } catch (_) {}
          await window.Q4Page.claimPaste(request.owner || null);
          const r = await Q4Cloner.maybeResumePagePaste();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_PING') {
      sendResponse({ success: true, isPersonEditPage: Q4Cloner.isPersonEditPage(), isPersonListPage: !!(window.Q4Person && window.Q4Person.isPersonListPage && window.Q4Person.isPersonListPage()) });
    } else if (request.action === 'PERSON_EXTRACT') {
      (async () => {
        try {
          const snap = await Q4Cloner.personExtract();
          sendResponse({ success: true, data: snap });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_INJECT') {
      (async () => {
        try {
          const result = await Q4Cloner.personInject(request.data);
          sendResponse(result);
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_EXPORT_ZIP') {
      (async () => {
        try {
          const zip = await Q4Cloner.personExportZip(request.data);
          sendResponse({ success: true, data: zip });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_START') {
      (async () => {
        try {
          const state = await Q4Cloner.personBulkStart(request.owner || null);
          sendResponse({ success: true, total: state.total, department: state.department });
          // Fire-and-continue: stepping navigates (response already sent).
          try {
            const r = await Q4Cloner.maybeResumePersonBulk();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Department copy failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_STATUS') {
      (async () => {
        try {
          if (!window.Q4Person) throw new Error('Person module not loaded.');
          sendResponse({ success: true, bulk: await window.Q4Person.getBulkState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_CANCEL') {
      (async () => {
        try {
          if (window.Q4Person) await window.Q4Person.cancelBulk();
          else await Q4Cloner.setStorage('q4_person_bulk', null);
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_RESUME') {
      (async () => {
        try {
          try { window.__q4personBulkRunning = false; } catch (_) {}
          const r = await Q4Cloner.maybeResumePersonBulk();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_CLAIM') {
      // v0.12.4: adopt the department copy into this tab.
      (async () => {
        try {
          if (!window.Q4Person || !window.Q4Person.claimBulk) throw new Error('Person module not loaded. Reload the page.');
          try { window.__q4personBulkRunning = false; } catch (_) {}
          await window.Q4Person.claimBulk(request.owner || null);
          const r = await Q4Cloner.maybeResumePersonBulk();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_EXPORT_ZIP') {
      (async () => {
        try {
          const zip = await Q4Cloner.personBulkExportZip();
          sendResponse({ success: true, data: zip });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_PASTE_START') {
      (async () => {
        try {
          const state = await Q4Cloner.personBulkPasteStart(request.owner || null);
          sendResponse({ success: true, total: state.total, department: state.department });
          // Fire-and-continue: the AddNew submit navigates (response already sent).
          try {
            const r = await Q4Cloner.maybeResumePersonBulkPaste();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Department paste failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_PASTE_STATUS') {
      (async () => {
        try {
          if (!window.Q4Person) throw new Error('Person module not loaded.');
          sendResponse({ success: true, paste: await window.Q4Person.getBulkPasteState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_PASTE_CANCEL') {
      (async () => {
        try {
          if (window.Q4Person) await window.Q4Person.cancelBulkPaste();
          else await Q4Cloner.setStorage('q4_person_paste', null);
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_PASTE_RESUME') {
      (async () => {
        try {
          try { window.__q4personBulkPasteRunning = false; } catch (_) {}
          const r = await Q4Cloner.maybeResumePersonBulkPaste();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'PERSON_BULK_PASTE_CLAIM') {
      // v0.12.4: adopt the department paste into this tab.
      (async () => {
        try {
          if (!window.Q4Person || !window.Q4Person.claimBulkPaste) throw new Error('Person module not loaded. Reload the page.');
          try { window.__q4personBulkPasteRunning = false; } catch (_) {}
          await window.Q4Person.claimBulkPaste(request.owner || null);
          const r = await Q4Cloner.maybeResumePersonBulkPaste();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    }
     else if (request.action === 'BULK_PING') {
      try {
        if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
        const g = window.Q4BulkInact.findListGrid();
        sendResponse({ success: true, isListPage: !!g.table, error: g.error || null });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'BULK_SCAN_START') {
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
          await window.Q4BulkInact.startScan(request.owner || null);
          sendResponse({ success: true, started: true });
          // Fire-and-forget: stepping navigates (response already sent).
          try {
            const r = await window.Q4BulkInact.scanStep();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Scan failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_SCAN_STATUS') {
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded.');
          sendResponse({ success: true, scan: await window.Q4BulkInact.getScan() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_SCAN_CANCEL') {
      (async () => {
        try {
          if (window.Q4BulkInact) {
            await window.Q4BulkInact.cancelScan();
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_INACTIVATE_START') {
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
          const st = await window.Q4BulkInact.startInactivate(request.owner || null);
          sendResponse({ success: true, total: st.total });
          // Fire-and-forget: stepping navigates (response already sent).
          try {
            const r = await window.Q4BulkInact.resumeBulk();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Inactivate failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_INACTIVATE_STATUS') {
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded.');
          sendResponse({ success: true, state: await window.Q4BulkInact.getInactState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_INACTIVATE_CANCEL') {
      (async () => {
        try {
          if (window.Q4BulkInact) {
            await window.Q4BulkInact.cancelInactState();
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_REACTIVATE_START') {
      // v0.12.0: re-activate the recorded items of the last inactivate run.
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
          const st = await window.Q4BulkInact.startReactivate(request.owner || null, request.items || []);
          sendResponse({ success: true, total: st.total });
          // Fire-and-forget: stepping navigates (response already sent).
          try { await window.Q4BulkInact.resumeBulk(); }
          catch (stepErr) {
            try { Q4Cloner.showToast('Re-activate failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_REACTIVATE_STATUS') {
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded.');
          sendResponse({ success: true, state: await window.Q4BulkInact.getReactState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_REACTIVATE_CANCEL') {
      (async () => {
        try {
          if (window.Q4BulkInact) {
            await window.Q4BulkInact.cancelReactState();
            try { window.Q4BulkInact.hideOverlay(); } catch (_) {}
          }
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_RESUME') {
      // v0.8.5: manual recovery lever — re-run scan/inactivate resume now.
      (async () => {
        try {
          if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
          const r = await window.Q4BulkInact.resumeBulk();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_CLAIM') {
      // v0.12.4: adopt the bulk scan/inactivate run into this tab.
      (async () => {
        try {
          if (!window.Q4BulkInact || !window.Q4BulkInact.claimBulk) throw new Error('Bulk module not loaded. Reload the page.');
          await window.Q4BulkInact.claimBulk(request.owner || null);
          const r = await window.Q4BulkInact.resumeBulk();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_PING') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded. Reload the page.');
        sendResponse({
          success: true,
          isFaqListPage: !!window.Q4Faq.isFaqListPage(),
          isFaqEditPage: !!window.Q4Faq.isFaqEditPage(),
          isFaqNewPage: !!window.Q4Faq.isFaqNewPage(),
          isFaqQuestionPage: !!window.Q4Faq.isFaqQuestionPage(),
          isCmsFaqPage: !!window.Q4Faq.isCmsFaqPage()
        });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PAGE_INFO') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
        sendResponse({ success: true, result: window.Q4Faq.getPageInfo() });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_SNAPSHOT') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.getSnapshot() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_SELECTION_GET') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.getSelection() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_SELECTION_SET') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.setSelection(request.selection || null) });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_CAPTURE_APPLY') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.applyCapture(request.capture || {}, request.opts || {}) });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_SOURCE_SWITCH') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.switchSource(request.id) });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_SOURCE_REMOVE') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.removeSource(request.id || null) });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_CLEAR') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.clearSnapshot(request.opts || {}) });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_PENDING_GET') {
      try {
        sendResponse({ success: true, result: window.Q4Faq ? window.Q4Faq.getPendingPick() : null });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PENDING_APPLY') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.applyPendingPick() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_PENDING_DISCARD') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.discardPendingPick() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_EXPAND_ALL') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          await window.Q4Faq.expandAll();
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_DETECT') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
        sendResponse({ success: true, result: window.Q4Faq.detectOriginGroups() });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PICK_START') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
        sendResponse({ success: true, result: window.Q4Faq.startPicker(request.opts || null) });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PICK_CANCEL') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
        sendResponse({ success: true, result: window.Q4Faq.cancelPicker() });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PICK_STATE') {
      try {
        sendResponse({ success: true, picking: !!(window.Q4Faq && window.Q4Faq.isPicking && window.Q4Faq.isPicking()) });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_FIND_LISTS') {
      try {
        if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
        sendResponse({ success: true, lists: window.Q4Faq.findExistingLists() });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'FAQ_PLAN') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, plan: await window.Q4Faq.buildPlan() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_BUILD_START') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded. Reload the page.');
          const r = await window.Q4Faq.startBuild(request.owner || null);
          sendResponse({ success: true, total: r.total, queue: r.queue });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_RESUME') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.resumeRun() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_CANCEL') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          sendResponse({ success: true, result: await window.Q4Faq.cancelRun() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'FAQ_CLAIM') {
      (async () => {
        try {
          if (!window.Q4Faq) throw new Error('FAQ module not loaded.');
          await window.Q4Faq.claimRun(request.owner || null);
          sendResponse({ success: true, result: await window.Q4Faq.resumeRun() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    }
    return true;
  });
}

// Auto-inject MAIN bridge early (for file:// and to warm up)
if (typeof document !== 'undefined') {
  try { Q4Cloner._ensureMainBridge(); } catch (_) {}
}
