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

  _callMain(action, payload) {
    this._ensureMainBridge();
    const id = Math.random().toString(36).slice(2);
    const reqType = action === 'extract' ? 'q4cloner:extract:request' : 'q4cloner:inject:request';
    const resType = action === 'extract' ? 'q4cloner:extract:response' : 'q4cloner:inject:response';
    return new Promise((resolve) => {
      let done = false;
      const handler = (e) => {
        if (!e.data || e.data.type !== resType || e.data.id !== id) return;
        done = true;
        window.removeEventListener('message', handler);
        clearTimeout(timer);
        resolve(e.data.result || e.data.ce ? e.data.result : null);
      };
      window.addEventListener('message', handler);
      const timer = setTimeout(() => {
        if (!done) {
          window.removeEventListener('message', handler);
          resolve(null);
        }
      }, 800);
      try {
        window.postMessage({ type: reqType, id, ce: payload }, '*');
      } catch (_) {
        clearTimeout(timer);
        window.removeEventListener('message', handler);
        resolve(null);
      }
      // Fallback: also try direct MAIN var if injected synchronously (file://)
      setTimeout(() => {
        try {
          if (!done && window.__Q4ClonerMain) {
            let r = null;
            if (action === 'extract') r = window.__Q4ClonerMain.extractContentEditor();
            else r = window.__Q4ClonerMain.injectContentEditor(payload);
            // Don't resolve here directly; let message path win. This is just warm-up.
          }
        } catch (_) {}
      }, 50);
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

    // 4. Content Editors — Embed HTML (CodeMirror) and WYSIWYG (TinyMCE) — v0.5.0 (MAIN bridge)
    if (data.contentEditor) {
      const ce = data.contentEditor;
      // Try MAIN first
      const mainRes = await this._callMain('inject', ce);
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

    // v0.8.6: bulk run row (scan/delete) — status + Cancel/Resume, so a run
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
        const st = await Q4Cloner.getStorage('q4_bulk_state');
        const sc = await Q4Cloner.getStorage('q4_bulk_scan');
        let label = null;
        if (st && st.phase) {
          const done = (st.done || []).length;
          const errs = Object.keys(st.errors || {}).length;
          label = (st.phase === 'verify' ? 'Verifying' : 'Deleting') + ' ' + done + '/' + (st.total || '?') + (errs ? ' • ' + errs + ' failed' : '');
        } else if (sc && !sc.done) {
          const t = sc.totals || { pending: 0, deleted: 0 };
          label = 'Scanning… ' + (t.pending + t.deleted) + ' rows';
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
        if (window.Q4Bulk) {
          await window.Q4Bulk.cancelDelState();
          await window.Q4Bulk.cancelScan();
          try { window.Q4Bulk.hideOverlay(); } catch (_) {}
        } else {
          await Q4Cloner.setStorage('q4_bulk_state', null);
          await Q4Cloner.setStorage('q4_bulk_scan', null);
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
        if (window.Q4Bulk && window.Q4Bulk.resumeBulk) {
          const r = await window.Q4Bulk.resumeBulk();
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
            if (area === 'local' && (changes.q4_bulk_state || changes.q4_bulk_scan || changes.q4_bulk_last)) {
    try { refreshBulkRow(); } catch (_) {}
    // v0.8.7: with a bulk run active, load OPEN so Cancel/Resume/progress
    // are visible on every run navigation (default stays closed otherwise).
    try {
      refreshBulkRow().then((active) => {
        if (active && !isExpanded) openPanel();
      }).catch(() => {});
    } catch (_) {}
            }
          });
        }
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Q4Cloner.injectToolbar());
  } else {
    Q4Cloner.injectToolbar();
  }

  // Fallback observer for dynamic DOM loads
  const observer = new MutationObserver(() => {
    if (!document.querySelector('.q4-cloner-fab-wrapper') && document.querySelector('div[id*="_divEdit"]')) {
      Q4Cloner.injectToolbar();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  // v0.8.1: bulk resume is owned SOLELY by bulk-delete.js self-boot
  // (content.js executes first, when Q4Bulk is still undefined).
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
    } else if (request.action === 'BULK_PING') {
      try {
        if (!window.Q4Bulk) throw new Error('Bulk module not loaded. Reload the page.');
        const g = window.Q4Bulk.findListGrid();
        sendResponse({ success: true, isListPage: !!g.table, error: g.error || null });
      } catch (e) {
        sendResponse({ success: false, error: String((e && e.message) || e) });
      }
    } else if (request.action === 'BULK_SCAN_START') {
      (async () => {
        try {
          if (!window.Q4Bulk) throw new Error('Bulk module not loaded. Reload the page.');
          await window.Q4Bulk.startScan();
          sendResponse({ success: true, started: true });
          // Fire-and-forget: stepping navigates (response already sent).
          try {
            const r = await window.Q4Bulk.scanStep();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Scan failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
            try { window.Q4Bulk.hideOverlay(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_SCAN_STATUS') {
      (async () => {
        try {
          if (!window.Q4Bulk) throw new Error('Bulk module not loaded.');
          sendResponse({ success: true, scan: await window.Q4Bulk.getScan() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_SCAN_CANCEL') {
      (async () => {
        try {
          if (window.Q4Bulk) {
            await window.Q4Bulk.cancelScan();
            try { window.Q4Bulk.hideOverlay(); } catch (_) {}
          }
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_DELETE_START') {
      (async () => {
        try {
          if (!window.Q4Bulk) throw new Error('Bulk module not loaded. Reload the page.');
          const st = await window.Q4Bulk.startDelete(request.initials);
          sendResponse({ success: true, total: st.total });
          // Fire-and-forget: stepping navigates (response already sent).
          try {
            const r = await window.Q4Bulk.resumeBulk();
            void r;
          } catch (stepErr) {
            try { Q4Cloner.showToast('Delete failed: ' + String((stepErr && stepErr.message) || stepErr), 'warn'); } catch (_) {}
            try { window.Q4Bulk.hideOverlay(); } catch (_) {}
          }
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_DELETE_STATUS') {
      (async () => {
        try {
          if (!window.Q4Bulk) throw new Error('Bulk module not loaded.');
          sendResponse({ success: true, state: await window.Q4Bulk.getDelState() });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_DELETE_CANCEL') {
      (async () => {
        try {
          if (window.Q4Bulk) {
            await window.Q4Bulk.cancelDelState();
            try { window.Q4Bulk.hideOverlay(); } catch (_) {}
          }
          sendResponse({ success: true });
        } catch (e) {
          sendResponse({ success: false, error: String((e && e.message) || e) });
        }
      })();
      return true; // async
    } else if (request.action === 'BULK_RESUME') {
      // v0.8.5: manual recovery lever — re-run scan/delete resume now.
      (async () => {
        try {
          if (!window.Q4Bulk) throw new Error('Bulk module not loaded. Reload the page.');
          const r = await window.Q4Bulk.resumeBulk();
          sendResponse({ success: true, resumed: !!(r && r.resumed), detail: (r && (r.reason || (r.finished ? 'finished' : ''))) || '' });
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
