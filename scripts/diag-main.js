/**
 * Cola - Diagnostic MAIN world probe (v0.4.0-diag)
 * Executed in page's MAIN world via <script> injection or chrome.scripting.executeScript({world:'MAIN'}).
 * Logs detailed editor state to console for diagnosis of Embed/WYSIWYG failures.
 * Do NOT ship in release — diagnostics only.
 */
(function () {
  const tag = '[Q4Cloner][DIAG][MAIN]';
  try {
    const textareas = Array.from(document.querySelectorAll('textarea')).map(t => ({
      id: t.id || '(no-id)',
      name: t.name || '',
      cls: t.className || '',
      valLen: (t.value || '').length,
      valStart: (t.value || '').slice(0, 120).replace(/\n/g, '\\n')
    }));
    const cmCount = document.querySelectorAll('.CodeMirror').length;
    const cmInfos = Array.from(document.querySelectorAll('.CodeMirror')).map((el, i) => {
      const cm = el.CodeMirror;
      let taId = null;
      try { taId = cm && cm.getTextArea ? cm.getTextArea().id : null; } catch (_) {}
      return { idx: i, hasCM: !!cm, taId: taId || '(no-ta)', lineCount: cm ? (cm.lineCount ? cm.lineCount() : '?') : 0, valLen: cm ? (cm.getValue ? cm.getValue().length : '?') : 0 };
    });
    // jQuery data fallback
    let jqCM = null;
    try {
      const ta = document.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
      if (ta && window.jQuery) jqCM = window.jQuery(ta).data('CodeMirror') ? 'found via jQuery.data' : 'jQuery present but no data';
      else if (window.jQuery) jqCM = 'jQuery present, ta not found';
      else jqCM = 'no jQuery';
    } catch (e) { jqCM = 'jQuery error: ' + e.message; }

    const tinymceExists = !!window.tinymce;
    const tinyMCEExists = !!window.tinyMCE;
    let tmceInfo = null;
    try {
      const tmce = window.tinymce || window.tinyMCE;
      if (tmce) {
        const editors = tmce.editors ? (Array.isArray(tmce.editors) ? tmce.editors : Object.values(tmce.editors)) : [];
        tmceInfo = {
          hasGet: typeof tmce.get === 'function',
          editorsCount: editors.length,
          editorIds: editors.map(e => e.id + (e.initialized ? '' : ' (not init)')),
          activeId: tmce.activeEditor ? tmce.activeEditor.id : '(none)',
          triggerSaveExists: typeof tmce.triggerSave === 'function'
        };
        editors.forEach(e => {
          try {
            const bodyHtml = e.getContent ? e.getContent().slice(0, 120) : '(no getContent)';
            const bodyLen = e.getContent ? e.getContent().length : 0;
            const bInner = e.getBody ? e.getBody().innerHTML.slice(0, 80) : '';
            console.log(tag, 'editor', e.id, 'contentLen', bodyLen, 'start', bodyHtml.replace(/\n/g,'\\n'), 'bodyInner', bInner.replace(/\n/g,'\\n'));
          } catch (err) { console.log(tag, 'editor', e.id, 'error', err.message); }
        });
      }
    } catch (e) { tmceInfo = 'tmce error: ' + e.message; }

    const wysiwygTa = document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
    const wysiwygIfr = wysiwygTa ? document.getElementById(wysiwygTa.id + '_ifr') : null;
    const ifrInner = wysiwygIfr && wysiwygIfr.contentDocument ? (wysiwygIfr.contentDocument.body ? wysiwygIfr.contentDocument.body.innerHTML.slice(0, 200) : '(no body)') : '(no ifr doc)';
    const accordion = document.querySelector('.accordion-container');
    const accordions = Array.from(document.querySelectorAll('.accordion-container')).map((c,i)=>({idx:i, open:c.classList.contains('accordion-container--open'), display: getComputedStyle(c.querySelector('.accordion-content')||c).display}));

    console.log(tag, 'textareas', textareas);
    console.log(tag, 'CodeMirror', { cmCount, cmInfos, jqCM, windowCodeMirror: typeof window.CodeMirror });
    console.log(tag, 'tinymce', { tinymceExists, tinyMCEExists, tmceInfo });
    console.log(tag, 'wysiwygTa', wysiwygTa ? {id:wysiwygTa.id, valLen:(wysiwygTa.value||'').length, valStart:(wysiwygTa.value||'').slice(0,120).replace(/\n/g,'\\n')} : null, 'ifrInner', ifrInner.replace(/\n/g,'\\n').slice(0,200));
    console.log(tag, 'accordions', accordions);
    console.log(tag, 'location', window.location.href, 'hostname', window.location.hostname);
    // Expose for content script bridge
    window.__Q4ClonerDiag = { textareas, cmCount, cmInfos, jqCM, tinymceExists, tinyMCEExists, tmceInfo, wysiwygTa: wysiwygTa ? {id: wysiwygTa.id, valLen: wysiwygTa.value.length} : null, ifrInnerLen: ifrInner.length, accordions };
  } catch (e) {
    console.error(tag, 'probe error', e);
  }
})();
