/**
 * Cola - Page cloner (v0.7.0)
 * Runs in the content-script isolated world. Handles the Legacy CMS
 * page editor (edit-page), whose properties live in:
 *   .Body > .BodyInner > .AdminContent > .AdminContentDiv1 .edit-page > .left-half > dl
 * (fixture: -sources/page/edit-page.html, 24 dt labels).
 *
 * v0.7.0 scope: detection + READ-ONLY extraction of page properties.
 * Paste (inject), overlay, skipped report and modules crawl land in
 * 0.7.1+ on the same feat/page-clone line.
 *
 * Storage keys (deliberately separate from module + branding clipboards):
 *   q4_page_snapshot  - last copied snapshot
 *   q4_page_selection - { props:true, modules:true } (both checked by default)
 *
 * Snapshot shape (0.7.0):
 *   { version, scope:'page', url, projectId, extractedAt,
 *     properties:{ label, fields:{ <key>: field }, skipped:[...], count },
 *     modules:{ meta:[], data:{} }, counts:{ props, skipped, modules } }
 * Field shapes (keyed by control id, fallback to name):
 *   { k:'text',     label, value }
 *   { k:'select',   label, value, text, select2, options }
 *   { k:'textarea', label, value }
 *   { k:'radio',    label, name, value, options:[{value,checked}] }
 *   { k:'document', label, value }
 * Skipped entries: { key, label, reason } (readonly | hidden | empty | button-only)
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4Page) return;

  var SCOPE = 'page';
  var VERSION = '0.11.1';

  /** Canonical chain first, then pragmatic fallbacks (file:// fixture). */
  var DL_SELECTORS = [
    '.Body > .BodyInner > .AdminContent > .AdminContentDiv1 .edit-page > .left-half > dl',
    '.AdminContentDiv1 .edit-page > .left-half > dl',
    'div[id*="_divEdit"].edit-page .left-half > dl',
    '.edit-page > .left-half > dl',
    '.left-half > dl'
  ];

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function findPropsDL() {
    if (typeof document === 'undefined') return null;
    for (var i = 0; i < DL_SELECTORS.length; i++) {
      try {
        var el = document.querySelector(DL_SELECTORS[i]);
        if (el) return el;
      } catch (_) {}
    }
    return null;
  }

  function isPageEditPage() {
    return !!findPropsDL();
  }

  function projectId() {
    try {
      var hostname = window.location.hostname || '';
      var m = hostname.match(/^([^.]+)\.s4\.q4web\.com$/i);
      return m ? m[1] : (hostname ? hostname.split('.')[0] : '');
    } catch (_) { return ''; }
  }

  function controlKey(el) {
    if (!el) return null;
    return el.id || el.name || null;
  }

  function isEffectivelyHidden(el) {
    // Hidden dt/dd pairs use inline style="display: none" (Theme, Section Order).
    try {
      var n = el;
      while (n && n !== document.body) {
        if (n.getAttribute && typeof n.getAttribute === 'function') {
          var st = n.getAttribute('style') || '';
          if (/display\s*:\s*none/i.test(st)) return true;
        }
        if (n.tagName === 'DL' || n.tagName === 'BODY') break;
        n = n.parentElement;
      }
    } catch (_) {}
    return false;
  }

  function isReadOnly(el) {
    try {
      if (el.readOnly) return true;
      if (el.getAttribute && (el.hasAttribute('readonly') || el.getAttribute('readonly') !== null)) return true;
      if (el.disabled) return true;
    } catch (_) {}
    return false;
  }

  /** Best-effort visible text of a Select2-enhanced <select>. */
  function select2Text(select) {
    try {
      var id = select.id || '';
      if (id) {
        var rendered = document.getElementById('select2-' + id + '-container');
        if (rendered && norm(rendered.textContent)) return norm(rendered.textContent);
      }
      var wrap = select.parentElement;
      var hops = 0;
      while (wrap && hops < 4) {
        var r = wrap.querySelector ? wrap.querySelector('.select2-selection__rendered') : null;
        if (r && norm(r.textContent)) return norm(r.textContent);
        wrap = wrap.parentElement;
        hops++;
      }
    } catch (_) {}
    return null;
  }

  function selectedOptionText(select) {
    try {
      if (select.selectedIndex >= 0 && select.options[select.selectedIndex]) {
        return norm(select.options[select.selectedIndex].text);
      }
    } catch (_) {}
    return '';
  }

  function optionSample(select, n) {
    var out = [];
    try {
      for (var i = 0; i < select.options.length && out.length < (n || 20); i++) {
        var t = norm(select.options[i].text);
        if (t) out.push(t);
      }
    } catch (_) {}
    return out;
  }

  /**
   * Extract one dt/dd pair. A dd may hold several controls (e.g. PageType
   * radios, document picker + thumbnail button); each control is keyed
   * separately under the shared dt label.
   */
  function extractPair(dt, dd, fields, skipped) {
    var label = '';
    try { label = norm(dt.textContent).slice(0, 120); } catch (_) {}
    if (!label) return;
    if (isEffectivelyHidden(dt) || isEffectivelyHidden(dd)) {
      skipped.push({ key: null, label: label, reason: 'hidden' });
      return;
    }

    var controls = [];
    try {
      controls = Array.prototype.slice.call(
        dd.querySelectorAll('input, select, textarea')
      ).filter(function (el) {
        var t = (el.getAttribute && el.getAttribute('type')) || el.type || '';
        t = String(t).toLowerCase();
        if (t === 'submit' || t === 'button' || t === 'image') return false;
        if (t === 'hidden') return false;
        return true;
      });
    } catch (_) { controls = []; }

    if (!controls.length) {
      skipped.push({ key: null, label: label, reason: 'empty' });
      return;
    }

    // Radio groups share one name: emit a single field per group.
    var seenRadio = {};
    controls.forEach(function (el) {
      try {
        var tag = (el.tagName || '').toLowerCase();
        var type = String(el.getAttribute ? (el.getAttribute('type') || el.type || '') : (el.type || '')).toLowerCase();
        var key = controlKey(el);

        if (type === 'radio') {
          var gname = el.name || key || label;
          if (seenRadio[gname]) return;
          seenRadio[gname] = true;
          var group = Array.prototype.slice.call(
            dd.querySelectorAll('input[type="radio"][name="' + String(gname).replace(/"/g, '') + '"]')
          );
          if (!group.length) group = [el];
          var checked = null;
          var opts = group.map(function (r) {
            var v = r.value != null ? String(r.value) : '';
            var c = !!r.checked;
            if (c) checked = v;
            return { value: v, checked: c };
          });
          fields[gname] = { k: 'radio', label: label, name: gname, value: checked, options: opts };
          return;
        }

        if (tag === 'select') {
          if (!key) { skipped.push({ key: null, label: label, reason: 'select without id/name' }); return; }
          var s2 = false;
          try { s2 = !!(el.classList && el.classList.contains('select2-hidden-accessible')); } catch (_) {}
          var text = selectedOptionText(el);
          var rendered = s2 ? select2Text(el) : null;
          fields[key] = {
            k: 'select', label: label, value: el.value != null ? String(el.value) : '',
            text: rendered || text, select2: s2, options: optionSample(el, 20)
          };
          return;
        }

        if (tag === 'textarea') {
          if (!key) { skipped.push({ key: null, label: label, reason: 'textarea without id/name' }); return; }
          if (isReadOnly(el)) { skipped.push({ key: key, label: label, reason: 'readonly' }); return; }
          fields[key] = { k: 'textarea', label: label, value: el.value != null ? String(el.value) : '' };
          return;
        }

        // input (text / number / checkbox-as-input / document picker)
        if (type === 'checkbox') {
          if (!key) return;
          fields[key] = { k: 'check', label: label, checked: !!el.checked };
          return;
        }
        if (!key) { skipped.push({ key: null, label: label, reason: 'input without id/name' }); return; }
        if (isReadOnly(el)) { skipped.push({ key: key, label: label, reason: 'readonly' }); return; }
        var isDoc = /txtDocument/i.test(key) || /thumbnail/i.test(label);
        fields[key] = {
          k: isDoc ? 'document' : 'text',
          label: label, value: el.value != null ? String(el.value) : ''
        };
      } catch (_) {}
    });
  }

  function extractProperties() {
    var dl = findPropsDL();
    if (!dl) return { label: 'Page properties', fields: {}, skipped: [], count: 0, error: 'properties dl not found' };
    var fields = {};
    var skipped = [];
    // NOTE: pairs may be wrapped in div/span groups inside the dl
    // (e.g. document pickers, Page Layout, Parent Section), so query ALL
    // descendant dt — never :scope > dt (v0.7.2 fix: nested selects missed).
    var dts = [];
    try { dts = Array.prototype.slice.call(dl.querySelectorAll('dt')); } catch (_) {}
    dts.forEach(function (dt) {
      var dd = null;
      try {
        var n = dt.nextElementSibling;
        while (n && n.tagName !== 'DD') {
          if (n.tagName === 'DT') break;
          n = n.nextElementSibling;
        }
        if (n && n.tagName === 'DD') dd = n;
      } catch (_) {}
      if (!dd) { skipped.push({ key: null, label: norm(dt.textContent).slice(0, 120), reason: 'no dd' }); return; }
      extractPair(dt, dd, fields, skipped);
    });
    // Radios living outside any dd (e.g. table.page-type between pairs).
    // Grouped by name; label from the nearest .control-label, fallback name.
    try {
      var seenRadio = {};
      Array.prototype.forEach.call(dl.querySelectorAll('input[type="radio"][name]'), function (r) {
        var gname = r.name;
        if (!gname || seenRadio[gname] || fields[gname]) return;
        seenRadio[gname] = true;
        var group = [];
        try { group = Array.prototype.slice.call(dl.querySelectorAll('input[type="radio"][name="' + gname.replace(/"/g, '') + '"]')); } catch (_) { group = [r]; }
        if (!group.length) group = [r];
        var glabel = gname;
        try {
          var scope = r.closest ? (r.closest('table') || r.closest('div') || dl) : dl;
          var lab = scope ? scope.querySelector('.control-label') : null;
          if (lab && norm(lab.textContent)) glabel = norm(lab.textContent).slice(0, 120);
        } catch (_) {}
        var checked = null;
        var opts = group.map(function (g) {
          var v = g.value != null ? String(g.value) : '';
          var c = !!g.checked;
          if (c) checked = v;
          return { value: v, checked: c };
        });
        fields[gname] = { k: 'radio', label: glabel, name: gname, value: checked, options: opts };
      });
    } catch (_) {}
    return { label: 'Page properties', fields: fields, skipped: skipped, count: Object.keys(fields).length };
  }

  function extractAll() {
    var props = extractProperties();
    var mods = listModules();
    var snap = {
      version: VERSION, scope: SCOPE, url: '', projectId: projectId(),
      extractedAt: new Date().toISOString(),
      properties: props,
      modules: { meta: mods.items, data: {} },
      counts: { props: props.count || 0, skipped: (props.skipped || []).length, modules: mods.active, modulesTotal: mods.items.length }
    };
    try { snap.url = window.location.href; } catch (_) {}
    return snap;
  }

  // ---------- modules discovery (v0.7.3, no navigation) ----------
  // The h2 determines the table: h2.childform-title span.title == "Modules"
  // → table#tblModuleInstances.child-table-container in the same block.
  // Rows: tr[id*="rtrModuleInstances"][id$="_trRow"]; skip rows containing
  // .badge-content--inactive; link per row:
  // a.grid-list-action-icon.grid-list-action-edit.

  function findModulesTable() {
    if (typeof document === 'undefined') return null;
    try {
      var spans = document.querySelectorAll('h2.childform-title span.title');
      for (var i = 0; i < spans.length; i++) {
        if (norm(spans[i].textContent) !== 'Modules') continue;
        var h2 = spans[i].closest ? spans[i].closest('h2') : null;
        var scope = (h2 && h2.parentElement) || document;
        var tbl = scope.querySelector ? scope.querySelector('table#tblModuleInstances') : null;
        if (tbl) return tbl;
      }
    } catch (_) {}
    try { return document.getElementById('tblModuleInstances'); } catch (_) { return null; }
  }

  function parseModuleHref(href) {
    var out = { href: href || null, itemId: null, workflowId: null, sectionId: null };
    if (!href) return out;
    try {
      var u = new URL(href, window.location.href);
      out.itemId = u.searchParams.get('ItemID');
      out.workflowId = u.searchParams.get('ItemWorkflowId');
      out.sectionId = u.searchParams.get('SectionId');
    } catch (_) {
      try {
        var m = href.match(/[?&]ItemID=([^&]+)/);
        if (m) out.itemId = decodeURIComponent(m[1]);
      } catch (_) {}
    }
    return out;
  }

  function listModules() {
    var tbl = findModulesTable();
    if (!tbl) return { items: [], active: 0, error: 'modules table not found' };
    var items = [];
    var rows = [];
    try { rows = Array.prototype.slice.call(tbl.querySelectorAll('tr[id*="rtrModuleInstances"]')); } catch (_) {}
    rows = rows.filter(function (tr) { return /_trRow$/.test(tr.id || ''); });
    rows.forEach(function (tr, idx) {
      var name = '';
      try {
        var nameEl = tr.querySelector('span[id*="lblModuleName"]');
        if (nameEl) name = norm(nameEl.textContent);
      } catch (_) {}
      var region = '';
      try {
        var regEl = tr.querySelector('span[id*="lblRegion"]');
        if (regEl) region = norm(regEl.textContent);
      } catch (_) {}
      var inactive = false;
      try { inactive = !!tr.querySelector('.badge-content--inactive'); } catch (_) {}
      var link = null, href = null;
      try {
        link = tr.querySelector('a.grid-list-action-icon.grid-list-action-edit');
        if (link) href = link.getAttribute('href');
      } catch (_) {}
      var parsed = parseModuleHref(href);
      items.push({
        rowId: tr.id || ('row' + idx),
        name: name || ('Module ' + (idx + 1)),
        region: region || '',
        inactive: inactive,
        href: parsed.href,
        itemId: parsed.itemId,
        workflowId: parsed.workflowId,
        sectionId: parsed.sectionId
      });
    });
    return { items: items, active: items.filter(function (m) { return !m.inactive; }).length };
  }

  // ---------- inject (v0.7.1) ----------

  function findControl(key) {
    if (!key) return null;
    try {
      var el = document.getElementById(key);
      if (el) return el;
      var byName = document.getElementsByName(key);
      if (byName && byName.length) return byName[0];
    } catch (_) {}
    return null;
  }

  function setNativeValue(el, value) {
    try {
      var proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.set === 'function') desc.set.call(el, value);
      else el.value = value;
    } catch (_) { el.value = value; }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    try { if (window.jQuery) window.jQuery(el).trigger('change'); } catch (_) {}
    // Keep Select2's visible label in sync (same trick as Q4Cloner.triggerChange).
    try {
      if (el.tagName === 'SELECT' && el.classList.contains('select2-hidden-accessible')) {
        var span = document.getElementById('select2-' + el.id + '-container');
        if (span && el.selectedIndex >= 0) {
          var opt = el.options[el.selectedIndex];
          span.textContent = opt.text;
          span.title = opt.text;
        }
      }
    } catch (_) {}
  }

  function highlight(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('q4-cloner-highlight');
      setTimeout(function () { try { el.classList.remove('q4-cloner-highlight'); } catch (_) {} }, 1500);
    } catch (_) {}
  }

  function readControl(key, kind) {
    var el = findControl(key);
    if (!el) return { present: false };
    try {
      if (kind === 'radio') {
        var group = document.getElementsByName(key);
        var checked = null;
        for (var i = 0; i < group.length; i++) if (group[i].checked) checked = group[i].value;
        return { present: true, value: checked };
      }
      if (el.tagName === 'SELECT') {
        var t = selectedOptionText(el);
        var r = null;
        try { if (el.classList.contains('select2-hidden-accessible')) r = select2Text(el); } catch (_) {}
        return { present: true, value: el.value, text: r || t };
      }
      if (el.type === 'checkbox') return { present: true, value: !!el.checked };
      return { present: true, value: el.value };
    } catch (_) { return { present: true, value: null }; }
  }

  /**
   * Inject page properties. Matching: id/name first, no label fallback
   * (keys ARE the ids, unlike module grid-lists). Returns
   * { applied, missed:[{panel:'properties',id,kind,label,wanted,got,reason}] }.
   */
  function injectProperties(snapshot) {
    var fields = (snapshot && snapshot.properties && snapshot.properties.fields) || {};
    var keys = Object.keys(fields);
    var applied = 0, missed = [], okKeys = [];
    var fuzzyApplied = {}; // v0.7.15: key → resolved option text for fuzzy matches
    function recordMissed(id, kind, label, wanted, got, reason) {
      missed.push({ panel: 'properties', id: id || null, kind: kind || 'other', label: label || id || 'field', wanted: wanted == null ? null : String(wanted), got: got == null ? null : String(got), reason: reason || '' });
    }
    keys.forEach(function (key) {
      var f = fields[key];
      if (!f || !f.k) { recordMissed(key, 'other', key, null, null, 'unknown shape'); return; }
      var label = f.label || key;
      if (f.k === 'text' || f.k === 'document' || f.k === 'textarea') {
        var el = findControl(key);
        if (!el) { recordMissed(key, f.k, label, f.value, null, 'control not in destination'); return; }
        if (isReadOnly(el)) { recordMissed(key, f.k, label, f.value, readControl(key).value, 'readonly in destination'); return; }
        setNativeValue(el, f.value == null ? '' : String(f.value));
        highlight(el);
        applied++;
        okKeys.push(key);
      } else if (f.k === 'select') {
        var sel = findControl(key);
        if (!sel || sel.tagName !== 'SELECT') { recordMissed(key, 'select', label, f.text || f.value, null, 'control not in destination'); return; }
        if (sel.disabled) { recordMissed(key, 'select', label, f.text || f.value, selectedOptionText(sel), 'disabled in destination'); return; }
        var prev = sel.value;
        // v0.7.15: shared matcher (exact → loose → closest-token).
        var sm = matchSelectOption(sel, f.value, f.text, false);
        var matched = sm.el;
        if (matched) {
          sel.value = matched.value;
          // Remember fuzzy resolutions: verify compares against what we set.
          if (sm.rule && sm.rule !== 'exact-value' && sm.rule !== 'exact-text') {
            fuzzyApplied[key] = norm(matched.text);
          }
        } else if (f.value !== undefined) {
          sel.value = f.value;
        }
        if (sel.selectedIndex === -1 || (matched && sel.value !== matched.value)) {
          try { sel.value = prev; } catch (_) {}
          recordMissed(key, 'select', label, f.text || f.value, selectedOptionText(sel),
            'option not available in destination (options: ' + moduleOptionSample(sel, 8).join(' | ') + ')');
        } else {
          setNativeValue(sel, sel.value);
          highlight(sel);
          applied++;
          okKeys.push(key);
        }
      } else if (f.k === 'radio') {
        var group = document.getElementsByName(f.name || key);
        if (!group || !group.length) { recordMissed(key, 'radio', label, f.value, null, 'control not in destination'); return; }
        var target = null;
        for (var i = 0; i < group.length; i++) {
          if (String(group[i].value) === String(f.value)) { target = group[i]; break; }
        }
        if (!target) { recordMissed(key, 'radio', label, f.value, readControl(f.name || key, 'radio').value, 'option not available in destination'); return; }
        if (!target.checked) {
          try { target.click(); } catch (_) { target.checked = true; }
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
        highlight(target.parentElement || target);
        applied++;
        okKeys.push(key);
      } else if (f.k === 'check') {
        var chk = findControl(key);
        if (!chk) { recordMissed(key, 'check', label, String(!!f.checked), null, 'control not in destination'); return; }
        chk.checked = !!f.checked;
        chk.dispatchEvent(new Event('change', { bubbles: true }));
        highlight(chk.parentElement || chk);
        applied++;
        okKeys.push(key);
      } else {
        recordMissed(key, f.k, label, null, null, 'unsupported (' + f.k + ')');
      }
    });
    // Post-paste verification: re-read everything that reported ok.
    okKeys.forEach(function (key) {
      var f = fields[key];
      var cur = readControl(key, f.k);
      if (!cur.present) {
        recordMissed(key, f.k, f.label || key, f.value != null ? f.value : f.text, null, 'missing after paste (verify)');
        return;
      }
      if (f.k === 'select') {
        // v0.7.15: fuzzy resolutions verify against what was actually set.
        var wantText = fuzzyApplied[key] || f.text;
        if (wantText && norm(cur.text) !== norm(wantText)) {
          recordMissed(key, 'select', f.label || key, f.text, cur.text, 'value did not stick (verify)');
        }
      } else if (f.k === 'radio') {
        if (String(cur.value) !== String(f.value)) {
          recordMissed(key, 'radio', f.label || key, f.value, cur.value, 'value did not stick (verify)');
        }
      } else if (f.k === 'check') {
        if (!!cur.value !== !!f.checked) {
          recordMissed(key, 'check', f.label || key, String(!!f.checked), String(!!cur.value), 'value did not stick (verify)');
        }
      } else if (String(cur.value) !== String(f.value == null ? '' : f.value)) {
        recordMissed(key, f.k, f.label || key, f.value, cur.value, 'reverted after paste (verify)');
      }
    });
    return { applied: applied, missed: missed };
  }

  /**
   * Combined inject honoring the {props, modules} selection (both true by
   * default). Modules crawl lands in 0.7.4+; until then a modules:true
   * selection yields an informational skip, never a silent no-op.
   */
  function injectAll(snapshot, selection) {
    var sel = selection || { props: true, modules: true };
    var out = { applied: 0, missed: [], modulesPending: false };
    if (sel.props !== false) {
      var r = injectProperties(snapshot);
      out.applied += r.applied;
      r.missed.forEach(function (m) { out.missed.push(m); });
    }
    if (sel.modules !== false) {
      out.modulesPending = true;
      out.missed.push({ panel: 'modules', id: null, kind: 'panel', label: 'Modules', wanted: null, got: null, reason: 'modules provision via the Paste gate (inactivate + create with Section-tab returns)' });
    }
    return out;
  }

  // ---------- missed-field marking + tooltip + overlay (v0.7.2) ----------
  // Reuses the .q4-cloner-missed / .q4-cloner-missed-tip / .q4-cloner-overlay
  // CSS (shared with branding); behavior mirrors Q4Branding slimmed to one panel.

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function truncated(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function markMissed(el, info) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('q4-cloner-missed');
      if (info) {
        el.setAttribute('data-q4-missed-wanted', info.wanted == null ? '' : String(info.wanted));
        el.setAttribute('data-q4-missed-got', info.got == null ? '' : String(info.got));
        el.setAttribute('data-q4-missed-reason', info.reason || '');
        el.setAttribute('data-q4-missed-label', info.label || el.id || el.name || '');
      }
      ensureMissedTooltip();
    } catch (_) {}
  }

  function markMissedByKey(key, info) {
    var el = findControl(key);
    if (!el) return false;
    // For radios the visible control is the group container.
    if (info && info.kind === 'radio' && el.parentElement) el = el.parentElement;
    markMissed(el, info);
    return true;
  }

  function unmarkMissed(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.remove('q4-cloner-missed', 'q4-cloner-missed-pulse');
      ['wanted', 'got', 'reason', 'label'].forEach(function (k) {
        el.removeAttribute('data-q4-missed-' + k);
      });
    } catch (_) {}
  }

  function findReportItem(key) {
    return getStore('q4_page_snapshot').then(function (snap) {
      var missed = (snap && snap.lastPaste && snap.lastPaste.missed) || [];
      for (var i = 0; i < missed.length; i++) {
        var m = missed[i];
        if (m.dismissed || m.panel === 'modules') continue;
        if (key != null && m.id === key) return m;
      }
      return null;
    });
  }

  function dismissReportItems(predicate) {
    return getStore('q4_page_snapshot').then(function (snap) {
      var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return 0;
      var changed = 0;
      rep.missed.forEach(function (m) {
        if (!m.dismissed && predicate(m)) { m.dismissed = true; changed++; }
      });
      if (changed) return setStore('q4_page_snapshot', snap).then(function () { return changed; });
      return 0;
    });
  }

  var missedTip = { el: null, hideTimer: null, pinnedEl: null, pinnedItem: null };
  var tooltipDelegated = false;

  function hideMissedTip() {
    if (missedTip.el) missedTip.el.style.display = 'none';
    missedTip.pinnedEl = null;
    missedTip.pinnedItem = null;
    try { document.removeEventListener('mousedown', missedTipOutside, true); } catch (_) {}
    try { document.removeEventListener('keydown', missedTipEscape, true); } catch (_) {}
  }

  function missedTipOutside(e) {
    if (missedTip.el && missedTip.el.contains(e.target)) return;
    hideMissedTip();
  }

  function missedTipEscape(e) {
    if (e.key === 'Escape') { try { e.stopPropagation(); } catch (_) {} hideMissedTip(); }
  }

  function ensureMissedTooltip() {
    if (typeof document === 'undefined') return null;
    if (missedTip.el && document.body.contains(missedTip.el)) return missedTip.el;
    var tip = document.createElement('div');
    tip.className = 'q4-cloner-missed-tip';
    tip.setAttribute('role', 'dialog');
    tip.setAttribute('aria-live', 'polite');
    tip.style.display = 'none';
    document.body.appendChild(tip);
    missedTip.el = tip;
    installMissedTooltipDelegation();
    return tip;
  }

  function installMissedTooltipDelegation() {
    if (tooltipDelegated) return;
    tooltipDelegated = true;
    document.addEventListener('mouseover', function (e) {
      if (missedTip.pinnedEl) return;
      var t = e.target && e.target.closest ? e.target.closest('.q4-cloner-missed') : null;
      if (t) showMissedTipFor(t, false, null);
    });
    document.addEventListener('mouseout', function (e) {
      if (!missedTip.el || missedTip.pinnedEl) return;
      var t = e.target && e.target.closest ? e.target.closest('.q4-cloner-missed') : null;
      if (t) scheduleMissedTipHide();
    });
    document.addEventListener('click', function (e) {
      if (!missedTip.el || !missedTip.el.contains(e.target)) return;
      var btn = e.target.closest ? e.target.closest('[data-q4-tip-action]') : null;
      if (!btn) return;
      try { e.stopPropagation(); } catch (_) {}
      var action = btn.getAttribute('data-q4-tip-action');
      if (action === 'copy') {
        try { navigator.clipboard.writeText(btn.getAttribute('data-q4-tip-copy') || ''); } catch (_) {}
        try { btn.textContent = 'Copied!'; } catch (_) {}
        setTimeout(function () { try { btn.textContent = 'Copy value'; } catch (_) {} }, 1200);
      } else if (action === 'dismiss') {
        var key = (missedTip.pinnedItem && missedTip.pinnedItem.id) || null;
        var el = missedTip.pinnedEl;
        dismissReportItems(function (m) { return key != null ? m.id === key : false; }).then(function (n) {
          if (el && n) unmarkMissed(el);
          // radios were marked on the container: also clear the inputs
          if (el && key) {
            try {
              Array.prototype.forEach.call(document.getElementsByName(key), function (r) { unmarkMissed(r); });
              var direct = findControl(key);
              if (direct) unmarkMissed(direct);
            } catch (_) {}
          }
          hideMissedTip();
        });
      } else if (action === 'close') {
        hideMissedTip();
      }
    }, true);
  }

  function renderMissedTip(el, item) {
    item = item || {};
    var label = item.label || el.getAttribute('data-q4-missed-label') || '';
    var id = (item.id != null && item.id !== '') ? item.id : (el.id || el.name || '');
    var wanted = (item.wanted != null && item.wanted !== '') ? String(item.wanted)
      : (el.getAttribute('data-q4-missed-wanted') || '');
    var got = (item.got != null && item.got !== '') ? String(item.got)
      : (el.getAttribute('data-q4-missed-got') || '');
    var reason = item.reason || el.getAttribute('data-q4-missed-reason') || '';
    var html = '<button type="button" class="q4-missed-tip-close" data-q4-tip-action="close" aria-label="Close" title="Close (Esc)">✕</button>';
    html += '<div class="q4-missed-tip-title">' + escHtml(label || id || 'Skipped field') + '</div>';
    if (id && id !== label) html += '<div class="q4-missed-tip-id">' + escHtml(truncated(id, 64)) + '</div>';
    if (wanted) {
      html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Copied value</span>' +
        '<span class="q4-missed-tip-value">' + escHtml(truncated(wanted, 120)) + '</span></div>';
    }
    if (got) html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Current value</span><span class="q4-missed-tip-value">' + escHtml(truncated(got, 60)) + '</span></div>';
    if (reason) html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Reason</span>' + escHtml(truncated(reason, 140)) + '</div>';
    html += '<div class="q4-missed-tip-panel">Source — Page properties</div>';
    html += '<div class="q4-missed-tip-actions">' +
      (wanted ? '<button type="button" class="q4-missed-tip-copy" data-q4-tip-action="copy" data-q4-tip-copy="' + escHtml(wanted) + '">Copy value</button>' : '') +
      '<button type="button" class="q4-missed-tip-dismiss" data-q4-tip-action="dismiss" title="Remove from the review list">Dismiss</button>' +
      '</div>';
    return html;
  }

  function positionMissedTip(el, tip) {
    var r = el.getBoundingClientRect();
    tip.style.visibility = 'hidden';
    tip.style.display = 'block';
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - tw - 8));
    var top = r.bottom + 8;
    if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 8);
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    tip.style.visibility = 'visible';
  }

  function showMissedTipFor(el, pin, item) {
    var tip = ensureMissedTooltip();
    if (!tip) return;
    if (missedTip.hideTimer) { clearTimeout(missedTip.hideTimer); missedTip.hideTimer = null; }
    tip.innerHTML = renderMissedTip(el, item);
    positionMissedTip(el, tip);
    if (pin) {
      missedTip.pinnedEl = el;
      missedTip.pinnedItem = item || null;
      tip.classList.add('is-pinned');
      tip.style.display = 'block';
      el.classList.add('q4-cloner-missed-pulse');
      setTimeout(function () { try { el.classList.remove('q4-cloner-missed-pulse'); } catch (_) {} }, 1800);
      try { document.addEventListener('mousedown', missedTipOutside, true); } catch (_) {}
      try { document.addEventListener('keydown', missedTipEscape, true); } catch (_) {}
    } else {
      tip.classList.remove('is-pinned');
      tip.style.display = 'block';
    }
  }

  function scheduleMissedTipHide() {
    if (missedTip.hideTimer) clearTimeout(missedTip.hideTimer);
    missedTip.hideTimer = setTimeout(function () {
      if (missedTip.el && !missedTip.pinnedEl) missedTip.el.style.display = 'none';
    }, 150);
  }

  /** Scroll to a skipped control and pin its sticky card (report is source of truth). */
  function locateField(key) {
    var el = findControl(key);
    if (!el) return Promise.resolve({ ok: false, reason: 'control not present in this destination (report only)' });
    if (el.type === 'radio' && el.parentElement) el = el.parentElement;
    try { el.scrollIntoView({ block: 'center' }); } catch (_) {}
    return findReportItem(key).then(function (item) {
      var info = item || {
        id: key, label: el.getAttribute('data-q4-missed-label') || key,
        wanted: el.getAttribute('data-q4-missed-wanted') || '',
        got: el.getAttribute('data-q4-missed-got') || '',
        reason: el.getAttribute('data-q4-missed-reason') || ''
      };
      markMissed(el, info);
      showMissedTipFor(el, true, info);
      return { ok: true };
    });
  }

  // ---------- blocking overlay (v0.7.2, generic wording) ----------

  var overlay = { root: null, spinAnim: null };

  function ensureOverlay() {
    if (overlay.root && document.body.contains(overlay.root)) return overlay.root;
    var root = document.createElement('div');
    root.className = 'q4-cloner-overlay';
    root.innerHTML =
      '<div class="q4-cloner-overlay-card" role="dialog" aria-modal="true" aria-live="polite">' +
        '<div class="q4-cloner-overlay-spinner" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-icon" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-title"></div>' +
        '<div class="q4-cloner-overlay-sub"></div>' +
        '<div class="q4-cloner-overlay-actions"></div>' +
      '</div>';
    document.body.appendChild(root);
    overlay.root = root;
    try {
      var sp = root.querySelector('.q4-cloner-overlay-spinner');
      if (sp && typeof sp.animate === 'function') {
        overlay.spinAnim = sp.animate(
          [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
          { duration: 800, iterations: Infinity, easing: 'linear' }
        );
      }
    } catch (_) {}
    return root;
  }

  function hideOverlay() {
    try { if (overlay.spinAnim) { overlay.spinAnim.cancel(); overlay.spinAnim = null; } } catch (_) {}
    if (overlay.root && overlay.root.parentNode) overlay.root.parentNode.removeChild(overlay.root);
    overlay.root = null;
  }

  function showOverlay(title, sub) {
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.remove('is-done', 'is-error');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = '';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '';
    root.querySelector('.q4-cloner-overlay-title').textContent = title || 'Working. Please wait…';
    root.querySelector('.q4-cloner-overlay-sub').textContent = sub || '';
    root.querySelector('.q4-cloner-overlay-actions').innerHTML = '';
  }

  /** Done state: summary + manual Close only (paste never auto-saves). */
  function completeOverlay(opts) {
    opts = opts || {};
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.add('is-done');
    card.classList.remove('is-error');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = 'none';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '✓';
    root.querySelector('.q4-cloner-overlay-title').textContent = opts.title || 'Done!';
    root.querySelector('.q4-cloner-overlay-sub').textContent = (opts.lines || []).join('\n');
    var actions = root.querySelector('.q4-cloner-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4-cloner-overlay-btn';
    btn.textContent = 'Close';
    btn.addEventListener('click', hideOverlay);
    actions.appendChild(btn);
  }

  function failOverlay(message) {
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.add('is-error');
    card.classList.remove('is-done');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = 'none';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '✕';
    root.querySelector('.q4-cloner-overlay-title').textContent = 'Page operation failed';
    root.querySelector('.q4-cloner-overlay-sub').textContent = String(message || 'Unknown error');
    var actions = root.querySelector('.q4-cloner-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4-cloner-overlay-btn';
    btn.textContent = 'Close';
    btn.addEventListener('click', hideOverlay);
    actions.appendChild(btn);
  }

  // ---------- modules copy crawl (v0.7.4) ----------
  // Sequential same-tab navigation: origin page → each active module's
  // edit-link → back to origin. State survives full WebForms postbacks in
  // q4_page_crawl { origin, queue:[{itemId,name,region,href}], done:[itemId],
  // errors:{itemId:reason}, startedAt }. Module contents land incrementally
  // in snapshot.modules.data, so cancelling keeps partial progress.

  var CRAWL_KEY = 'q4_page_crawl';

  // ---------- tab binding (v0.12.4) ----------
  // Long runs must only resume on the tab where they started. The hard guard
  // is a per-tab sessionStorage token (window.Q4TabBinding); ownerTabId/Url
  // are advisory metadata for popup warnings. Missing tabToken = legacy run.
  function tabBindRun(key, state, owner) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.bind(key, state, owner || null);
    } catch (_) {}
    return state;
  }
  function tabOwnsRun(key, state) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) return window.Q4TabBinding.owns(key, state);
    } catch (_) {}
    return true;
  }
  function tabReleaseRun(key) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.release(key);
    } catch (_) {}
  }
  function tabAdoptRun(key, state, owner) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.adopt(key, state, owner || null);
    } catch (_) {}
    return state;
  }

  function parseItemId(url) {
    try {
      var u = new URL(url || window.location.href, window.location.href);
      // v0.7.12: CMS mixes ItemID/ItemId casing (new modules use ItemId).
      return u.searchParams.get('ItemID') || u.searchParams.get('ItemId') ||
             u.searchParams.get('itemId') || u.searchParams.get('itemid');
    } catch (_) { return null; }
  }

  function isModuleEditPage() {
    if (typeof document === 'undefined') return false;
    if (isPageEditPage()) return false;
    try {
      return !!document.querySelector('input[id*="txtModuleTitle"]');
    } catch (_) { return false; }
  }

  function getCrawlState() { return getStore(CRAWL_KEY); }

  function cancelCrawl() { tabReleaseRun(CRAWL_KEY); return setStore(CRAWL_KEY, null); }

  function claimCrawl(owner) {
    return getCrawlState().then(function (state) {
      if (!state || !state.queue) throw new Error('No active crawl to claim.');
      tabAdoptRun(CRAWL_KEY, state, owner);
      return setStore(CRAWL_KEY, state).then(function () { return state; });
    });
  }

  function startCrawl(owner) {
    return getStore('q4_page_snapshot').then(function (snap) {
      var listed = listModules();
      var queue = listed.items
        .filter(function (m) { return !m.inactive && m.href; })
        .map(function (m) { return { itemId: m.itemId, name: m.name, region: m.region, href: m.href }; });
      if (!queue.length) throw new Error('No active modules with edit links to crawl.');
      var state = {
        origin: '', queue: queue, done: [], errors: {},
        total: queue.length, startedAt: new Date().toISOString()
      };
      try { state.origin = window.location.href; } catch (_) {}
      tabBindRun(CRAWL_KEY, state, owner);
      return setStore(CRAWL_KEY, state).then(function () { return state; });
    });
  }

  function saveModuleData(itemId, moduleData, meta) {
    return getStore('q4_page_snapshot').then(function (snap) {
      if (!snap) throw new Error('No page snapshot. Copy the page first.');
      snap.modules = snap.modules || { meta: [], data: {} };
      snap.modules.data = snap.modules.data || {};
      snap.modules.data[itemId] = {
        meta: meta || null,
        data: moduleData,
        copiedAt: new Date().toISOString(),
        propCount: moduleData.propCount || Object.keys(moduleData.properties || {}).length
      };
      var n = Object.keys(snap.modules.data).length;
      snap.counts = snap.counts || {};
      snap.counts.modulesData = n;
      return setStore('q4_page_snapshot', snap).then(function () { return snap; });
    });
  }

  /**
   * v0.7.13 Fio de Ariadne: every breadcrumb goes to the console AND the
   * persisted trace. Filter the DevTools console by [cola:page-paste].
   */
  function pageFingerprint() {
    try {
      var id = pageIdentity();
      var kind = isPageEditPage() ? 'PAGE' : (isModuleEditPage() ? 'MOD' : '?');
      return 'Section=' + ((id.section || '?').slice(0, 8)) +
             ' Item=' + ((id.item || '?').slice(0, 8)) + ' ' + kind;
    } catch (_) { return '?'; }
  }

  function alog(state, phase, msg) {
    try {
      console.log('[cola:page-paste][' + phase + '] ' + msg + ' @ ' + pageFingerprint());
    } catch (_) {}
    try {
      if (state) {
        state.trace = state.trace || [];
        state.trace.push({ t: new Date().toISOString(), msg: String(msg).slice(0, 160) });
        if (state.trace.length > 25) state.trace = state.trace.slice(-25);
        state.updatedAt = new Date().toISOString();
      }
    } catch (_) {}
  }

  function go(url, delayMs) {
    // v0.7.13: refuse empty targets (navigating to "undefined" leaves the CMS).
    if (!url) {
      try { console.log('[cola:page-paste][go] REFUSED empty url @ ' + pageFingerprint()); } catch (_) {}
      return false;
    }
    try { console.log('[cola:page-paste][go] → ' + String(url).slice(0, 140) + ' @ ' + pageFingerprint()); } catch (_) {}
    setTimeout(function () {
      try { window.location.href = url; } catch (_) {}
    }, delayMs == null ? 400 : delayMs);
    return true;
  }

  /**
   * Called on every page load from the content script. Returns a status
   * object; navigates away when the crawl must continue elsewhere.
   * Q4Cloner (content.js) is passed in for module extractData().
   */
  function resumeCrawl(Q4Cloner) {
    return getCrawlState().then(function (state) {
      if (!state || !state.queue) return { resumed: false };
      // v0.12.4 tab binding: only the owner tab continues the crawl.
      if (!tabOwnsRun(CRAWL_KEY, state)) return { resumed: false, reason: 'not owner tab' };
      // Back on the origin page with an empty queue → finalize.
      if (isPageEditPage()) {
        if (state.queue.length) return { resumed: false, reason: 'queue not empty on origin' };
        var okCount = (state.done || []).length;
        var errCount = Object.keys(state.errors || {}).length;
        tabReleaseRun(CRAWL_KEY);
        return setStore(CRAWL_KEY, null).then(function () {
          // v0.7.10: dismiss the boot overlay — finalize is silent otherwise.
          try { hideOverlay(); } catch (_) {}
          try {
            if (Q4Cloner) Q4Cloner.showToast(
              'Module contents copied! ' + okCount + ' modules' + (errCount ? ' (' + errCount + ' failed)' : '') + '.',
              errCount ? 'warn' : 'success');
          } catch (_) {}
          return { resumed: true, finished: true, done: okCount, errors: errCount };
        });
      }
      if (!isModuleEditPage()) return { resumed: false, reason: 'neither page nor module editor' };
      var itemId = parseItemId();
      var idx = -1;
      for (var i = 0; i < state.queue.length; i++) {
        if (state.queue[i].itemId && state.queue[i].itemId === itemId) { idx = i; break; }
      }
      if (idx < 0) {
        // Unknown module page while a crawl is active: leave it alone.
        return { resumed: false, reason: 'module not in queue' };
      }
      if ((state.done || []).indexOf(itemId) >= 0) {
        // Already captured (e.g. double resume): just move on.
        state.queue.splice(idx, 1);
        return setStore(CRAWL_KEY, state).then(function () {
          go(state.queue.length ? state.queue[0].href : (state.origin || window.location.href));
          return { resumed: true, finished: false, navigated: true };
        });
      }
      var item = state.queue[idx];
      var pos = (state.total || state.queue.length) - state.queue.length + 1;
      try { showOverlay('Copying module contents. Please wait…', 'Module ' + pos + ' of ' + (state.total || '?') + ' — ' + (item.name || itemId)); } catch (_) {}
      var extractP = null;
      try {
        extractP = (Q4Cloner && Q4Cloner.extractData) ? Q4Cloner.extractData() : Promise.resolve(null);
      } catch (e) {
        extractP = Promise.resolve(null);
      }
      return Promise.resolve(extractP).then(function (data) {
        if (!data) {
          state.errors[itemId] = 'extract returned nothing';
        } else {
          return saveModuleData(itemId, data, { name: item.name, region: item.region, href: item.href }).then(function () {
            state.done.push(itemId);
          }, function (e) {
            state.errors[itemId] = String((e && e.message) || e);
          });
        }
      }).then(function () {
        state.queue.splice(idx, 1);
        if (!state.queue.length) {
          return setStore(CRAWL_KEY, state).then(function () {
            go(state.origin || document.referrer || window.location.href);
            return { resumed: true, finished: false, navigated: true };
          });
        }
        return setStore(CRAWL_KEY, state).then(function () {
          go(state.queue[0].href);
          return { resumed: true, finished: false, navigated: true };
        });
      }).catch(function (e) {
        try { state.errors[itemId] = String((e && e.message) || e); } catch (_) {}
        return setStore(CRAWL_KEY, state).then(function () {
          go(state.queue.length ? state.queue[0].href : (state.origin || window.location.href));
          return { resumed: true, finished: false, navigated: true };
        });
      });
    });
  }

  // ---------- modules paste, phase A: inactivate existing (v0.7.5) ----------
  // Paste state survives full WebForms postbacks in q4_page_paste:
  // { phase:'inactivate', destPageUrl, selection, queue:[{itemId,name,href}],
  //   done:[itemId], errors:{itemId:reason}, attempts:{itemId:n}, total, startedAt }
  // Return trips module→page ALWAYS go through the CMS-native Section tab
  // (span.rtsTxt == "Section"), with destPageUrl navigation as fallback.

  var PASTE_KEY = 'q4_page_paste';

  function getPasteState() { return getStore(PASTE_KEY); }

  function cancelPasteState() { tabReleaseRun(PASTE_KEY); return setStore(PASTE_KEY, null); }

  function claimPaste(owner) {
    return getPasteState().then(function (state) {
      if (!state || !state.phase) throw new Error('No active paste to claim.');
      tabAdoptRun(PASTE_KEY, state, owner);
      return setStore(PASTE_KEY, state).then(function () { return state; });
    });
  }

  function pollFor(condFn, timeoutMs, stepMs) {
    timeoutMs = timeoutMs || 10000;
    stepMs = stepMs || 250;
    return new Promise(function (resolve) {
      var deadline = Date.now() + timeoutMs;
      (function tick() {
        var ok = false;
        try { ok = !!condFn(); } catch (_) {}
        if (ok) { resolve(true); return; }
        if (Date.now() >= deadline) { resolve(false); return; }
        setTimeout(tick, stepMs);
      })();
    });
  }

  function findSectionTabLink() {
    try {
      var spans = document.querySelectorAll('span.rtsTxt');
      for (var i = 0; i < spans.length; i++) {
        if (norm(spans[i].textContent) !== 'Section') continue;
        var a = spans[i].closest ? spans[i].closest('a') : null;
        if (a) return a;
      }
    } catch (_) {}
    return null;
  }

  /**
   * CMS-native return to the page editor. Tab switches are postbacks (all
   * tab hrefs are identical), so poll for the page-editor DOM instead of
   * watching for navigation. Falls back to destPageUrl navigation.
   */
  function backToSection(destPageUrl, timeoutMs) {
    var link = findSectionTabLink();
    // v0.7.13: breadcrumb every return (this is where wrong-page trips start).
    try { console.log('[cola:page-paste][section-return] tab=' + (!!link) + ' @ ' + pageFingerprint()); } catch (_) {}
    if (link) {
      try { link.click(); } catch (_) {}
      return pollFor(isPageEditPage, timeoutMs || 12000).then(function (arrived) {
        if (arrived) {
          try { console.log('[cola:page-paste][section-return] arrived via tab @ ' + pageFingerprint()); } catch (_) {}
          return { ok: true, via: 'tab' };
        }
        try { console.log('[cola:page-paste][section-return] tab TIMEOUT, fallback url'); } catch (_) {}
        if (destPageUrl) { go(destPageUrl); return { ok: false, via: 'url', navigated: true }; }
        return { ok: false, via: 'tab-timeout' };
      });
    }
    if (destPageUrl) { go(destPageUrl); return Promise.resolve({ ok: false, via: 'url', navigated: true }); }
    return Promise.resolve({ ok: false, via: 'no-tab' });
  }

  function findActiveCheckbox() {
    try { return document.querySelector('input[type="checkbox"][id*="chkActive"]'); } catch (_) { return null; }
  }

  function findSaveButton() {
    try {
      var anchors = Array.prototype.slice.call(document.querySelectorAll('.form-button-panel a[id*="btnSave"]'));
      var save = null, i;
      for (i = 0; i < anchors.length; i++) {
        if (/btnSave$/.test(anchors[i].id || '') && norm(anchors[i].textContent) === 'Save') { save = anchors[i]; break; }
      }
      if (!save) {
        for (i = 0; i < anchors.length; i++) {
          if (norm(anchors[i].textContent) === 'Save') { save = anchors[i]; break; }
        }
      }
      return save;
    } catch (_) { return null; }
  }

  /** Single click on Save. Call ONCE per save (v0.7.7: no check-then-click double submit). */
  function clickSaveButton() {
    try {
      var save = findSaveButton();
      if (!save) return false;
      // v0.7.12: the isolated world is CSP-blocked from running
      // href="javascript:..." — refuse so callers surface a clean error
      // (MAIN world handles it). Non-js buttons still work isolated.
      var href = save.getAttribute ? (save.getAttribute('href') || '') : '';
      if (/^\s*javascript:/i.test(href)) return false;
      save.click();
      return true;
    } catch (_) { return false; }
  }

  /**
   * v0.7.8: async Save implementation hook. The content script installs a
   * MAIN-world click (page context runs javascript: hrefs; the isolated
   * world is CSP-blocked). Falls back to the isolated click.
   */
  var saveImpl = null;
  var saveVia = 'none'; // v0.7.12: 'main' | 'isolated' | 'none' (diagnosis)
  function setSaveImpl(fn) {
    try { saveImpl = (typeof fn === 'function') ? fn : null; } catch (_) {}
  }
  function performSave() {
    try {
      if (saveImpl) {
        return Promise.resolve(saveImpl()).then(function (res) {
          saveVia = res || 'none';
          return !!res;
        });
      }
    } catch (_) {}
    try {
      var ok = clickSaveButton();
      saveVia = ok ? 'isolated' : 'none';
      return Promise.resolve(ok);
    } catch (_) {}
    saveVia = 'none';
    return Promise.resolve(false);
  }
  function saveViaSuffix() { return ' (save via: ' + saveVia + ')'; }

  /**
   * v0.7.13: safety net for {waiting:true} dead-ends (beforeunload fired
   * but no unload followed). The timer dies with the context on a real
   * reload; if we survive, the machine re-runs once (steps are idempotent
   * by attempt guards).
   */
  function armWatchdog(reason) {
    try {
      setTimeout(function () {
        try {
          var c = null;
          try { c = window.Q4Cloner; } catch (_) {}
          alog(null, 'watchdog', 're-running resume (' + reason + ')');
          if (c && c.maybeResumePagePaste) c.maybeResumePagePaste();
        } catch (_) {}
      }, 45000);
    } catch (_) {}
  }

  /**
   * v0.7.7: a Save only counts after a REAL reload (beforeunload flag).
   * Resolves { clicked, reloaded }. If the context reloads, this promise
   * never resolves there — the resumed context continues the machine.
   */
  function saveAndAwaitReload(timeoutMs) {
    return Promise.resolve().then(function () {
      return performSave();
    }).then(function (clicked) {
      if (!clicked) return { clicked: false, reloaded: false };
      return new Promise(function (resolve) {
        var reloaded = false;
        var onUnload = function () { reloaded = true; };
        try { window.addEventListener('beforeunload', onUnload); } catch (_) {}
        var deadline = Date.now() + (timeoutMs || 15000);
      (function tick() {
        if (reloaded) {
          // v0.7.13: arm the watchdog — if no unload follows, we re-run.
          try { armWatchdog('save-no-unload'); } catch (_) {}
          try { console.log('[cola:page-paste][save] RELOADED, resume continues @ ' + pageFingerprint()); } catch (_) {}
          resolve({ clicked: true, reloaded: true });
          return;
        }
        if (Date.now() >= deadline) {
          try { window.removeEventListener('beforeunload', onUnload); } catch (_) {}
          try { console.log('[cola:page-paste][save] TIMEOUT no reload (save via: ' + saveVia + ') @ ' + pageFingerprint()); } catch (_) {}
          resolve({ clicked: true, reloaded: false });
          return;
        }
        setTimeout(tick, 300);
      })();
      });
    });
  }

  /** CMS validation summary text (why a Save may not have taken). */
  function readValidationSummary() {
    try {
      var el = document.querySelector('[id*="validationsummary"]');
      if (!el) return '';
      var t = norm(el.textContent);
      if (!t) return '';
      if (el.style && el.style.display === 'none' && !el.querySelector('li')) return '';
      return t.slice(0, 200);
    } catch (_) { return ''; }
  }

  function setOverlaySub(msg) {
    try {
      if (overlay.root) overlay.root.querySelector('.q4-cloner-overlay-sub').textContent = msg;
    } catch (_) {}
  }

  /**
   * v0.7.7: append a timestamped step to the persisted trace ring (cap 25)
   * and mirror it on the overlay. The popup renders the tail as "last trace".
   * v0.7.13: also mirrors to the console (Fio de Ariadne).
   */
  function mark(state, msg) {
    try {
      console.log('[cola:page-paste][trace] ' + msg + ' @ ' + pageFingerprint());
    } catch (_) {}
    try {
      state.trace = state.trace || [];
      state.trace.push({ t: new Date().toISOString(), msg: String(msg).slice(0, 160) });
      if (state.trace.length > 25) state.trace = state.trace.slice(-25);
      state.updatedAt = new Date().toISOString();
    } catch (_) {}
    try { setOverlaySub(String(msg).slice(0, 160)); } catch (_) {}
    return setStore(PASTE_KEY, state).then(function () { return state; });
  }

  /** v0.7.7: single source of queue completion (splice + deduped done). */
  function completeQueueItem(state, itemId) {
    try {
      state.queue = (state.queue || []).filter(function (q) { return q.itemId !== itemId; });
      state.done = state.done || [];
      if (state.done.indexOf(itemId) < 0) state.done.push(itemId);
      state.updatedAt = new Date().toISOString();
    } catch (_) {}
    return state;
  }

  /** v0.7.7: same for the create queue (keys are origin itemIds). */
  function completeCreateItem(state) {
    try {
      var cur = state.current;
      if (cur) {
        var seen = {};
        (state.done || []).forEach(function (d) { seen[d.key] = true; });
        if (!seen[cur.key]) {
          state.done = state.done || [];
          state.done.push({ key: cur.key, name: cur.name });
        }
      }
    } catch (_) {}
    return shiftCreateItem(state);
  }

  /** v0.7.7: drop the head item WITHOUT recording success (error paths). */
  function shiftCreateItem(state) {
    try {
      state.createQueue.shift();
      state.current = null;
      state.updatedAt = new Date().toISOString();
    } catch (_) {}
    return state;
  }

  /**
   * v0.7.7: click Save ONCE, require a real reload; retry once, else record
   * the error and shift the item. Resolves 'reloaded' | 'failed'. (When the
   * reload happens this context dies; the resumed context continues.)
   */
  function saveOnceWithRetry(Q4Cloner, attemptKey, failReason) {
    return saveAndAwaitReload(15000).then(function (res) {
      if (!res.clicked) {
        return getStore(PASTE_KEY).then(function (fresh) {
          if (!fresh || !fresh.current) return 'failed';
          fresh.errors[fresh.current.key] = 'Save button not found';
          shiftCreateItem(fresh);
          return setStore(PASTE_KEY, fresh).then(function () { return 'failed'; });
        });
      }
      if (res.reloaded) return 'reloaded';
      return getStore(PASTE_KEY).then(function (fresh) {
        if (!fresh || !fresh.current) return 'failed';
        var att = (fresh.attempts[attemptKey] || 0) + 1;
        fresh.attempts[attemptKey] = att;
        if (att >= 2) {
          fresh.errors[fresh.current.key] = failReason + validationSuffix() + saveViaSuffix();
          shiftCreateItem(fresh);
          return setStore(PASTE_KEY, fresh).then(function () { return 'failed'; });
        }
        return setStore(PASTE_KEY, fresh).then(function () {
          return saveAndAwaitReload(15000);
        }).then(function (res2) {
          if (res2.clicked && res2.reloaded) return 'reloaded';
          return getStore(PASTE_KEY).then(function (fresh2) {
            if (!fresh2 || !fresh2.current) return 'failed';
            fresh2.errors[fresh2.current.key] = res2.clicked ? (failReason + validationSuffix() + saveViaSuffix()) : 'Save button not found';
            shiftCreateItem(fresh2);
            return setStore(PASTE_KEY, fresh2).then(function () { return 'failed'; });
          });
        });
      });
    });
  }

  /**
   * After a module→page return: URL fallback reloads (resume reboots on
   * load), but a tab-switch postback stays in this context — continue the
   * machine inline or the queue stalls on the page.
   */
  function continueAfterBack(Q4Cloner, mode, backResult) {
    if (backResult && backResult.navigated) return Promise.resolve({ resumed: true, navigated: true });
    return getStore(PASTE_KEY).then(function (fresh) {
      if (!fresh) return { resumed: true };
      if (mode === 'create') return doCreateOnPage(Q4Cloner, fresh);
      return doInactivateResume(Q4Cloner, fresh);
    });
  }

  /**
   * v0.7.15: is the mother page saveable? Checks every required dt whose
   * control is empty. External URL only counts for external pages.
   * Returns { ok, missing:[labels] }.
   */
  function motherReady() {
    var dl = findPropsDL();
    if (!dl) return { ok: false, missing: ['properties form not found'] };
    var missing = [];
    try {
      var external = false;
      Array.prototype.forEach.call(dl.querySelectorAll('input[type="radio"]:checked'), function (r) {
        var s = ((r.value || '') + ' ' + (r.id || '')).toLowerCase();
        if (s.indexOf('external') >= 0) external = true;
      });
      Array.prototype.forEach.call(dl.querySelectorAll('dt'), function (dt) {
        if (!dt.classList || !dt.classList.contains('required')) return;
        var label = norm(dt.textContent).slice(0, 80);
        if (!label) return;
        if (/external url/i.test(label) && !external) return; // conditional
        var dd = null, n = dt.nextElementSibling, guard = 0;
        while (n && guard++ < 4) {
          if (n.tagName === 'DD') { dd = n; break; }
          if (n.tagName === 'DT') break;
          n = n.nextElementSibling;
        }
        // dt wrapped in div/span (Parent Section, Page Layout): search the wrapper.
        if (!dd && dt.parentElement && dt.parentElement !== dl) {
          try { dd = dt.parentElement.querySelector('dd'); } catch (_) {}
        }
        if (!dd) return;
        var ctrls = [];
        try {
          ctrls = Array.prototype.slice.call(dd.querySelectorAll('input, select, textarea')).filter(function (el) {
            var t = String((el.getAttribute && el.getAttribute('type')) || el.type || '').toLowerCase();
            if (t === 'submit' || t === 'button' || t === 'image' || t === 'hidden') return false;
            try { if (el.readOnly || el.disabled) return false; } catch (_) {}
            return true;
          });
        } catch (_) {}
        if (!ctrls.length) return;
        var empty = ctrls.some(function (el) {
          try {
            var tag = (el.tagName || '').toLowerCase();
            if (tag === 'select') return selectedIsEmpty(el);
            if (el.type === 'checkbox' || el.type === 'radio') return false;
            return norm(el.value) === '';
          } catch (_) { return false; }
        });
        if (empty) missing.push(label);
      });
    } catch (_) {}
    return { ok: missing.length === 0, missing: missing };
  }

  /**
   * v0.7.9: page identity guard. Compares SectionId (+workflow) of the
   * current URL against destPageUrl. Missing params (file:// tests) never
   * block — only an explicit mismatch does.
   */
  function pageIdentity(url) {
    // v0.7.14: fully case-insensitive (new modules use ItemId; be safe everywhere).
    function g(u, names) {
      for (var i = 0; i < names.length; i++) {
        var v = u.searchParams.get(names[i]);
        if (v != null) return v;
      }
      return null;
    }
    try {
      var u = new URL(url || window.location.href, window.location.href);
      return {
        section: g(u, ['SectionId', 'SectionID', 'sectionId', 'sectionid']),
        workflow: g(u, ['ItemWorkflowId', 'ItemWorkflowID', 'itemWorkflowId', 'itemworkflowid']),
        item: g(u, ['ItemID', 'ItemId', 'itemId', 'itemid'])
      };
    } catch (_) { return { section: null, workflow: null, item: null }; }
  }

  function identityMatches(destPageUrl) {
    if (!destPageUrl) return true;
    var a = pageIdentity(destPageUrl);
    var b = pageIdentity();
    if (!a.section || !b.section) return true;
    return a.section === b.section && (a.workflow || '') === (b.workflow || '');
  }

  /**
   * v0.7.13: strict mother-page identity — SectionId + workflow (as before)
   * PLUS ItemID when present on both sides. Creating on any page other
   * than the mother is wrong by definition.
   */
  function identityMatchesStrict(destPageUrl) {
    if (!identityMatches(destPageUrl)) return false;
    try {
      var a = pageIdentity(destPageUrl);
      var b = pageIdentity();
      if (a.item && b.item && a.item.toLowerCase() !== b.item.toLowerCase()) return false;
    } catch (_) {}
    return true;
  }

  function identityTriple(url) {
    try {
      var id = pageIdentity(url);
      return 'Section=' + ((id.section || '?').slice(0, 8)) +
             ' Item=' + ((id.item || '?').slice(0, 8));
    } catch (_) { return '?'; }
  }

  /**
   * v0.7.9: abort the WHOLE run (user decision): discard the queue, persist
   * the abort record, fail the overlay and warn. No resume remains.
   */
  function abortRun(Q4Cloner, state, reason, detail) {
    var abort = { at: new Date().toISOString(), reason: reason, detail: detail || null, expected: null, actual: null };
    try {
      abort.expected = pageIdentity(state.destPageUrl);
      abort.actual = pageIdentity();
    } catch (_) {}
    alog(state, 'abort', reason + ' expected=' + identityTriple(state.destPageUrl));
    var exp = (abort.expected && abort.expected.section) || '?';
    var act = (abort.actual && abort.actual.section) || '?';
    return getStore('q4_page_snapshot').then(function (snap) {
      if (snap) {
        snap.pasteAbort = abort;
        return setStore('q4_page_snapshot', snap);
      }
      return null;
    }).then(function () {
      tabReleaseRun(PASTE_KEY);
      return setStore(PASTE_KEY, null);
    }).then(function () {
      var msg;
      if (reason === 'mother-invalid') {
        msg = 'Run aborted — destination page is not valid (' + (detail || 'missing required fields') + '). ' +
          'Fill them, Save the page manually, then Paste again.';
      } else if (reason === 'mother-save-timeout' || reason === 'mother-save-missing') {
        var v = readValidationSummary();
        msg = 'Run aborted — mother page would not save' + (v ? ' (CMS says: ' + v + ')' : '') + '. ' +
          'Fix the page, Save manually, then Paste again.';
      } else {
        msg = 'Run aborted — wrong page (expected Section ' + exp + ', now on ' + act + '). ' +
          'This is an extension error: no further modules were touched. Dismiss/Cancel to reset.';
      }
      try { failOverlay(msg); } catch (_) {}
      try { if (Q4Cloner) Q4Cloner.showToast(msg, 'warn'); } catch (_) {}
      return { resumed: true, finished: true, aborted: true };
    });
  }

  function queueIndex(queue, itemId) {
    for (var i = 0; i < queue.length; i++) {
      if (queue[i].itemId && queue[i].itemId === itemId) return i;
    }
    return -1;
  }

  function startModulesPaste(selection, owner, opts) {
    return getStore('q4_page_snapshot').then(function (snap) {
      if (!isPageEditPage()) throw new Error('Open the destination page editor first.');
      if (!snap || !snap.modules || !snap.modules.data || !Object.keys(snap.modules.data).length) {
        throw new Error('No module contents. Run Copy contents on the origin page first.');
      }
      // v0.7.15: fail fast — an invalid mother (e.g. required Page Layout
      // not pasted) can never be saved; say so before touching anything.
      var ready = motherReady();
      if (!ready.ok) {
        throw new Error('Destination page is not valid yet — missing: ' + ready.missing.join(' | ') +
          '. Fill them (e.g. pick a Page Layout), Save the page manually, then Paste again.');
      }
      var sel = selection || { props: true, modules: true };
      // v0.7.9: fresh run clears any previous abort record.
      if (snap.pasteAbort) {
        delete snap.pasteAbort;
        try { setStore('q4_page_snapshot', snap); } catch (_) {}
      }
      var listed = listModules();
      var queue = listed.items
        .filter(function (m) { return !m.inactive && m.href; })
        .map(function (m) { return { itemId: m.itemId, name: m.name, region: m.region, href: m.href }; });
      // v0.13.12: a combined Props + Modules paste just injected the page
      // properties into the DOM but never saved them. The modules run starts
      // by navigating away (inactivate), which reloads the page from the
      // server and discards those properties — the modules come out right
      // while the destination page ends up with blank properties. Start the
      // run in a 'mother-save' phase so the page is persisted first.
      var savePropsFirst = !!(opts && opts.savePropsFirst);
      var state = {
        phase: savePropsFirst ? 'mother-save' : 'inactivate', destPageUrl: '', selection: sel,
        queue: queue, done: [], errors: {}, attempts: {},
        total: queue.length, startedAt: new Date().toISOString()
      };
      try { state.destPageUrl = window.location.href; } catch (_) {}
      tabBindRun(PASTE_KEY, state, owner);
      return setStore(PASTE_KEY, state).then(function () { return state; });
    });
  }

  function advanceInactivate(state, idx) {
    state.queue.splice(idx, 1);
    return setStore(PASTE_KEY, state).then(function () {
      // v0.7.13: go() refuses empty targets — never leave the CMS blindly.
      if (!state.queue.length) {
        if (!go(state.destPageUrl || window.location.href)) return abortRun(null, state, 'missing-url');
        return { resumed: true, navigated: true };
      }
      if (!go(state.queue[0].href)) {
        state.errors[state.queue[0].itemId] = 'missing edit link';
        return advanceInactivate(state, 0);
      }
      return { resumed: true, navigated: true };
    });
  }

  function finalizeInactivate(Q4Cloner, state) {
    alog(state, 'finalize', 'inactivate complete: ' + (state.done || []).length + ' done, ' + Object.keys(state.errors || {}).length + ' errors');
    var summary = {
      at: new Date().toISOString(),
      inactivated: (state.done || []).length,
      errors: state.errors || {}
    };
    return getStore('q4_page_snapshot').then(function (snap) {
      if (snap) {
        snap.inactivateSummary = summary;
        return setStore('q4_page_snapshot', snap);
      }
      return null;
    }).then(function () {
      // v0.7.6: chain straight into the create phase (same paste session).
      return transitionToCreate(Q4Cloner, state);
    });
  }

  function doInactivateResume(Q4Cloner, state) {
    if (isPageEditPage()) {
      if (state.queue.length) {
        var next = state.queue[0];
        try { showOverlay('Inactivating existing modules. Please wait…', 'Next: ' + (next.name || next.itemId)); } catch (_) {}
        alog(state, 'nav', 'inactivate next: ' + (next.name || next.itemId));
        if (!go(next.href)) return abortRun(Q4Cloner, state, 'missing-url');
        return Promise.resolve({ resumed: true, navigated: true });
      }
      return finalizeInactivate(Q4Cloner, state);
    }
    if (!isModuleEditPage()) return Promise.resolve({ resumed: false, reason: 'neither page nor module editor' });
    var itemId = parseItemId();
    var idx = queueIndex(state.queue, itemId);
    if (idx < 0) {
      // Already completed (or unknown): never revisit (v0.7.7 loop fix).
      return Promise.resolve({ resumed: false, reason: 'module not in queue' });
    }
    var item = state.queue[idx];
    // Defensive dedupe: completed before but still queued (pre-0.7.7 state).
    if ((state.done || []).indexOf(itemId) >= 0) {
      completeQueueItem(state, itemId);
      return setStore(PASTE_KEY, state).then(function () {
        return backToSection(state.destPageUrl).then(function (r) {
          return continueAfterBack(Q4Cloner, 'inactivate', r);
        });
      });
    }
    var pos = (state.total || state.queue.length) - state.queue.length + 1;
    try { showOverlay('Inactivating existing modules. Please wait…', 'Module ' + pos + ' of ' + (state.total || '?') + ' — ' + (item.name || itemId)); } catch (_) {}
    var chk = findActiveCheckbox();
    if (!chk) {
      state.errors[itemId] = 'Active checkbox not found';
      return advanceInactivate(state, idx);
    }
    if (!chk.checked) {
      // Fresh server render shows inactive → verified done (v0.7.7: splice!).
      return mark(state, 'verified inactive: ' + (item.name || itemId)).then(function () {
        completeQueueItem(state, itemId);
        return setStore(PASTE_KEY, state);
      }).then(function () {
        return backToSection(state.destPageUrl).then(function (r) {
          return continueAfterBack(Q4Cloner, 'inactivate', r);
        });
      });
    }
    var attempts = state.attempts[itemId] || 0;
    if (attempts >= 2) {
      state.errors[itemId] = 'still active after 2 confirmed saves' + validationSuffix() + saveViaSuffix();
      return advanceInactivate(state, idx);
    }
    try { chk.click(); } catch (_) { chk.checked = false; }
    try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
    state.attempts[itemId] = attempts + 1;
    return mark(state, 'save #' + state.attempts[itemId] + ' for ' + (item.name || itemId)).then(function () {
      return saveAndAwaitReload(15000);
    }).then(function (res) {
      if (!res.clicked) {
        return getStore(PASTE_KEY).then(function (fresh) {
          if (!fresh) return { resumed: true };
          fresh.errors[itemId] = 'Save button not found';
          return advanceFreshInactivate(fresh, itemId, Q4Cloner);
        });
      }
      if (res.reloaded) return { resumed: true, waiting: true }; // resume continues on the reloaded page
      // No reload: retry once, then record (never mark done unconfirmed).
      return getStore(PASTE_KEY).then(function (fresh) {
        if (!fresh) return { resumed: true };
        var att = (fresh.attempts[itemId] || 0) + 1;
        fresh.attempts[itemId] = att;
        if (att >= 3) {
          fresh.errors[itemId] = 'save produced no reload twice' + validationSuffix() + saveViaSuffix();
          return advanceFreshInactivate(fresh, itemId, Q4Cloner);
        }
        return setStore(PASTE_KEY, fresh).then(function () {
          return saveAndAwaitReload(15000);
        }).then(function (res2) {
          if (res2.clicked && res2.reloaded) return { resumed: true, waiting: true };
          return getStore(PASTE_KEY).then(function (fresh2) {
            if (!fresh2) return { resumed: true };
            if (!res2.clicked) fresh2.errors[itemId] = 'Save button not found';
            else fresh2.errors[itemId] = 'save produced no reload twice' + validationSuffix() + saveViaSuffix();
            return advanceFreshInactivate(fresh2, itemId, Q4Cloner);
          });
        });
      });
    });
  }

  function validationSuffix() {
    var v = readValidationSummary();
    return v ? ' — CMS says: ' + v : '';
  }

  /** advanceInactivate variant that re-resolves the index in fresh state. */
  function advanceFreshInactivate(fresh, itemId, Q4Cloner) {
    var fidx = queueIndex(fresh.queue, itemId);
    if (fidx < 0) {
      // Already gone (e.g. completed elsewhere): head back and continue.
      return backToSection(fresh.destPageUrl).then(function (r) {
        return continueAfterBack(Q4Cloner, 'inactivate', r);
      });
    }
    return advanceInactivate(fresh, fidx);
  }

  function resumePaste(Q4Cloner) {
    return getPasteState().then(function (state) {
      if (!state || !state.phase) return { resumed: false };
      // v0.12.4 tab binding: only the owner tab continues the paste.
      if (!tabOwnsRun(PASTE_KEY, state)) return { resumed: false, reason: 'not owner tab' };
      try {
        var extra = state.phase === 'inactivate'
          ? ('queue=' + (state.queue || []).length)
          : ('createQueue=' + ((state.createQueue || []).length) + ' step=' + ((state.current && state.current.step) || '-'));
        console.log('[cola:page-paste][resume] phase=' + state.phase + ' ' + extra + ' @ ' + pageFingerprint());
      } catch (_) {}
      if (state.phase === 'mother-save') return doMotherPropsSave(Q4Cloner, state); // v0.13.12
      if (state.phase === 'inactivate') return doInactivateResume(Q4Cloner, state);
      if (state.phase === 'create') return doCreateResume(Q4Cloner, state); // v0.7.6
      return { resumed: false, reason: 'unknown phase' };
    });
  }

  /**
   * v0.7.12: return to the MOTHER page and prove it. backToSection's tab
   * click may land elsewhere; a same-context arrival on a foreign page
   * aborts the whole run instead of creating there. URL-fallback reloads
   * re-verify at doCreateOnPage.
   */
  function returnToMother(Q4Cloner, state) {
    return backToSection(state.destPageUrl).then(function (r) {
      if (r && r.navigated) return { resumed: true, navigated: true };
      alog(state, 'guard', 'mother-check after Section: expected=' + identityTriple(state.destPageUrl));
      if (!identityMatchesStrict(state.destPageUrl)) return abortRun(Q4Cloner, state, 'wrong-page-after-section');
      return continueAfterBack(Q4Cloner, 'create', r);
    });
  }

  /** v0.7.6: provision loop (Add → top-3 → save → full → save → Section). */
  function doCreateResume(Q4Cloner, state) {
    if (isPageEditPage()) return doCreateOnPage(Q4Cloner, state);
    if (isModuleEditPage()) return doCreateOnModule(Q4Cloner, state);
    return Promise.resolve({ resumed: false, reason: 'neither page nor module editor' });
  }

  function findAddModuleButton() {
    try {
      var direct = document.querySelector('input[type="submit"][id*="btnAddNewModule"]');
      if (direct) return direct;
      // Fallback: submit inside the h2 whose span.title is Modules.
      var spans = document.querySelectorAll('h2.childform-title span.title');
      for (var i = 0; i < spans.length; i++) {
        if (norm(spans[i].textContent) !== 'Modules') continue;
        var h2 = spans[i].closest ? spans[i].closest('h2') : null;
        if (h2) {
          var btn = h2.querySelector('input[type="submit"]');
          if (btn) return btn;
        }
      }
    } catch (_) {}
    return null;
  }

  function findModuleTopControls() {
    // v0.7.9: label-first (the new-module page may use other ids/markup),
    // id-pattern as fallback.
    var out = { title: null, definition: null, region: null };
    try { out.title = document.querySelector('input[id*="txtModuleTitle"]'); } catch (_) {}
    out.definition = findLabeledSelect(['module type', 'module definition'], 'ddlModuleDefinition');
    out.region = findLabeledSelect(['region name'], 'ddlRegionName');
    return out;
  }

  function findLabeledSelect(labels, idFrag) {
    try {
      var dts = document.querySelectorAll('dt');
      for (var i = 0; i < dts.length; i++) {
        var t = norm(dts[i].textContent).toLowerCase();
        var hit = false;
        for (var j = 0; j < labels.length; j++) {
          if (t === labels[j] || t.indexOf(labels[j]) === 0) { hit = true; break; }
        }
        if (!hit) continue;
        var n = dts[i].nextElementSibling;
        var guard = 0;
        while (n && guard++ < 4) {
          if (n.tagName === 'DD') {
            var sel = n.querySelector ? n.querySelector('select') : null;
            if (sel) return sel;
            break;
          }
          if (n.tagName === 'DT') break;
          n = n.nextElementSibling;
        }
      }
    } catch (_) {}
    try { return document.querySelector('select[id*="' + idFrag + '"]'); } catch (_) { return null; }
  }

  /** Loose compare: lowercase, strip version qualifiers like (evergreen)/4.3.0. */
  function normLoose(s) {
    return norm(s).toLowerCase()
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s*\d+\.\d+(\.\d+)*\s*/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function moduleOptionSample(sel, n) {
    var out = [];
    try {
      var opts = Array.prototype.slice.call(sel.options);
      for (var i = 0; i < opts.length && out.length < (n || 8); i++) {
        var t = norm(opts[i].text);
        if (t && t.toLowerCase() !== 'select') out.push(t);
      }
    } catch (_) {}
    return out;
  }

  function waitSelectOptions(sel, timeoutMs) {
    if (!sel) return Promise.resolve(false);
    try {
      if (sel.options && sel.options.length > 1) return Promise.resolve(true);
    } catch (_) {}
    return pollFor(function () {
      try { return sel.options && sel.options.length > 1; } catch (_) { return false; }
    }, timeoutMs || 8000).then(function (ok) { return !!ok; });
  }

  /**
   * v0.7.9 match chain: exact value → exact text → loose text → GLOBAL_1
   * (text-or-value substring, case-insensitive). Returns { el, rule }.
   */
  function matchSelectOption(sel, value, text, allowGlobal1) {
    if (!sel) return { el: null, rule: '' };
    try {
      var opts = Array.prototype.slice.call(sel.options);
      var m = (value != null && value !== '')
        ? (opts.filter(function (o) { return o.value === String(value); })[0] || null) : null;
      if (m) return { el: m, rule: 'exact-value' };
      if (text) {
        m = opts.filter(function (o) { return norm(o.text) === norm(text); })[0] || null;
        if (m) return { el: m, rule: 'exact-text' };
        var lt = normLoose(text);
        if (lt) {
          m = opts.filter(function (o) { return normLoose(o.text) === lt; })[0] || null;
          if (m) return { el: m, rule: 'loose-text' };
        }
        // v0.7.15: closest-token — common tokens confirm the relation
        // ("Home Page Layout" → "Home Page (Evergreen)").
        m = closestTokenMatch(opts, text);
        if (m) return { el: m, rule: 'closest-token' };
      }
      // v0.7.15: GLOBAL_1 fallback is opt-in (Module Type only, never Region).
      if (allowGlobal1) {
        m = opts.filter(function (o) {
          return norm(o.text).toLowerCase().indexOf('global_1') >= 0 ||
                 String(o.value || '').toLowerCase().indexOf('global_1') >= 0;
        })[0] || null;
        if (m) return { el: m, rule: 'global_1-fallback' };
      }
      return { el: null, rule: '' };
    } catch (_) { return { el: null, rule: '' }; }
  }

  function looseTokens(s) {
    return normLoose(s).split(' ').filter(function (t) { return t; });
  }

  function isPlaceholderOption(o) {
    try {
      if (String(o.value || '') === '') return true;
      var t = norm(o.text).toLowerCase();
      return t === '' || t === 'select' || t.indexOf('inherit') === 0;
    } catch (_) { return true; }
  }

  /**
   * v0.7.15: best token-recall match. score = shared/target tokens;
   * tie-break = fewer extra option tokens, then shorter text.
   * Requires recall >= 0.5 with at least one shared token.
   */
  function closestTokenMatch(opts, text) {
    try {
      var target = looseTokens(text);
      if (!target.length) return null;
      var best = null, bestRecall = 0, bestExtra = Infinity, bestLen = Infinity;
      opts.forEach(function (o) {
        if (isPlaceholderOption(o)) return;
        var ot = looseTokens(o.text);
        if (!ot.length) return;
        var shared = 0;
        target.forEach(function (t) { if (ot.indexOf(t) >= 0) shared++; });
        var recall = shared / target.length;
        var extra = ot.filter(function (t) { return target.indexOf(t) < 0; }).length;
        var len = String(o.text || '').length;
        if (shared >= 1 && recall >= 0.5 &&
            (recall > bestRecall || (recall === bestRecall && (extra < bestExtra || (extra === bestExtra && len < bestLen))))) {
          best = o; bestRecall = recall; bestExtra = extra; bestLen = len;
        }
      });
      return best;
    } catch (_) { return null; }
  }

  function setSelectValue(sel, optEl) {
    try {
      sel.value = optEl.value;
      setNativeValue(sel, optEl.value);
      highlight(sel);
      return true;
    } catch (_) { return false; }
  }

  function selectedIsEmpty(sel) {
    try {
      if (!sel || sel.selectedIndex < 0) return true;
      var o = sel.options[sel.selectedIndex];
      if (!o) return true;
      if (String(o.value || '') !== '') return false;
      var t = norm(o.text).toLowerCase();
      return t === '' || t === 'select' || t.indexOf('inherit') === 0;
    } catch (_) { return true; }
  }

  /**
   * Step 1 of the 2-step (async in v0.7.9: waits for select options).
   * Resolves { ok, errors[], applied:{title,definition,region} }.
   */
  function fillTopThree(entry) {
    var errs = [];
    var applied = { title: false, definition: '', region: '' };
    var data = (entry && entry.data) || {};
    var top = data.topLevel || {};
    var c = findModuleTopControls();
    if (!entry) return Promise.resolve({ ok: false, errors: ['no snapshot entry'], applied: applied });
    if (top.title !== undefined && c.title) {
      setNativeValue(c.title, top.title);
      highlight(c.title);
      applied.title = true;
    } else if (top.title !== undefined) errs.push('title control missing');
    function fillDefinition() {
      if (!c.definition) { errs.push('definition control missing'); return Promise.resolve(); }
      if (c.definition.disabled) { errs.push('definition is read-only (not a new module?)'); return Promise.resolve(); }
      return waitSelectOptions(c.definition, 8000).then(function () {
        if (!top.definition) return;
        var dm = matchSelectOption(c.definition, top.definition.value, top.definition.text, true);
        if (dm.el && setSelectValue(c.definition, dm.el)) {
          applied.definition = dm.rule;
        } else {
          errs.push('definition not available for "' + (top.definition.text || top.definition.value) + '"' +
            ' (options: ' + moduleOptionSample(c.definition, 8).join(' | ') + ')');
          return;
        }
        // v0.7.9 pre-check: required field must not stay empty → no wasted Save.
        if (selectedIsEmpty(c.definition)) {
          applied.definition = '';
          errs.push('definition stayed empty after set (required)');
        }
      });
    }
    function fillRegion() {
      if (!c.region) { errs.push('region control missing'); return Promise.resolve(); }
      return waitSelectOptions(c.region, 8000).then(function () {
        if (!top.region) return;
        var rm = matchSelectOption(c.region, top.region.value, top.region.text, false);
        if (rm.el && setSelectValue(c.region, rm.el)) {
          applied.region = rm.rule;
        } else {
          errs.push('region not available for "' + (top.region.text || top.region.value) + '"' +
            ' (options: ' + moduleOptionSample(c.region, 8).join(' | ') + ')');
        }
      });
    }
    return fillDefinition().then(fillRegion).then(function () {
      return { ok: errs.length === 0, errors: errs, applied: applied };
    });
  }

  function isNewModulePage() {
    if (!isModuleEditPage()) return false;
    var c = findModuleTopControls();
    if (!c.definition) return false;
    return !c.definition.disabled;
  }

  function isFullEditor() {
    if (!isModuleEditPage()) return false;
    var c = findModuleTopControls();
    if (c.definition && c.definition.disabled) return true;
    try { if (document.querySelector('table.grid-list')) return true; } catch (_) {}
    return false;
  }

  function buildCreateQueue(snapshot) {
    var meta = ((snapshot.modules || {}).meta || []).filter(function (m) { return !m.inactive; });
    var data = (snapshot.modules || {}).data || {};
    var queue = [];
    meta.forEach(function (m) {
      var key = m.itemId || m.rowId;
      var entry = (m.itemId && data[m.itemId]) || data[key];
      if (entry) queue.push({ key: key, name: m.name || ((entry.meta && entry.meta.name) || 'Module'), entry: entry });
    });
    return queue;
  }

  /** Chain from inactivate (or fresh page) into the create phase. */
  function transitionToCreate(Q4Cloner, state) {
    // v0.7.15: re-verify (covers resumed/stale runs, not just fresh starts).
    var ready = motherReady();
    if (isPageEditPage() && !ready.ok) {
      return abortRun(Q4Cloner, state, 'mother-invalid',
        'missing: ' + ready.missing.join(' | ') + ' — fill them, Save manually, Paste again');
    }
    return getStore('q4_page_snapshot').then(function (snap) {
      var queue = snap ? buildCreateQueue(snap) : [];
      if (!queue.length) {
        tabReleaseRun(PASTE_KEY);
        return setStore(PASTE_KEY, null).then(function () {
          try {
            completeOverlay({
              title: 'Paste modules finished',
              lines: [
                ((state.done || []).length) + ' existing modules inactivated.',
                'No module contents to provision (snapshot has no data).'
              ]
            });
          } catch (_) {}
          return { resumed: true, finished: true };
        });
      }
      var next = {
        phase: 'create', destPageUrl: state.destPageUrl, selection: state.selection,
        createQueue: queue, current: null, done: [], errors: {}, attempts: {},
        total: queue.length, startedAt: new Date().toISOString()
      };
      // v0.12.4: carry the tab binding across the phase transition.
      try {
        if (typeof window !== 'undefined' && window.Q4TabBinding) {
          if (state.tabToken) {
            next.tabToken = state.tabToken;
            window.Q4TabBinding.claim(PASTE_KEY, state.tabToken);
          } else {
            next.tabToken = window.Q4TabBinding.claim(PASTE_KEY);
          }
        } else if (state.tabToken) {
          next.tabToken = state.tabToken;
        }
        if (state.ownerTabId != null) next.ownerTabId = state.ownerTabId;
        if (state.ownerUrl) next.ownerUrl = state.ownerUrl;
      } catch (_) {}
      alog(next, 'transition', 'inactivate → create (' + next.total + ' to provision)');
      return setStore(PASTE_KEY, next).then(function () {
        if (isPageEditPage()) return doCreateOnPage(Q4Cloner, next);
        if (!go(next.destPageUrl || window.location.href)) return abortRun(Q4Cloner, next, 'missing-url');
        return { resumed: true, navigated: true };
      });
    });
  }

  function finalizeCreate(Q4Cloner, state) {
    alog(state, 'finalize', 'create complete: ' + (state.done || []).length + ' done, ' + Object.keys(state.errors || {}).length + ' errors');
    var summary = {
      at: new Date().toISOString(),
      created: state.done || [],
      results: state.results || {},
      errors: state.errors || {}
    };
    return getStore('q4_page_snapshot').then(function (snap) {
      if (snap) {
        snap.modulesPaste = summary;
        return setStore('q4_page_snapshot', snap);
      }
      return null;
    }).then(function () {
      tabReleaseRun(PASTE_KEY);
      return setStore(PASTE_KEY, null);
    }).then(function () {
      var errCount = Object.keys(summary.errors).length;
      try {
        completeOverlay({
          title: errCount ? 'Modules provisioned — review errors' : 'All modules provisioned!',
          lines: [
            summary.created.length + ' modules created' + (errCount ? ', ' + errCount + ' with errors.' : '.'),
            'Review the new modules and click Save on the page if needed.'
          ]
        });
      } catch (_) {}
      try {
        if (Q4Cloner) Q4Cloner.showToast(summary.created.length + ' modules provisioned' + (errCount ? ' (' + errCount + ' errors)' : '') + '!', errCount ? 'warn' : 'success');
      } catch (_) {}
      return { resumed: true, finished: true, summary: summary };
    });
  }

  function doCreateOnPage(Q4Cloner, state) {
    if (!state.createQueue.length) return finalizeCreate(Q4Cloner, state);
    // v0.7.9/v0.7.11: verify the MOTHER page identity here — right after a
    // Section-tab return, right before Add. Module pages are never checked
    // (their SectionId differs from the mother's by design).
    alog(state, 'guard', 'mother-check before Add: expected=' + identityTriple(state.destPageUrl));
    if (!identityMatchesStrict(state.destPageUrl)) return abortRun(Q4Cloner, state, 'wrong-page');
    // v0.7.14: save the (dirty) mother before Add — except the very first
    // module, when she is still clean.
    if (state.pageDirty) return doMotherSave(Q4Cloner, state);
    var item = state.createQueue[0];
    var pos = (state.total || 1) - state.createQueue.length + 1;
    try { showOverlay('Creating modules. Please wait…', 'Module ' + pos + ' of ' + (state.total || '?') + ' — ' + (item.name || item.key)); } catch (_) {}
    var btn = findAddModuleButton();
    if (!btn) {
      state.errors[item.key] = 'Add-module button not found';
      state.createQueue.shift();
      return setStore(PASTE_KEY, state).then(function () {
        return doCreateOnPage(Q4Cloner, state);
      });
    }
    try { btn.click(); } catch (_) {}
    return clickAddAndWait(Q4Cloner, 2);
  }

  /** Click Add, wait for the new-module editor; retry once, then skip the item. */
  function clickAddAndWait(Q4Cloner, triesLeft) {
    return pollFor(isNewModulePage, 15000).then(function (arrived) {
      return getStore(PASTE_KEY).then(function (fresh) {
        if (!fresh || fresh.phase !== 'create') return { resumed: true };
        var head = fresh.createQueue[0];
        if (!head) return doCreateOnPage(Q4Cloner, fresh);
        if (arrived) {
          fresh.current = { key: head.key, name: head.name, step: 'top3' };
          return setStore(PASTE_KEY, fresh).then(function () {
            return doCreateTop3(Q4Cloner, fresh);
          });
        }
        if (triesLeft <= 1) {
          fresh.errors[head.key] = 'add did not open the editor twice';
          fresh.createQueue.shift();
          return setStore(PASTE_KEY, fresh).then(function () {
            return doCreateOnPage(Q4Cloner, fresh);
          });
        }
        var k = head.key + ':add';
        fresh.attempts[k] = (fresh.attempts[k] || 0) + 1;
        return setStore(PASTE_KEY, fresh).then(function () {
          try {
            var b = findAddModuleButton();
            if (b) b.click();
          } catch (_) {}
          return clickAddAndWait(Q4Cloner, triesLeft - 1);
        });
      });
    });
  }

  function doCreateTop3(Q4Cloner, state) {
    var cur = state.current;
    var entry = state.createQueue[0] && state.createQueue[0].entry;
    if (!cur || !entry) {
      return returnToMother(Q4Cloner, state);
    }
    var fillP = null;
    try { fillP = Promise.resolve(fillTopThree(entry)); }
    catch (e) { fillP = Promise.resolve({ ok: false, errors: [String((e && e.message) || e)], applied: {} }); }
    return fillP.then(function (fill) {
      if (fill.errors.length) {
        var k = cur.key + ':top3';
        state.attempts[k] = (state.attempts[k] || 0) + 1;
        if (state.attempts[k] >= 2) {
          state.errors[cur.key] = 'top-3 failed: ' + fill.errors.join(' | ');
          shiftCreateItem(state);
          return setStore(PASTE_KEY, state).then(function () {
            return mark(state, 'top-3 given up: ' + (cur.name || cur.key));
          }).then(function () {
            return returnToMother(Q4Cloner, state);
          });
        }
        // Refill once (select options may still be settling) — no Save while required is empty.
        return setStore(PASTE_KEY, state).then(function () {
          return doCreateTop3(Q4Cloner, state);
        });
      }
      cur.step = 'full';
      var rule = (fill.applied && fill.applied.definition) || '?';
      return setStore(PASTE_KEY, state).then(function () {
        return mark(state, 'top-3 filled (def:' + rule + '), saving: ' + (cur.name || cur.key));
      }).then(function () {
        return saveOnceWithRetry(Q4Cloner, cur.key + ':save1', 'first save produced no reload twice');
      }).then(function (outcome) {
        if (outcome === 'failed') {
          return getStore(PASTE_KEY).then(function (fresh) {
            if (!fresh) return { resumed: true };
            return returnToMother(Q4Cloner, fresh);
          });
        }
        return { resumed: true, waiting: true }; // reload resumes at step 'full'
      });
    });
  }

  function doCreateFull(Q4Cloner, state) {
    var cur = state.current;
    var head = state.createQueue[0];
    if (!cur || !head || !head.entry) {
      return returnToMother(Q4Cloner, state);
    }
    var injectP = null;
    try {
      injectP = (Q4Cloner && Q4Cloner.injectData) ? Q4Cloner.injectData(head.entry.data) : Promise.resolve({ success: false, appliedCount: 0, missedProps: ['injectData unavailable'] });
    } catch (e) {
      injectP = Promise.resolve({ success: false, appliedCount: 0, missedProps: [String((e && e.message) || e)] });
    }
    return Promise.resolve(injectP).then(function (res) {
      state.results = state.results || {};
      state.results[cur.key] = {
        name: cur.name,
        applied: (res && res.appliedCount) || 0,
        missed: (res && res.missedProps) || []
      };
      cur.step = 'verify';
      return setStore(PASTE_KEY, state);
    }).then(function () {
      return mark(state, 'full pasted, saving: ' + (cur.name || cur.key));
    }).then(function () {
      return saveOnceWithRetry(Q4Cloner, cur.key + ':save2', 'second save produced no reload twice');
    }).then(function (outcome) {
      if (outcome === 'failed') {
        return getStore(PASTE_KEY).then(function (fresh) {
          if (!fresh) return { resumed: true };
          return returnToMother(Q4Cloner, fresh);
        });
      }
      return { resumed: true, waiting: true }; // reload resumes at step 'verify'
    }).catch(function (e) {
      state.errors[cur.key] = 'full inject failed: ' + String((e && e.message) || e);
      completeCreateItem(state);
      return setStore(PASTE_KEY, state).then(function () {
        return returnToMother(Q4Cloner, state);
      });
    });
  }

  function doCreateVerify(Q4Cloner, state) {
    var cur = state.current;
    var head = state.createQueue[0];
    if (cur && head && head.entry && head.entry.data && head.entry.data.topLevel) {
      try {
        var c = findModuleTopControls();
        var want = head.entry.data.topLevel.title;
        if (want !== undefined && c.title && c.title.value !== want) {
          state.errors[cur.key] = 'verify mismatch: title is "' + c.title.value + '"';
        }
      } catch (_) {}
    }
    return shiftCreateAndBack(Q4Cloner, state);
  }

  function shiftCreateAndBack(Q4Cloner, state) {
    completeCreateItem(state);
    // v0.7.14: mother is dirty after a creation — save her before next Add.
    state.pageDirty = true;
    return setStore(PASTE_KEY, state).then(function () {
      return returnToMother(Q4Cloner, state);
    });
  }

  /**
   * v0.7.14: save the MOTHER page before the next Add (the CMS requires a
   * saved page before adding modules; stale state creates elsewhere).
   * Reload resumes the run (flag already cleared). No reload after one
   * retry, or missing button → abort the whole run (user decision).
   */
  function doMotherSave(Q4Cloner, state) {
    state.pageDirty = false;
    return setStore(PASTE_KEY, state).then(function () {
      return mark(state, 'mother saving before Add');
    }).then(function () {
      return saveAndAwaitReload(20000);
    }).then(function (res) {
      if (res.reloaded) return { resumed: true, waiting: true };
      return mark(state, 'mother save retry (no reload)').then(function () {
        return saveAndAwaitReload(20000);
      }).then(function (res2) {
        if (res2.reloaded) return { resumed: true, waiting: true };
        return abortRun(Q4Cloner, state, res2.clicked ? 'mother-save-timeout' : 'mother-save-missing');
      });
    });
  }

  /**
   * v0.13.12: persist the destination page's freshly injected properties
   * BEFORE the modules run touches anything. The inactivate phase navigates
   * to module editors, so an unsaved mother page would reload from the server
   * and lose every pasted property.
   *
   * The state is flipped to 'inactivate' and persisted BEFORE clicking Save:
   * a successful Save reloads the page (this context dies), so the resumed
   * load must already know to continue with the module run. If the page
   * refuses to save twice (required fields, validation), the whole run aborts
   * with the reason surfaced — never a silent loss of properties.
   */
  function doMotherPropsSave(Q4Cloner, state) {
    state.phase = 'inactivate';
    state.propsSaved = true;
    return setStore(PASTE_KEY, state).then(function () {
      return mark(state, 'saving page properties before modules');
    }).then(function () {
      return saveAndAwaitReload(20000);
    }).then(function (res) {
      if (res.reloaded) return { resumed: true, waiting: true };
      return mark(state, 'properties save retry (no reload)').then(function () {
        return saveAndAwaitReload(20000);
      }).then(function (res2) {
        if (res2.reloaded) return { resumed: true, waiting: true };
        return abortRun(Q4Cloner, state, res2.clicked ? 'mother-save-timeout' : 'mother-save-missing');
      });
    });
  }

  function doCreateOnModule(Q4Cloner, state) {
    // v0.7.14: step-resolution breadcrumb (closes the gap after save CLICKED).
    try {
      alog(state, 'module-step',
        'step=' + ((state.current && state.current.step) || '(new)') +
        ' fullEditor=' + isFullEditor() +
        ' head=' + ((state.createQueue[0] && state.createQueue[0].key) || '-'));
    } catch (_) {}
    // v0.7.11: NO identity check here — module editors carry a different
    // SectionId than their mother page by design. The check belongs to
    // doCreateOnPage (after the 2nd save + Section return), never here.
    if (!state.current) {
      var head = state.createQueue[0];
      if (!head) return returnToMother(Q4Cloner, state);
      // Arrived via Add click: start at top-3. Defensive fill first: if the
      // editor already settled to full, top-3 values still get set.
      state.current = { key: head.key, name: head.name, step: 'top3' };
      return setStore(PASTE_KEY, state).then(function () {
        return doCreateTop3(Q4Cloner, state);
      });
    }
    if (state.current.step === 'top3') {
      if (isFullEditor()) {
        var dent = state.createQueue[0] && state.createQueue[0].entry;
        var dfill = null;
        try { dfill = dent ? Promise.resolve(fillTopThree(dent)) : Promise.resolve(null); }
        catch (_) { dfill = Promise.resolve(null); }
        return dfill.then(function () {
          state.current.step = 'full';
          return setStore(PASTE_KEY, state);
        }).then(function () {
          return doCreateFull(Q4Cloner, state);
        });
      }
      return doCreateTop3(Q4Cloner, state);
    }
    if (state.current.step === 'full') {
      // v0.7.7: first save may not have taken (CMS validation) — the editor
      // is still new. Redo top-3 once instead of injecting into the wrong DOM.
      if (!isFullEditor()) {
        var rk = state.current.key + ':refill';
        state.attempts[rk] = (state.attempts[rk] || 0) + 1;
        if (state.attempts[rk] >= 2) {
          state.errors[state.current.key] = 'first save did not take (still new editor)' + validationSuffix();
          shiftCreateItem(state);
          return setStore(PASTE_KEY, state).then(function () {
            return returnToMother(Q4Cloner, state);
          });
        }
        state.current.step = 'top3';
        return setStore(PASTE_KEY, state).then(function () {
          return doCreateTop3(Q4Cloner, state);
        });
      }
      return doCreateFull(Q4Cloner, state);
    }
    return doCreateVerify(Q4Cloner, state);
  }

  // ---------- storage (chrome.storage with localStorage fallback) ----------
  function getStore(key) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.get([key], function (o) { res(o[key]); }); });
    }
    try { var v = localStorage.getItem(key); return Promise.resolve(v ? JSON.parse(v) : null); }
    catch (_) { return Promise.resolve(null); }
  }
  function setStore(key, value) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.set({ [key]: value }, res); });
    }
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
    return Promise.resolve();
  }

  function defaultSelection() { return { props: true, modules: true }; }

  function getSelection() {
    return getStore('q4_page_selection').then(function (sel) {
      if (sel && typeof sel === 'object') {
        return {
          props: sel.props !== false,
          modules: sel.modules !== false
        };
      }
      return defaultSelection();
    });
  }

  if (typeof window !== 'undefined') {
    window.Q4Page = {
      VERSION: VERSION,
      DL_SELECTORS: DL_SELECTORS,
      isPageEditPage: isPageEditPage,
      findPropsDL: findPropsDL,
      extractProperties: extractProperties,
      extractAll: extractAll,
      findModulesTable: findModulesTable,
      listModules: listModules,
      parseItemId: parseItemId,
      isModuleEditPage: isModuleEditPage,
      startCrawl: startCrawl,
      getCrawlState: getCrawlState,
      cancelCrawl: cancelCrawl,
      claimCrawl: claimCrawl,
      resumeCrawl: resumeCrawl,
      saveModuleData: saveModuleData,
      getPasteState: getPasteState,
      cancelPasteState: cancelPasteState,
      claimPaste: claimPaste,
      startModulesPaste: startModulesPaste,
      resumePaste: resumePaste,
      backToSection: backToSection,
      clickSaveButton: clickSaveButton,
      findSectionTabLink: findSectionTabLink,
      setSaveImpl: setSaveImpl,
      lastSaveVia: function () { try { return saveVia; } catch (_) { return 'none'; } },
      injectProperties: injectProperties,
      injectAll: injectAll,
      getSelection: getSelection,
      setSelection: function (sel) { return setStore('q4_page_selection', sel); },
      defaultSelection: defaultSelection,
      getSnapshot: function () { return getStore('q4_page_snapshot'); },
      setSnapshot: function (snap) { return setStore('q4_page_snapshot', snap); },
      getLastPaste: function () {
        return getStore('q4_page_snapshot').then(function (snap) {
          return (snap && snap.lastPaste) || null;
        });
      },
      setLastPaste: function (report) {
        return getStore('q4_page_snapshot').then(function (snap) {
          if (!snap) return null;
          snap.lastPaste = report;
          return setStore('q4_page_snapshot', snap).then(function () { return snap; });
        });
      },
      clearLastPaste: function () {
        return getStore('q4_page_snapshot').then(function (snap) {
          if (snap && snap.lastPaste) {
            delete snap.lastPaste;
            return setStore('q4_page_snapshot', snap);
          }
          return null;
        });
      },
      locateField: locateField,
      markMissed: markMissed,
      markMissedByKey: markMissedByKey,
      unmarkMissed: unmarkMissed,
      dismissReportItems: dismissReportItems,
      showOverlay: showOverlay,
      completeOverlay: completeOverlay,
      failOverlay: failOverlay,
      hideOverlay: hideOverlay
    };
  }

  // Export pure helpers for node-based fixture tests.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VERSION: VERSION, SCOPE: SCOPE, DL_SELECTORS: DL_SELECTORS, norm: norm, normLoose: normLoose, matchSelectOption: matchSelectOption, closestTokenMatch: closestTokenMatch };
  }
})();
