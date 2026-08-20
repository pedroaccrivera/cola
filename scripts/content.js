/**
 * Cola - CMS Module Duplicator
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

  // --- DIAGNOSTIC HELPERS (v0.4.0-diag) ---
  _diagIsolatedLog(context) {
    const tag = '[Q4Cloner][DIAG][ISOLATED]' + (context ? ' ' + context : '');
    try {
      const root = this.getEditContainer();
      const taAll = Array.from(document.querySelectorAll('textarea')).map(t => ({ id: t.id || '(no-id)', name: t.name || '', cls: (t.className||'').split(' ').slice(0,2).join(' '), valLen: (t.value||'').length }));
      const cmTextarea = root.querySelector('textarea[id*="_q4Editor_txtBlankText"]') || document.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
      const cmWrapper = cmTextarea ? (cmTextarea.closest('.q4editor')?.querySelector('.CodeMirror') || root.querySelector('.q4editor .CodeMirror') || root.querySelector('.CodeMirror') || document.querySelector('.CodeMirror')) : null;
      const cmCount = document.querySelectorAll('.CodeMirror').length;
      const wysiwygTa = root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]') || document.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
      const wysiwygIfr = wysiwygTa ? document.getElementById(wysiwygTa.id + '_ifr') : null;
      console.log(tag, 'root', root.id || root.className || '(body)', 'root==body', root===document.body);
      console.log(tag, 'all textareas', taAll);
      console.log(tag, 'cmTextarea', cmTextarea ? {id: cmTextarea.id, valLen: (cmTextarea.value||'').length, valStart: (cmTextarea.value||'').slice(0,80).replace(/\n/g,'\\n')} : null);
      console.log(tag, 'cmWrapper', !!cmWrapper, 'hasCM', !!cmWrapper?.CodeMirror, 'taCM', !!cmTextarea?.CodeMirror, 'global CodeMirror', typeof window.CodeMirror, 'cmCount', cmCount);
      if (cmWrapper && cmCount) {
        Array.from(document.querySelectorAll('.CodeMirror')).forEach((el,i)=>{
          let taId=null; try{ taId=el.CodeMirror?.getTextArea?.()?.id; }catch(_){}
          console.log(tag, 'cm['+i+']', {hasCM:!!el.CodeMirror, taId:taId||'?', lineCount: el.CodeMirror?.lineCount?.() ?? '?'});
        });
      }
      console.log(tag, 'wysiwygTa', wysiwygTa ? {id: wysiwygTa.id, cls: wysiwygTa.className, valLen: (wysiwygTa.value||'').length, valStart: (wysiwygTa.value||'').slice(0,80).replace(/\n/g,'\\n')} : null);
      console.log(tag, 'wysiwyg ifr', wysiwygIfr ? {id: wysiwygIfr.id, hasDoc: !!wysiwygIfr.contentDocument, bodyLen: wysiwygIfr.contentDocument?.body?.innerHTML?.length ?? 0} : null);
      console.log(tag, 'tinymce isolated', { exists: !!window.tinymce, hasGet: typeof window.tinymce?.get === 'function', editorsLen: window.tinymce?.editors ? (Array.isArray(window.tinymce.editors)?window.tinymce.editors.length:Object.keys(window.tinymce.editors).length) : 0, activeId: window.tinymce?.activeEditor?.id || '(none)' });
      console.log(tag, 'tinyMCE capital', !!window.tinyMCE);
      console.log(tag, 'accordions', Array.from(document.querySelectorAll('.accordion-container')).map((c,i)=>({i, open:c.classList.contains('accordion-container--open')})));
      console.log(tag, 'location', window.location.href);
    } catch (e) {
      console.error(tag, 'log error', e);
    }
  },

  _diagProbeMainWorld() {
    // Inject <script> to log MAIN world state (where tinymce lives)
    try {
      const src = chrome.runtime ? chrome.runtime.getURL('scripts/diag-main.js') : null;
      if (src) {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => s.remove();
        (document.head || document.documentElement).appendChild(s);
      } else {
        // Fallback inline
        const s = document.createElement('script');
        s.textContent = '(' + function() {
          const tag='[Q4Cloner][DIAG][MAIN-inline]';
          console.log(tag, 'window.tinymce', !!window.tinymce, 'editors', window.tinymce?.editors ? Object.keys(window.tinymce.editors).length : 0);
        }.toString() + ')()';
        (document.head || document.documentElement).appendChild(s);
        s.remove();
      }
    } catch (e) {
      console.warn('[Q4Cloner][DIAG] MAIN probe inject failed', e);
    }
  },

  // Extract all configuration data from the current page
  extractData() {
    // DIAG: log isolated world before any mutations
    try { this._diagIsolatedLog('extractData:enter'); } catch(_){}
    try { this._diagProbeMainWorld(); } catch(_){}

    // Expand all accordions so all fields are available
    this.openAllAccordions();
    // DIAG: after accordion open (sync) — re-log after short delay to catch async init
    setTimeout(() => { try { this._diagIsolatedLog('extractData:+300ms'); } catch(_){} }, 300);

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
    // Detect which rich editor is present on this module page. Only one is expected.
    try {
      const cmTextarea = root.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
      if (cmTextarea) {
        let raw = '';
        // Prefer CodeMirror instance when available (v5)
        const cmWrapper = cmTextarea.closest('.q4editor')?.querySelector('.CodeMirror')
          || root.querySelector('.q4editor .CodeMirror')
          || root.querySelector('.CodeMirror');
        const cmInstance = (cmWrapper && cmWrapper.CodeMirror) || cmTextarea.CodeMirror || null;
        if (cmInstance && typeof cmInstance.getValue === 'function') {
          raw = cmInstance.getValue();
        } else {
          raw = cmTextarea.value || '';
          // Fallback: read rendered lines if textarea is stale
          if (!raw) {
            const codeLines = root.querySelectorAll('.CodeMirror-line');
            if (codeLines.length) {
              raw = Array.from(codeLines).map(el => el.textContent).join('\n').replace(/\u200B/g, '');
            }
          }
        }
        data.contentEditor = { type: 'embed', raw, html: raw };
      } else {
        const wysiwygTextarea = root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
        if (wysiwygTextarea) {
          let html = '';
          try {
            const tmce = (typeof window !== 'undefined' && window.tinymce) ? window.tinymce : null;
            if (tmce) {
              const editor = tmce.get(wysiwygTextarea.id) || tmce.activeEditor || null;
              if (editor && typeof editor.getContent === 'function') {
                // Ensure we use the correct editor instance when multiple exist
                if (editor.id === wysiwygTextarea.id) {
                  html = editor.getContent();
                } else {
                  const exact = tmce.get(wysiwygTextarea.id);
                  html = exact ? exact.getContent() : editor.getContent();
                }
              }
            }
          } catch (_) {}
          if (!html) {
            html = wysiwygTextarea.value || '';
          }
          data.contentEditor = { type: 'wysiwyg', raw: html, html };
        }
      }
    } catch (_) {}

    // DIAG: log what was actually captured
    try {
      console.log('[Q4Cloner][DIAG][ISOLATED] extractData:result', {
        contentEditor: data.contentEditor ? { type: data.contentEditor.type, rawLen: (data.contentEditor.raw||'').length, htmlLen: (data.contentEditor.html||'').length, start: (data.contentEditor.raw||data.contentEditor.html||'').slice(0,100).replace(/\n/g,'\\n') } : null,
        propCount: data.propCount,
        topLevel: data.topLevel
      });
      // Also log MAIN world snapshot after a tick
      setTimeout(() => {
        try {
          if (window.__Q4ClonerDiag) console.log('[Q4Cloner][DIAG] MAIN snapshot available as window.__Q4ClonerDiag', window.__Q4ClonerDiag);
        } catch(_){}
      }, 600);
    } catch(_){}

    return data;
  },

  // Apply stored configuration data to the current page
  injectData(data) {
    if (!data) {
      this.showToast('No configuration data found to paste.', 'warn');
      return { success: false, error: 'No data' };
    }

    // Expand all closed accordions before injecting
    this.openAllAccordions();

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
                  const targetTexts = new Set((propData.texts || []).map(t => t.toLowerCase()));
                  Array.from(multiSelect.options).forEach(opt => {
                    opt.selected = targetValues.has(opt.value) || targetTexts.has(opt.text.trim().toLowerCase());
                  });
                  this.triggerChange(multiSelect);
                  markElement(multiSelect);
                  appliedCount++;
                }
              } else if (propData.type === 'select') {
                const select = valueCell.querySelector('select:not([multiple])');
                if (select) {
                  let matched = Array.from(select.options).find(opt => opt.value === propData.value);
                  if (!matched && propData.text) {
                    matched = Array.from(select.options).find(opt => opt.text.trim().toLowerCase() === propData.text.toLowerCase());
                  }
                  if (matched) {
                    select.value = matched.value;
                  } else if (propData.value !== undefined) {
                    select.value = propData.value;
                  }
                  this.triggerChange(select);
                  markElement(select);
                  appliedCount++;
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

    // 4. Content Editors — Embed HTML (CodeMirror) and WYSIWYG (TinyMCE) — v0.5.0
    if (data.contentEditor) {
      const ce = data.contentEditor;
      if (ce.type === 'embed') {
        const cmTextarea = root.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
        if (cmTextarea) {
          const cmWrapper = cmTextarea.closest('.q4editor')?.querySelector('.CodeMirror')
            || root.querySelector('.q4editor .CodeMirror')
            || root.querySelector('.CodeMirror');
          const cmInstance = (cmWrapper && cmWrapper.CodeMirror) || cmTextarea.CodeMirror || (root.querySelector('.CodeMirror')?.CodeMirror) || null;
          const payload = ce.raw ?? ce.html ?? '';
          let injected = false;
          if (cmInstance && typeof cmInstance.setValue === 'function') {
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
          // Destination does not have an HTML editor — surface in toast
          const hasWysiwyg = !!root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
          if (hasWysiwyg) {
            missedProps.push('[HTML] content skipped — destination is WYSIWYG');
          } else {
            missedProps.push('[HTML Content]');
          }
        }
      } else if (ce.type === 'wysiwyg') {
        const wysiwygTextarea = root.querySelector('textarea.wysiwyg-textarea, textarea[id*="_q4Wysiwyg_txtWysiwyg"]');
        if (wysiwygTextarea) {
          const payload = ce.html ?? ce.raw ?? '';
          let injected = false;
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
          if (!injected) {
            wysiwygTextarea.value = payload;
            this.triggerChange(wysiwygTextarea);
            markElement(wysiwygTextarea);
            appliedCount++;
          } else {
            this.triggerChange(wysiwygTextarea);
          }
        } else {
          const hasEmbed = !!root.querySelector('textarea[id*="_q4Editor_txtBlankText"]');
          if (hasEmbed) {
            missedProps.push('[WYSIWYG] content skipped — destination is HTML');
          } else {
            missedProps.push('[WYSIWYG Content]');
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

  // Injects quick action buttons into CMS
  async injectToolbar() {
    if (document.querySelector('.q4-cloner-toolbar')) return;

    const root = this.getEditContainer();
    if (!root) return;

    const toolbar = document.createElement('div');
    toolbar.className = 'q4-cloner-toolbar';
    const savedTheme = await this.getStorage('q4_theme');
    if (savedTheme === 'dark') {
      toolbar.setAttribute('data-theme', 'dark');
      toolbar.classList.add('dark');
    }
    toolbar.innerHTML = 
      '<button type="button" class="q4-cloner-btn q4-cloner-btn-copy" id="q4ClonerBtnCopy" title="Copy all module settings">' +
        '📋 Copy Module' +
      '</button>' +
      '<button type="button" class="q4-cloner-btn q4-cloner-btn-paste" id="q4ClonerBtnPaste" title="Paste copied settings into this module">' +
        '📥 Paste Module' +
      '</button>' +
      '<span class="q4-cloner-badge" id="q4ClonerStatusBadge">Cola</span>';

    // Insert at beginning of edit container
    if (root.firstChild) {
      root.insertBefore(toolbar, root.firstChild);
    } else {
      root.appendChild(toolbar);
    }

    // Attach button events
    const btnCopy = toolbar.querySelector('#q4ClonerBtnCopy');
    const btnPaste = toolbar.querySelector('#q4ClonerBtnPaste');
    const badge = toolbar.querySelector('#q4ClonerStatusBadge');

    // Update badge with currently copied info
    const saved = await this.getStorage('q4_copied_module');
    if (saved) {
      const name = saved.topLevel?.title || saved.topLevel?.definition?.text || 'Module';
      badge.textContent = 'Ready: "' + name + '" (' + (saved.propCount || 0) + ' props)';
    }

    btnCopy.addEventListener('click', async (e) => {
      e.preventDefault();
      const extracted = this.extractData();
      await this.setStorage('q4_copied_module', extracted);
      await this.saveToHistory(extracted);
      const modName = extracted.topLevel?.title || extracted.topLevel?.definition?.text || 'Module';
      badge.textContent = 'Copied: "' + modName + '" (' + extracted.propCount + ' props)';
      this.showToast('Module "' + modName + '" copied! (' + extracted.propCount + ' properties)', 'success');
    });

    btnPaste.addEventListener('click', async (e) => {
      e.preventDefault();
      const savedMod = await this.getStorage('q4_copied_module');
      if (!savedMod) {
        this.showToast('No module previously copied. Copy a module first!', 'warn');
        return;
      }
      this.injectData(savedMod);
    });
  }
};

// Global export for window context
if (typeof window !== 'undefined') {
  window.Q4Cloner = Q4Cloner;
}

// Initialize Toolbar when page is ready
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Q4Cloner.injectToolbar());
  } else {
    Q4Cloner.injectToolbar();
  }

  // Fallback observer for dynamic DOM loads
  const observer = new MutationObserver(() => {
    if (!document.querySelector('.q4-cloner-toolbar') && document.querySelector('div[id*="_divEdit"]')) {
      Q4Cloner.injectToolbar();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

// Listen for messages from the extension popup (if in extension environment)
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'EXTRACT_MODULE') {
      const data = Q4Cloner.extractData();
      Q4Cloner.saveToHistory(data).then(() => {
        sendResponse({ success: true, data });
      });
      return true; // async
    } else if (request.action === 'INJECT_MODULE') {
      const result = Q4Cloner.injectData(request.data);
      sendResponse(result);
    } else if (request.action === 'PING') {
      sendResponse({ success: true, isEditPage: !!document.querySelector('div[id*="_divEdit"]') });
    }
    return true;
  });
}
