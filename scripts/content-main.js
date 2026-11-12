/**
 * Cola
 * Content MAIN bridge (v0.15.4)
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

  function injectEmbed(payload, waitMs) {
    return new Promise(function (resolve) {
      try {
        const ta = findEmbedTextarea();
        if (!ta) { resolve({ ok: false, reason: 'no textarea' }); return; }
        // v0.15.4: page clone pastes right after the postback, while
        // CodeMirror may still be attaching its instance. Wait (bounded) for
        // the live instance instead of racing it.
        const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);
        let timer = null;
        let done = false;
        function finish(r) { if (timer) clearInterval(timer); done = true; resolve(r); }
        function textareaFallback() {
          ta.value = payload;
          fireFieldEvents(ta);
          return { ok: true, mode: 'textarea', waited: waitMs > 0, echoLen: (ta.value || '').length };
        }
        function attempt() {
          let cm = null;
          try { cm = findCodeMirrorFor(ta); } catch (_) {}
          if (cm && typeof cm.setValue === 'function') {
            try {
              cm.setValue(payload);
              if (typeof cm.save === 'function') cm.save();
              // v0.15.6: same guarantee as the WYSIWYG path — the form posts
              // the live textarea, so it must carry the payload even if the
              // CodeMirror instance is bound to a detached field copy.
              ta.value = payload;
              fireFieldEvents(ta);
              finish({ ok: true, mode: 'codemirror', echoLen: (ta.value || '').length });
            } catch (e) {
              finish(textareaFallback());
            }
            return;
          }
          if (Date.now() >= deadline) finish(textareaFallback());
        }
        attempt();
        if (!done) timer = setInterval(attempt, 150);
      } catch (e) {
        resolve({ ok: false, reason: String((e && e.message) || e) });
      }
    });
  }

  function findCodeMirrorFor(ta) {
    const cmEls = document.querySelectorAll('.CodeMirror');
    for (const el of cmEls) {
      if (el.CodeMirror) {
        try {
          const tid = el.CodeMirror.getTextArea ? el.CodeMirror.getTextArea().id : null;
          if (tid === ta.id) return el.CodeMirror;
        } catch (_) {}
      }
    }
    return ta.CodeMirror || null;
  }

  function fireFieldEvents(ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
    if (window.jQuery) {
      try { window.jQuery(ta).trigger('change'); } catch (_) {}
    }
  }

  /** Live TinyMCE instance for the textarea, or null while init is in flight. */
  function findWysiwygEditor(ta) {
    const tmce = window.tinymce || window.tinyMCE || null;
    if (!tmce) return null;
    let editor = null;
    try { editor = tmce.get ? tmce.get(ta.id) : null; } catch (_) {}
    if (!editor && tmce.activeEditor) {
      try {
        const exact = tmce.get ? tmce.get(ta.id) : null;
        if (tmce.activeEditor.id === ta.id || !exact) editor = tmce.activeEditor;
      } catch (_) {}
    }
    return (editor && typeof editor.setContent === 'function') ? editor : null;
  }

  function injectWysiwyg(payload, waitMs) {
    return new Promise(function (resolve) {
      try {
        const ta = findWysiwygTextarea();
        if (!ta) { resolve({ ok: false, reason: 'no textarea' }); return; }
        // v0.15.4: page clone pastes right after the postback, while TinyMCE
        // is still initializing. The old code wrote the pre-init iframe body
        // in that window, and TinyMCE's init then reset it from the (empty)
        // textarea — content silently lost. Wait (bounded) for the live
        // editor instance instead.
        const deadline = Date.now() + Math.max(0, Number(waitMs) || 0);
        let timer = null;
        let done = false;
        function finish(r) { if (timer) clearInterval(timer); done = true; resolve(r); }
        function textareaFallback() {
          // Editor never registered: TinyMCE reads the textarea value at
          // init, so writing the field is the safe last resort.
          ta.value = payload;
          fireFieldEvents(ta);
          return { ok: true, mode: 'textarea', waited: waitMs > 0, echoLen: (ta.value || '').length };
        }
        function attempt() {
          const editor = findWysiwygEditor(ta);
          if (editor) {
            try {
              editor.setContent(payload);
              if (typeof editor.save === 'function') editor.save();
              try {
                const tmce = window.tinymce || window.tinyMCE;
                if (tmce && typeof tmce.triggerSave === 'function') tmce.triggerSave();
              } catch (_) {}
              // v0.15.6: the CMS form posts the textarea field. Live evidence
              // (Avianca): setContent on a registered editor did not persist,
              // while a plain textarea write did — some editor setups keep
              // the instance bound to a detached copy of the field (ASP.NET
              // updatepanels re-create the node). The live textarea must
              // carry the payload no matter which path ran.
              ta.value = payload;
              fireFieldEvents(ta);
              finish({ ok: true, mode: 'tinymce', echoLen: (ta.value || '').length });
            } catch (e) {
              finish(textareaFallback());
            }
            return;
          }
          if (Date.now() >= deadline) finish(textareaFallback());
        }
        attempt();
        if (!done) timer = setInterval(attempt, 150);
      } catch (e) {
        resolve({ ok: false, reason: String((e && e.message) || e) });
      }
    });
  }

  window.__Q4ClonerMain = {
    extractContentEditor,
    extractEmbed,
    extractWysiwyg,
    injectEmbed,
    injectWysiwyg,
    injectContentEditor: function (ce) {
      if (!ce || !ce.type) return Promise.resolve({ ok: false, reason: 'no ce' });
      const payload = ce.html ?? ce.raw ?? '';
      // v0.15.4: bounded wait for the destination editor to finish
      // initializing (page clone pastes right after the postback). Manual
      // pastes resolve on the first tick — the editor is already live.
      const waitMs = Math.max(0, Math.min(20000, Number(ce.waitMs) || 0));
      if (ce.type === 'embed') return injectEmbed(payload, waitMs);
      if (ce.type === 'wysiwyg') return injectWysiwyg(payload, waitMs);
      return Promise.resolve({ ok: false, reason: 'unknown type' });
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
    // v0.12.0: generalized to `setActiveClick(active)` so the same path both
    // inactivates (false) and re-activates (true); `inactivateClick` is a
    // thin wrapper and its response shape is unchanged.
    setActiveClick: function (active) {
      try {
        const chk = document.querySelector('input[type="checkbox"][id*="chkActive"]');
        if (!chk) return { ok: false, reason: 'Active checkbox not found' };
        const want = active !== false;
        let already = (chk.checked === want);
        if (!already) {
          try { chk.click(); } catch (_) { chk.checked = want; }
          try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          if (chk.checked !== want) {
            // The click toggled it back (or did nothing) — force the state.
            try { chk.checked = want; } catch (_) {}
            try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          }
          if (chk.checked !== want) return { ok: false, reason: 'could not ' + (want ? 'check' : 'uncheck') + ' Active' };
        }
        // Save even when already in the target state: a previous round may have
        // toggled without persisting (no reload), so re-saving is the retry
        // path. On save failure, restore the previous check so the caller's
        // checkbox verification can't mistake a local-only toggle for done.
        const saveRes = window.__Q4ClonerMain.clickSaveButton();
        if (!saveRes || !saveRes.ok) {
          if (!already) {
            try { chk.checked = !want; } catch (_) {}
            try { chk.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
          }
          return { ok: false, reason: (want ? 'checked' : 'unchecked') + ' but ' + ((saveRes && saveRes.reason) || 'Save failed') };
        }
        return { ok: true, already: already, alreadyInactive: !want && already };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    },
    inactivateClick: function () {
      return window.__Q4ClonerMain.setActiveClick(false);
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
      // v0.15.4: the inject may wait for the page editor to initialize, so
      // the reply is asynchronous now.
      Promise.resolve(window.__Q4ClonerMain.injectContentEditor(e.data.ce)).then(function (result) {
        window.postMessage({ type: 'q4cloner:inject:response', id: e.data.id, result }, '*');
      });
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
    } else if (e.data.type === 'q4cloner:set-active:request') {
      const result = window.__Q4ClonerMain.setActiveClick(e.data.active !== false);
      window.postMessage({ type: 'q4cloner:set-active:response', id: e.data.id, result }, '*');
    }
  });
})();
