/**
 * Cola
 * Content MAIN bridge (v0.5.0)
 * Runs in page's MAIN world (injected via <script>). Provides faithful
 * access to CodeMirror and TinyMCE instances that are invisible from
 * the content script's isolated world.
 */
(function () {
  if (window.__Q4ClonerMainInstalled) return;
  window.__Q4ClonerMainInstalled = true;

  function findEmbedTextarea() {
    return document.querySelector('textarea[id*="_q4Editor_txtBlankText"]')
      || document.querySelector('textarea[id*="txtBlankText"]')
      || document.querySelector('textarea[name*="txtBlankText"]');
  }

  function findWysiwygTextarea() {
    return document.querySelector('textarea.wysiwyg-textarea')
      || document.querySelector('textarea[id*="_q4Wysiwyg_txtWysiwyg"]')
      || document.querySelector('textarea[id*="txtWysiwyg"]');
  }

  function extractEmbed() {
    try {
      const ta = findEmbedTextarea();
      if (!ta) return null;
      let raw = '';
      // MAIN world has CodeMirror
      let cm = null;
      const cmEls = document.querySelectorAll('.CodeMirror');
      for (const el of cmEls) {
        if (el.CodeMirror) {
          try {
            const tid = el.CodeMirror.getTextArea ? el.CodeMirror.getTextArea().id : null;
            if (tid && tid.includes('txtBlankText')) { cm = el.CodeMirror; break; }
          } catch (_) {}
          if (!cm) cm = el.CodeMirror; // fallback first
        }
      }
      if (!cm && ta.CodeMirror) cm = ta.CodeMirror;
      if (!cm && window.CodeMirror && window.CodeMirror.instances) {
        try { cm = Object.values(window.CodeMirror.instances)[0] || null; } catch (_) {}
      }
      if (cm && typeof cm.getValue === 'function') {
        raw = cm.getValue();
      } else {
        raw = ta.value || '';
        if (!raw && cmEls.length) {
          const lines = document.querySelectorAll('.CodeMirror-line');
          if (lines.length) raw = Array.from(lines).map(el => el.textContent).join('\n').replace(/\u200B/g, '');
        }
      }
      return { type: 'embed', raw, html: raw };
    } catch (e) {
      return null;
    }
  }

  function extractWysiwyg() {
    try {
      const ta = findWysiwygTextarea();
      if (!ta) return null;
      let html = '';
      const tmce = window.tinymce || window.tinyMCE || null;
      if (tmce) {
        let editor = null;
        try { editor = tmce.get ? tmce.get(ta.id) : null; } catch (_) {}
        if (!editor && tmce.activeEditor) editor = tmce.activeEditor;
        if (editor && typeof editor.getContent === 'function') {
          // activeEditor may be stale if editorsCount 0 but activeId matches
          if (editor.id === ta.id) {
            html = editor.getContent();
          } else {
            let exact = null;
            try { exact = tmce.get ? tmce.get(ta.id) : null; } catch (_) {}
            html = exact ? exact.getContent() : editor.getContent();
          }
        }
        if (!html && tmce.triggerSave) {
          try { tmce.triggerSave(); html = ta.value || ''; } catch (_) {}
        }
        if (!html) {
          const ifr = document.getElementById(ta.id + '_ifr');
          if (ifr && ifr.contentDocument && ifr.contentDocument.body) {
            html = ifr.contentDocument.body.innerHTML || '';
            // TinyMCE wraps content in <p> etc; keep as is
          }
        }
      }
      if (!html) html = ta.value || '';
      return { type: 'wysiwyg', raw: html, html };
    } catch (e) {
      return null;
    }
  }

  function extractContentEditor() {
    const emb = extractEmbed();
    if (emb) return emb;
    const wys = extractWysiwyg();
    if (wys) return wys;
    return null;
  }

  function injectEmbed(payload) {
    try {
      const ta = findEmbedTextarea();
      if (!ta) return { ok: false, reason: 'no textarea' };
      let injected = false;
      const cmEls = document.querySelectorAll('.CodeMirror');
      let cm = null;
      for (const el of cmEls) {
        if (el.CodeMirror) {
          try {
            const tid = el.CodeMirror.getTextArea ? el.CodeMirror.getTextArea().id : null;
            if (tid && tid.includes('txtBlankText')) { cm = el.CodeMirror; break; }
          } catch (_) {}
          if (!cm) cm = el.CodeMirror;
        }
      }
      if (!cm && ta.CodeMirror) cm = ta.CodeMirror;
      if (cm && typeof cm.setValue === 'function') {
        cm.setValue(payload);
        if (typeof cm.save === 'function') cm.save();
        injected = true;
      }
      if (!injected) {
        ta.value = payload;
      }
      // Trigger events for CMS
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      if (window.jQuery) {
        try { window.jQuery(ta).trigger('change'); } catch (_) {}
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e.message };
    }
  }

  function injectWysiwyg(payload) {
    try {
      const ta = findWysiwygTextarea();
      if (!ta) return { ok: false, reason: 'no textarea' };
      const tmce = window.tinymce || window.tinyMCE || null;
      let injected = false;
      if (tmce) {
        let editor = null;
        try { editor = tmce.get ? tmce.get(ta.id) : null; } catch (_) {}
        if (editor && typeof editor.setContent === 'function') {
          editor.setContent(payload);
          if (typeof editor.save === 'function') editor.save();
          injected = true;
        } else if (tmce.activeEditor && typeof tmce.activeEditor.setContent === 'function') {
          // editorsCount 0 case: activeEditor is the wysiwyg
          if (tmce.activeEditor.id === ta.id || !tmce.get(ta.id)) {
            tmce.activeEditor.setContent(payload);
            if (typeof tmce.activeEditor.save === 'function') tmce.activeEditor.save();
            injected = true;
          }
        }
        if (tmce.triggerSave) try { tmce.triggerSave(); } catch (_) {}
        if (injected && tmce.activeEditor && typeof tmce.activeEditor.fire === 'function') {
          try { tmce.activeEditor.fire('change'); } catch (_) {}
        }
      }
      if (!injected) {
        const ifr = document.getElementById(ta.id + '_ifr');
        if (ifr && ifr.contentDocument && ifr.contentDocument.body) {
          ifr.contentDocument.body.innerHTML = payload;
          ta.value = payload;
          injected = true;
        } else {
          ta.value = payload;
          injected = true;
        }
      }
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.dispatchEvent(new Event('change', { bubbles: true }));
      if (window.jQuery) try { window.jQuery(ta).trigger('change'); } catch (_) {}
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e.message };
    }
  }

  window.__Q4ClonerMain = {
    extractContentEditor,
    extractEmbed,
    extractWysiwyg,
    injectEmbed,
    injectWysiwyg,
    injectContentEditor: function (ce) {
      if (!ce || !ce.type) return { ok: false, reason: 'no ce' };
      const payload = ce.html ?? ce.raw ?? '';
      if (ce.type === 'embed') return injectEmbed(payload);
      if (ce.type === 'wysiwyg') return injectWysiwyg(payload);
      return { ok: false, reason: 'unknown type' };
    },
    // v0.7.8: click the primary Save anchor in the PAGE's own context.
    // Isolated-world .click() on href="javascript:..." is CSP-blocked;
    // a page-context click behaves exactly like the user's.
    clickSaveButton: function () {
      try {
        const anchors = Array.prototype.slice.call(
          document.querySelectorAll('.form-button-panel a[id*="btnSave"]')
        );
        const norm = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
        let save = null;
        for (const a of anchors) {
          if (/btnSave$/.test(a.id || '') && norm(a.textContent) === 'Save') { save = a; break; }
        }
        if (!save) {
          for (const a of anchors) {
            if (norm(a.textContent) === 'Save') { save = a; break; }
          }
        }
        if (!save) return { ok: false, reason: 'Save button not found' };
        save.click();
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    },
    // v0.14.0: generic element click in page context (anchors with
    // javascript: hrefs, e.g. the FAQ list Save/Back buttons, are blocked
    // from the isolated world). Also used as a fallback for submit inputs.
    clickElement: function (payload) {
      try {
        const selector = payload && payload.selector;
        if (!selector) return { ok: false, reason: 'no selector' };
        const el = document.querySelector(selector);
        if (!el) return { ok: false, reason: 'element not found: ' + selector };
        el.click();
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    },
    // v0.14.0: Telerik RadEditor bridge for the FAQ question form.
    // `probe:true` only reports whether $find(id) is live (the engine polls
    // this before pushing HTML, because content scripts cannot see $find).
    faqEditor: function (payload) {
      try {
        const id = payload && payload.id;
        const html = payload && payload.html;
        let editor = null;
        try { editor = (typeof window.$find === 'function') ? window.$find(id) : null; } catch (_) { editor = null; }
        if (payload && payload.probe) {
          return { ok: true, found: !!editor, hasSetHtml: !!(editor && typeof editor.set_html === 'function') };
        }
        if (!editor) return { ok: false, found: false, reason: 'editor not found' };
        if (typeof editor.set_html !== 'function') return { ok: false, found: true, reason: 'set_html missing' };
        editor.set_html(html || '');
        return { ok: true, found: true, mode: 'api' };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    },
    // v0.8.0: run an ASP.NET postback in page context (isolated world is
    // CSP-blocked from javascript: URLs). Used for list-grid pagination.
    pagerPostBack: function (eventTarget) {
      try {
        if (!eventTarget) return { ok: false, reason: 'no event target' };
        if (typeof window.__doPostBack !== 'function') {
          return { ok: false, reason: '__doPostBack not found' };
        }
        window.__doPostBack(eventTarget, '');
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    },
    // v0.10.0: uncheck Active + click Save in page context
    // (javascript: href, same CSP story as deleteClick before it).
    // Ref: press-release.html — checkbox `input#_ctrl0_ctl19_chkActive`
    // plus Save `a[onclick="workflowSubmit(); save(); ..."]`.
    inactivateClick: function () {
      try {
        const chk = document.querySelector('input[type="checkbox"][id*="chkActive"]');
        if (!chk) return { ok: false, reason: 'Active checkbox not found' };
        let alreadyInactive = false;
        if (!chk.checked) {
          alreadyInactive = true;
        } else {
          try { chk.click(); } catch (_) { chk.checked = false; }
          try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          if (chk.checked) {
            // The click toggled it back on (or did nothing) — force off.
            try { chk.checked = false; } catch (_) {}
            try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          }
          if (chk.checked) return { ok: false, reason: 'could not uncheck Active' };
        }
        // Save even when already unchecked: a previous round may have
        // unchecked without persisting (no reload), so re-saving is the
        // retry path. On save failure, restore the check so the caller's
        // checkbox verification can't mistake a local-only uncheck for done.
        const saveRes = window.__Q4ClonerMain.clickSaveButton();
        if (!saveRes || !saveRes.ok) {
          if (!alreadyInactive) {
            try { chk.checked = true; } catch (_) {}
            try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          }
          return { ok: false, reason: 'unchecked but ' + ((saveRes && saveRes.reason) || 'Save failed') };
        }
        return { ok: true, alreadyInactive: alreadyInactive };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    }
  };

  // Bridge via window.postMessage (isolated ↔ MAIN share DOM window)
  window.addEventListener('message', function (e) {
    if (!e.data || typeof e.data.type !== 'string') return;
    if (e.data.type === 'q4cloner:ping:request') {
      // v0.10.0: bridge liveness (handlers installed?).
      window.postMessage({ type: 'q4cloner:ping:response', id: e.data.id, result: { ok: true, version: '0.11.1' } }, '*');
    } else if (e.data.type === 'q4cloner:extract:request') {
      const result = extractContentEditor();
      window.postMessage({ type: 'q4cloner:extract:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:inject:request') {
      const ce = e.data.ce;
      const result = window.__Q4ClonerMain.injectContentEditor(ce);
      window.postMessage({ type: 'q4cloner:inject:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:save:request') {
      const result = window.__Q4ClonerMain.clickSaveButton();
      window.postMessage({ type: 'q4cloner:save:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:pager:request') {
      const result = window.__Q4ClonerMain.pagerPostBack(e.data.target);
      window.postMessage({ type: 'q4cloner:pager:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:click:request') {
      const result = window.__Q4ClonerMain.clickElement(e.data.ce || {});
      window.postMessage({ type: 'q4cloner:click:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:postback:request') {
      const result = window.__Q4ClonerMain.pagerPostBack((e.data.ce || {}).target);
      window.postMessage({ type: 'q4cloner:postback:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:faqeditor:request') {
      const result = window.__Q4ClonerMain.faqEditor(e.data.ce || {});
      window.postMessage({ type: 'q4cloner:faqeditor:response', id: e.data.id, result }, '*');
    } else if (e.data.type === 'q4cloner:inactivate:request') {
      const result = window.__Q4ClonerMain.inactivateClick();
      window.postMessage({ type: 'q4cloner:inactivate:response', id: e.data.id, result }, '*');
    }
  });
})();
