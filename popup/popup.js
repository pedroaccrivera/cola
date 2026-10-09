/**
 * Q4 Module Cloner - Popup Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  const clipboardStatus = document.getElementById("clipboardStatus");
  const clipboardDetails = document.getElementById("clipboardDetails");
  const btnClearClipboard = document.getElementById("btnClearClipboard");
  const btnCopyActive = document.getElementById("btnCopyActive");
  const btnPasteActive = document.getElementById("btnPasteActive");
  const presetNameInput = document.getElementById("presetNameInput");
  const btnSavePreset = document.getElementById("btnSavePreset");
  const presetList = document.getElementById("presetList");
  const historyList = document.getElementById("historyList");
  const btnClearHistory = document.getElementById("btnClearHistory");
  const btnExportJson = document.getElementById("btnExportJson");
  const btnImportJsonTrigger = document.getElementById("btnImportJsonTrigger");
  const importJsonFileInput = document.getElementById("importJsonFileInput");
  const notification = document.getElementById("notification");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const btnThemeToggle = document.getElementById("btnThemeToggle");

  // Theme: html.classList 'dark' (Tailwind darkMode: class), persisted as q4_theme
  async function applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }

  (async () => {
    const { q4_theme } = await chrome.storage.local.get("q4_theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    await applyTheme(q4_theme || (prefersDark ? "dark" : "light"));
  })();

  if (btnThemeToggle) {
    btnThemeToggle.addEventListener("click", async () => {
      const isDark = document.documentElement.classList.contains("dark");
      const next = isDark ? "light" : "dark";
      await applyTheme(next);
      await chrome.storage.local.set({ q4_theme: next });
    });
  }

  function showNotification(msg, type = "success") {
    notification.textContent = msg;
    notification.classList.remove("hidden");
    // toggle visual variant
    const isError = type === "error";
    notification.classList.toggle("bg-error-container", isError);
    notification.classList.toggle("text-on-error-container", isError);
    notification.classList.toggle("border-error", isError);
    notification.classList.toggle("bg-surface-container-high", !isError);
    notification.classList.toggle("text-primary", !isError);
    notification.classList.toggle("border-primary", !isError);
    // ensure border + text-primary vs error
    setTimeout(() => {
      notification.classList.add("hidden");
    }, 3000);
  }

  // Get active tab helper (raw query — used only to (re)pin, see below)
  async function queryActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  // ---- Tab pinning (v0.12.4) ----
  // The popup is bound to the tab where it was OPENED. Every action targets
  // the pinned tab — never "whatever tab is active now" — so leaving the
  // popup in the background while opening other CMS tabs can't redirect
  // copy/paste/crawl/bulk runs into the wrong tab.
  let pinnedTab = null; // { id, url, title }
  let pinnedTabMissing = false;

  async function getActiveTab() {
    if (!pinnedTab) {
      try {
        const tab = await queryActiveTab();
        if (tab?.id != null) {
          pinnedTab = { id: tab.id, url: tab.url || "", title: tab.title || "" };
        }
      } catch (_) {}
    }
    if (pinnedTabMissing) {
      throw new Error("The pinned tab was closed. Click 'Use current tab' in the banner above and try again.");
    }
    return pinnedTab;
  }

  async function repinToCurrentTab() {
    const tab = await queryActiveTab();
    if (!tab?.id) throw new Error("No active tab found.");
    pinnedTab = { id: tab.id, url: tab.url || "", title: tab.title || "" };
    pinnedTabMissing = false;
    await renderPinBanner();
    return pinnedTab;
  }

  /** Advisory owner payload stored on long runs (content scripts persist it). */
  function ownerOf(tab) {
    if (!tab || tab.id == null) return null;
    return { ownerTabId: tab.id, ownerUrl: String(tab.url || "").slice(0, 200) };
  }

  function shortTabLabel(tab) {
    if (!tab) return "unknown tab";
    const t = (tab.title || "").trim();
    if (t) return t.length > 44 ? t.slice(0, 43) + "…" : t;
    try {
      const u = new URL(tab.url || "");
      return (u.hostname + u.pathname).slice(0, 44);
    } catch (_) {}
    return "tab " + (tab.id ?? "?");
  }

  // Long-run states watched for cross-tab conflicts.
  const PIN_RUNS = [
    { key: "q4_page_crawl", label: "Page contents crawl", claim: "PAGE_CRAWL_CLAIM",
      isActive: (s) => !!(s && s.queue) },
    { key: "q4_page_paste", label: "Page modules paste", claim: "PAGE_PASTE_CLAIM",
      isActive: (s) => !!(s && s.phase) },
    { key: "q4_bulk_inact_scan", label: "Bulk scan", claim: "BULK_CLAIM",
      isActive: (s) => !!(s && !s.done) },
    { key: "q4_bulk_inact_state", label: "Bulk inactivate", claim: "BULK_CLAIM",
      isActive: (s) => !!(s && s.phase) },
    { key: "q4_person_bulk", label: "Department copy", claim: "PERSON_BULK_CLAIM",
      isActive: (s) => !!(s && s.queue && !s.finished) },
    { key: "q4_person_paste", label: "Department paste", claim: "PERSON_BULK_PASTE_CLAIM",
      isActive: (s) => !!(s && s.queue && !s.finished) },
  ];

  async function getPinConflicts() {
    const keys = PIN_RUNS.map(r => r.key);
    let stored = {};
    try { stored = await chrome.storage.local.get(keys); } catch (_) {}
    const active = [];
    PIN_RUNS.forEach(r => {
      const s = stored[r.key];
      if (r.isActive(s)) {
        active.push({
          ...r,
          ownerTabId: (s && s.ownerTabId != null) ? s.ownerTabId : null,
          foreign: !!(pinnedTab && s && s.ownerTabId != null && s.ownerTabId !== pinnedTab.id),
        });
      }
    });
    return active;
  }

  async function renderPinBanner() {
    const el = document.getElementById("tabPinBanner");
    if (!el) return;
    // Pin on first render so the banner reflects the opening tab.
    if (!pinnedTab) {
      try {
        const tab = await queryActiveTab();
        if (tab?.id != null) pinnedTab = { id: tab.id, url: tab.url || "", title: tab.title || "" };
      } catch (_) {}
    }
    const conflicts = await getPinConflicts();
    const foreign = conflicts.filter(c => c.foreign);
    let html = `<div class="flex items-center justify-between gap-2">` +
      `<span class="text-on-surface-variant text-[11px]">📌 <span class="text-on-surface font-medium">${esc(shortTabLabel(pinnedTab))}</span></span>` +
      `<button data-pin-action="repin" class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1" title="Bind the popup to the tab that is active now">Use current tab</button>` +
      `</div>`;
    if (foreign.length) {
      html += `<div class="mt-1 p-1.5 bg-error-container text-on-error-container border border-error rounded-md text-[11px]">` +
        `⚠ Active run (${esc(foreign.map(f => f.label).join(", "))}) belongs to another tab. ` +
        `Actions below target the pinned tab and the run will NOT follow.` +
        `<div class="mt-1"><button data-pin-action="claim" class="font-medium underline focus:outline-none rounded px-1" title="Move the active run(s) into the pinned tab and resume there">Resume runs here instead</button></div>` +
        `</div>`;
    } else if (conflicts.length) {
      html += `<div class="mt-1 text-primary text-[11px]">▶ Run active on this tab (${esc(conflicts.map(c => c.label).join(", "))}). Keep this tab focused until it finishes.</div>`;
    }
    el.innerHTML = html;
    el.querySelectorAll("[data-pin-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          if (btn.dataset.pinAction === "repin") {
            await repinToCurrentTab();
            showNotification("Popup now bound to the current tab.");
          } else if (btn.dataset.pinAction === "claim") {
            const tab = await getActiveTab();
            if (!tab?.id) return;
            const runs = await getPinConflicts();
            const todo = runs.filter(r => r.foreign);
            if (!todo.length) {
              showNotification("Nothing foreign to claim.");
              return;
            }
            const sent = new Set();
            let ok = 0, fail = "";
            for (const r of todo) {
              if (sent.has(r.claim)) continue;
              sent.add(r.claim);
              try {
                const res = await sendMessageToTab(tab.id, { action: r.claim, owner: ownerOf(tab) });
                if (res && res.success) ok++;
                else fail = (res && res.error) || "unknown";
              } catch (e) { fail = e.message; }
            }
            await renderPinBanner();
            showNotification(ok ? `Run(s) moved to this tab (${ok}).` : ("Claim failed: " + fail), ok ? "success" : "error");
          }
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    });
  }

  // Send message to active tab with injection fallback
  async function sendMessageToTab(tabId, message) {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (err) {
      const firstMsg = String((err && err.message) || err);
      if (/no tab with id|tab.*closed|no longer exists/i.test(firstMsg)) {
        pinnedTabMissing = true;
        try { await renderPinBanner(); } catch (_) {}
        throw new Error("The pinned tab was closed. Click 'Use current tab' in the banner above and try again.");
      }
      try {
        await chrome.scripting.insertCSS({
          target: { tabId },
          files: ["scripts/floating-toolbar.css", "scripts/bulk-inactivate.css"]
        });
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["scripts/tab-binding.js", "scripts/branding.js", "scripts/page.js", "scripts/person.js", "scripts/content.js", "scripts/bulk-inactivate.js"]
        });
        return await chrome.tabs.sendMessage(tabId, message);
      } catch (injectErr) {
        throw new Error("Could not connect to the CMS tab. Please make sure you are on a Q4 CMS module editor page.");
      }
    }
  }

  // Save to history helper
  async function addToHistory(moduleData) {
    const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
    const title = moduleData.topLevel?.title || moduleData.topLevel?.definition?.text || "Module";
    const projectId = moduleData.projectId || moduleData.topLevel?.projectId || "";
    const contentType = moduleData.contentEditor?.type || null;
    const contentLen = moduleData.contentEditor ? (moduleData.contentEditor.html || moduleData.contentEditor.raw || "").length : 0;
    const newItem = {
      id: Date.now().toString(),
      title,
      definition: moduleData.topLevel?.definition?.text || "Unknown",
      region: moduleData.topLevel?.region?.text || "ContentPane",
      projectId,
      propCount: moduleData.propCount || Object.keys(moduleData.properties || {}).length,
      contentType,
      contentLen,
      copiedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      data: moduleData
    };

    const filtered = q4_copy_history.filter(h => h.title !== newItem.title || h.definition !== newItem.definition || h.projectId !== newItem.projectId || h.contentType !== newItem.contentType);
    const updated = [newItem, ...filtered].slice(0, 10);
    await chrome.storage.local.set({ q4_copy_history: updated });
    await updateHistoryView();
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  // Render clipboard summary card (reference grid)
  async function updateClipboardView() {
    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");

    if (!q4_copied_module) {
      clipboardStatus.textContent = "Empty";
      const wrap = document.getElementById("clipboardStatusWrap");
      if (wrap) wrap.className = "text-on-surface-variant font-medium text-[12px] flex items-center gap-1 font-body-sm";
      clipboardDetails.innerHTML = `<p class="col-span-2 text-on-surface-variant text-[12px]">No module copied yet. Open an edit page in the CMS and click Copy.</p>`;
      return;
    }

    clipboardStatus.textContent = "Ready";
    const wrap = document.getElementById("clipboardStatusWrap");
    if (wrap) wrap.className = "text-primary font-medium text-[12px] flex items-center gap-1 font-body-sm";

    const projectId = q4_copied_module.projectId || q4_copied_module.topLevel?.projectId || "—";
    const title = q4_copied_module.topLevel?.title || "(Untitled)";
    const type = q4_copied_module.topLevel?.definition?.text || "Unknown";
    const region = q4_copied_module.topLevel?.region?.text || "ContentPane";
    const propCount = q4_copied_module.propCount || Object.keys(q4_copied_module.properties || {}).length;
    const ce = q4_copied_module.contentEditor;
    const ceLabel = ce ? (ce.type === 'embed' ? 'HTML' : ce.type === 'wysiwyg' ? 'WYSIWYG' : ce.type) + ` • ${(ce.html || ce.raw || '').length} chars` : null;

    clipboardDetails.innerHTML = `
      <div class="text-on-surface-variant whitespace-nowrap">Project</div>
      <div class="font-mono-data truncate text-on-surface">${esc(projectId)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Title</div>
      <div class="truncate text-on-surface">${esc(title)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Type</div>
      <div class="truncate text-on-surface">${esc(type)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Region</div>
      <div class="truncate text-on-surface">${esc(region)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Properties</div>
      <div class="truncate text-on-surface">${propCount} items</div>
      ${ceLabel ? `<div class="text-on-surface-variant whitespace-nowrap">Content</div><div class="truncate text-on-surface">${esc(ceLabel)}</div>` : ``}
    `;
  }

  // Render history list (last 10) — reference .module-list-item
  async function updateHistoryView() {
    const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
    historyList.innerHTML = "";

    if (q4_copy_history.length === 0) {
      historyList.innerHTML = `<p class="text-on-surface-variant text-[12px]">No recent copies in history.</p>`;
      return;
    }

    q4_copy_history.forEach((item, index) => {
      const el = document.createElement("div");
      el.className = "module-list-item flex items-center justify-between py-[6px] border-b border-outline-variant group cursor-pointer hover:bg-surface-container-high -mx-container-padding px-container-padding";
      const ceTag = item.contentType ? (item.contentType === 'embed' ? 'HTML' : item.contentType === 'wysiwyg' ? 'WYSIWYG' : item.contentType) : null;
      const subtitle = [item.projectId || "", ceTag || "", `${item.propCount} props`, item.copiedAt].filter(Boolean).join(" • ");
      el.innerHTML = `
        <div class="flex flex-col truncate pr-2">
          <span class="font-medium font-body-sm text-on-surface truncate">${esc(item.title)}</span>
          <span class="text-on-surface-variant font-mono-data text-[10px] mt-[1px]">${esc(item.definition)}${subtitle ? " • " + esc(subtitle) : ""}</span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <div class="flex gap-1">
            <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-history-action="load" data-index="${index}" title="Load to active clipboard">Load</button>
            <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-history-action="paste" data-index="${index}" title="Direct paste to active tab">Paste</button>
            <button class="module-action-icon text-on-surface-variant hover:text-on-surface focus:outline-none rounded p-0.5" data-history-action="delete" data-index="${index}" title="Remove from history"><span class="material-symbols-outlined text-[14px]">close</span></button>
          </div>
        </div>
      `;
      historyList.appendChild(el);
    });

    // History action listeners
    historyList.querySelectorAll("[data-history-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.historyAction;
        const index = parseInt(btn.dataset.index, 10);
        const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
        const selected = q4_copy_history[index];
        if (!selected) return;

        if (action === "load") {
          await chrome.storage.local.set({ q4_copied_module: selected.data });
          await updateClipboardView();
          showNotification(`"${selected.title}" loaded into clipboard!`);
        } else if (action === "paste") {
          try {
            await chrome.storage.local.set({ q4_copied_module: selected.data });
            await updateClipboardView();
            const tab = await getActiveTab();
            if (!tab?.id) return;
            const res = await sendMessageToTab(tab.id, {
              action: "INJECT_MODULE",
              data: selected.data
            });
            if (res && res.success) {
              showNotification(`${res.appliedCount} fields pasted successfully!`);
            }
          } catch (err) {
            showNotification(err.message, "error");
          }
        } else if (action === "delete") {
          q4_copy_history.splice(index, 1);
          await chrome.storage.local.set({ q4_copy_history });
          await updateHistoryView();
          showNotification("Item removed from history.");
        }
      });
    });
  }

  // Render presets list — reference style
  async function updatePresetsView() {
    const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
    presetList.innerHTML = "";

    if (q4_presets.length === 0) {
      presetList.innerHTML = `<p class="text-on-surface-variant text-[12px]">No saved presets yet.</p>`;
      return;
    }

    q4_presets.forEach((preset, index) => {
      const item = document.createElement("div");
      item.className = "module-list-item flex items-center justify-between py-[6px] border-b border-outline-variant group cursor-pointer hover:bg-surface-container-high -mx-container-padding px-container-padding";
      const ceTag = preset.data.contentEditor ? (preset.data.contentEditor.type === 'embed' ? 'HTML' : preset.data.contentEditor.type === 'wysiwyg' ? 'WYSIWYG' : preset.data.contentEditor.type) : null;
      const subtitle = `${esc(preset.data.topLevel?.definition?.text || "Module")} • ${preset.data.propCount || 0} props${preset.data.projectId ? " • " + esc(preset.data.projectId) : ""}${ceTag ? " • " + esc(ceTag) : ""}`;
      item.innerHTML = `
        <div class="flex flex-col truncate pr-2">
          <span class="font-medium font-body-sm text-on-surface truncate">${esc(preset.name)}</span>
          <span class="text-on-surface-variant font-mono-data text-[10px] mt-[1px]">${subtitle}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-preset-action="load" data-index="${index}" title="Load to active clipboard">Load</button>
          <button class="module-action-icon text-on-surface-variant hover:text-on-surface focus:outline-none rounded p-0.5" data-preset-action="delete" data-index="${index}" title="Delete preset"><span class="material-symbols-outlined text-[14px]">close</span></button>
        </div>
      `;
      presetList.appendChild(item);
    });

    // Preset action listeners
    presetList.querySelectorAll("[data-preset-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.presetAction;
        const index = parseInt(btn.dataset.index, 10);
        const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
        const selected = q4_presets[index];
        if (!selected) return;

        if (action === "load") {
          await chrome.storage.local.set({ q4_copied_module: selected.data });
          await updateClipboardView();
          showNotification(`Preset "${selected.name}" loaded into clipboard!`);
        } else if (action === "delete") {
          q4_presets.splice(index, 1);
          await chrome.storage.local.set({ q4_presets });
          await updatePresetsView();
          showNotification("Preset deleted.");
        }
      });
    });
  }

  // Tab switching — Tailwind active: border-primary + text-on-surface
  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => {
        b.classList.remove("active", "border-primary", "text-on-surface", "border-b-2", "-mb-[1px]");
        b.classList.add("text-on-surface-variant");
      });
      document.querySelectorAll(".tab-pane").forEach(p => {
        p.classList.remove("active");
        p.classList.add("hidden");
      });
      btn.classList.add("active", "border-primary", "text-on-surface", "border-b-2", "-mb-[1px]");
      btn.classList.remove("text-on-surface-variant");
      const targetPane = document.getElementById(btn.dataset.tab);
      if (targetPane) {
        targetPane.classList.remove("hidden");
        targetPane.classList.add("active");
      }
    });
  });

  // 1. Clear Active Clipboard
  btnClearClipboard.addEventListener("click", async () => {
    await chrome.storage.local.remove("q4_copied_module");
    await updateClipboardView();
    showNotification("Clipboard cleared.");
  });

  // 2. Clear All History
  btnClearHistory.addEventListener("click", async () => {
    await chrome.storage.local.remove("q4_copy_history");
    await updateHistoryView();
    showNotification("History cleared.");
  });

  // 3. Copy from Active Tab
  btnCopyActive.addEventListener("click", async () => {
    try {
      const tab = await getActiveTab();
      if (!tab?.id) return;

      const response = await sendMessageToTab(tab.id, { action: "EXTRACT_MODULE" });
      if (response && response.success) {
        await chrome.storage.local.set({ q4_copied_module: response.data });
        await addToHistory(response.data);
        await updateClipboardView();
        const ce = response.data.contentEditor;
        showNotification(ce ? `Copied! ${ce.type} ${(ce.html||ce.raw||"").length} chars + ${response.data.propCount} props` : `Copied! ${response.data.propCount} props`);
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  });

  // 4. Paste to Active Tab
  btnPasteActive.addEventListener("click", async () => {
    try {
      const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
      if (!q4_copied_module) {
        showNotification("No module in clipboard to paste.", "error");
        return;
      }

      const tab = await getActiveTab();
      if (!tab?.id) return;

      const response = await sendMessageToTab(tab.id, {
        action: "INJECT_MODULE",
        data: q4_copied_module
      });

      if (response && response.success) {
        showNotification(`${response.appliedCount} fields pasted successfully!`);
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  });

  // 5. Save as Preset
  btnSavePreset.addEventListener("click", async () => {
    const name = presetNameInput.value.trim();
    if (!name) {
      showNotification("Please enter a name for the preset.", "error");
      return;
    }

    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
    if (!q4_copied_module) {
      showNotification("Copy a module first before saving as a preset.", "error");
      return;
    }

    const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
    q4_presets.push({
      name,
      createdAt: new Date().toISOString(),
      data: q4_copied_module
    });

    await chrome.storage.local.set({ q4_presets });
    presetNameInput.value = "";
    await updatePresetsView();
    showNotification(`Preset "${name}" saved successfully!`);
  });

  // 6. Export JSON
  btnExportJson.addEventListener("click", async () => {
    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
    if (!q4_copied_module) {
      showNotification("No module in clipboard to export.", "error");
      return;
    }

    const jsonStr = JSON.stringify(q4_copied_module, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement("a");
    const safeTitle = (q4_copied_module.topLevel?.title || "module").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
    a.href = url;
    a.download = `q4-module-${safeTitle}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification("JSON file exported!");
  });

  // 7. Import JSON
  btnImportJsonTrigger.addEventListener("click", () => {
    importJsonFileInput.click();
  });

  importJsonFileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const importedData = JSON.parse(event.target.result);
        if (!importedData.properties && !importedData.topLevel) {
          throw new Error("Invalid JSON schema.");
        }
        await chrome.storage.local.set({ q4_copied_module: importedData });
        await addToHistory(importedData);
        await updateClipboardView();
        showNotification("Module imported into clipboard!");
      } catch (err) {
        showNotification("Error reading JSON: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    importJsonFileInput.value = "";
  });

  // ---- Global Branding (v0.6.0) ----
  const BRANDING_PANELS = [
    { id: "settings", label: "Settings" },
    { id: "fonts", label: "Fonts" },
    { id: "colors", label: "Colors" },
    { id: "module-specific-styling", label: "Module specific styling" },
    { id: "global-component-styling", label: "Global Component styling" },
    { id: "navigation-styling", label: "Navigation styling" },
    { id: "banner-styling", label: "Banner Styling" }
  ];
  const brandingPanelsEl = document.getElementById("brandingPanels");
  const brandingSummary = document.getElementById("brandingSummary");
  const btnBrandingAll = document.getElementById("btnBrandingAll");
  const btnBrandingCopy = document.getElementById("btnBrandingCopy");
  const btnBrandingPaste = document.getElementById("btnBrandingPaste");
  const btnBrandingExport = document.getElementById("btnBrandingExport");
  const btnBrandingImportTrigger = document.getElementById("btnBrandingImportTrigger");
  const brandingImportFile = document.getElementById("brandingImportFile");

  async function getBrandingSelection() {
    const { q4_branding_selection } = await chrome.storage.local.get("q4_branding_selection");
    if (Array.isArray(q4_branding_selection) && q4_branding_selection.length) {
      const valid = q4_branding_selection.filter(id => BRANDING_PANELS.some(p => p.id === id));
      if (valid.length) return valid;
    }
    return BRANDING_PANELS.map(p => p.id);
  }

  async function renderBrandingPanels() {
    if (!brandingPanelsEl) return;
    const sel = await getBrandingSelection();
    brandingPanelsEl.innerHTML = "";
    BRANDING_PANELS.forEach(p => {
      const row = document.createElement("label");
      row.className = "flex items-center gap-2 py-[4px] border-b border-outline-variant cursor-pointer";
      const checked = sel.includes(p.id) ? "checked" : "";
      row.innerHTML = `<input type="checkbox" data-branding-panel="${p.id}" ${checked} />` +
        `<span class="font-body-sm text-on-surface text-[12px]">${esc(p.label)}</span>`;
      brandingPanelsEl.appendChild(row);
    });
    brandingPanelsEl.querySelectorAll("[data-branding-panel]").forEach(cb => {
      cb.addEventListener("change", async () => {
        const checked = Array.from(brandingPanelsEl.querySelectorAll("[data-branding-panel]:checked")).map(el => el.dataset.brandingPanel);
        // Keep at least the changed state even if empty (extract falls back to all)
        await chrome.storage.local.set({ q4_branding_selection: checked });
      });
    });
  }

  async function updateBrandingView() {
    if (!brandingSummary) return;
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    if (!q4_branding_snapshot || !q4_branding_snapshot.panels) {
      brandingSummary.textContent = "No branding snapshot yet. Open Studio → Global Branding and click Copy.";
      return;
    }
    const parts = BRANDING_PANELS
      .filter(p => q4_branding_snapshot.panels[p.id])
      .map(p => `${p.label}: ${q4_branding_snapshot.panels[p.id].count || 0}`);
    const when = q4_branding_snapshot.extractedAt ? new Date(q4_branding_snapshot.extractedAt).toLocaleString() : "";
    const proj = q4_branding_snapshot.projectId ? ` • ${q4_branding_snapshot.projectId}` : "";
    brandingSummary.textContent = `Snapshot (${q4_branding_snapshot.totalCount || 0} fields${proj}) • ${when} — ${parts.join(" • ")}`;
  }


  // ---- Last paste report (v0.6.2, persistent) ----
  const pasteReportEl = document.getElementById("brandingPasteReport");
  const btnCopyReport = document.getElementById("btnBrandingCopyReport");
  const btnClearReport = document.getElementById("btnBrandingClearReport");

  const PANEL_LABELS = Object.fromEntries(BRANDING_PANELS.map(p => [p.id, p.label]));

  function formatMissedItem(m) {
    const want = m.wanted != null && m.wanted !== "" ? `copied: "${String(m.wanted).slice(0, 60)}"` : null;
    const avail = m.available && m.available.length ? ` (available: ${m.available.join(" | ")})` : "";
    return `${m.label || m.id || "field"}${want ? ` — ${want}` : ""}${m.reason ? ` — ${m.reason}${avail}` : avail}`;
  }

  let showDismissed = false;

  /** Flag report items as dismissed (storage-only; fires onChanged in all contexts). */
  async function setReportDismissed(predicate) {
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed) return;
    let changed = 0;
    rep.missed.forEach(m => {
      if (!m.dismissed && predicate(m)) { m.dismissed = true; changed++; }
    });
    if (changed) await chrome.storage.local.set({ q4_branding_snapshot });
    return changed;
  }

  async function setItemDismissed(index, dismissed) {
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed || !rep.missed[index]) return;
    if (dismissed) rep.missed[index].dismissed = true;
    else delete rep.missed[index].dismissed;
    await chrome.storage.local.set({ q4_branding_snapshot });
  }

  async function updatePasteReportView() {
    if (!pasteReportEl) return;
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      pasteReportEl.textContent = "No paste report yet. Paste a branding snapshot to generate one.";
      return;
    }
    const when = rep.at ? new Date(rep.at).toLocaleString() : "";
    const total = rep.missed.length;
    const active = rep.missed.filter(m => !m.dismissed);
    const dismissedCount = total - active.length;

    if (!total) {
      pasteReportEl.innerHTML = `<span class="text-on-surface">✓ Last paste (${esc(when)}): ${rep.applied || 0} applied, 0 skipped. All selected fields were applied.</span>`;
      return;
    }

    let html = `<div class="mb-1 text-on-surface font-medium">${rep.applied || 0} applied • ${active.length} to review${dismissedCount ? ` • ${dismissedCount} dismissed` : ""} • ${esc(when)}${rep.projectId ? " • " + esc(rep.projectId) : ""}</div>`;
    html += `<div class="mb-1.5 flex gap-3 items-center flex-wrap">`;
    if (active.length) {
      html += `<button data-report-action="dismiss-all" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss every remaining skipped item">Dismiss all</button>`;
    }
    if (dismissedCount) {
      html += `<button data-report-action="toggle-dismissed" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">${showDismissed ? "Hide dismissed" : "Show dismissed"}</button>`;
    }
    html += `</div>`;

    if (!active.length) {
      html += `<div class="text-on-surface">✓ All ${total} skipped items dismissed — nothing pending review. Paste again to regenerate the report.</div>`;
      pasteReportEl.innerHTML = html;
      wireReportActions(rep);
      return;
    }

    const byPanel = {};
    rep.missed.forEach((m, i) => {
      const k = m.panel || "unknown";
      (byPanel[k] = byPanel[k] || []).push({ m, i });
    });
    Object.keys(byPanel).forEach(pid => {
      const items = byPanel[pid];
      const act = items.filter(x => !x.m.dismissed);
      if (!act.length && !showDismissed) return;
      html += `<div class="mt-1.5 flex justify-between items-center gap-2">
        <span class="font-medium text-on-surface">${esc(PANEL_LABELS[pid] || pid)} (${act.length})</span>
        ${act.length ? `<button data-report-action="dismiss-panel" data-panel="${esc(pid)}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss all remaining items of this panel">Dismiss</button>` : ""}
      </div>`;
      items.forEach(({ m, i }) => {
        if (m.dismissed && !showDismissed) return;
        const locateBtn = m.id ? `<button data-locate-panel="${esc(pid)}" data-locate-id="${esc(m.id)}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Show this field on the page">Locate</button>` : "";
        const dismissBtn = m.dismissed
          ? `<button data-restore-index="${i}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Restore to the review list">Restore</button>`
          : `<button data-dismiss-index="${i}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss this item">✕</button>`;
        html += `<div class="flex justify-between items-start gap-2 py-[2px] border-b border-outline-variant${m.dismissed ? ' report-item-dismissed' : ''}">
          <div class="min-w-0"><div class="truncate text-on-surface">${esc(m.label || m.id || "field")}${m.dismissed ? ' <span class="text-on-surface-variant">(dismissed)</span>' : ""}</div>
          <div class="text-on-surface-variant truncate font-mono-data text-[10px]">${esc(formatMissedItem(m))}</div></div>
          <span class="shrink-0 flex gap-1 items-start">${locateBtn}${dismissBtn}</span>
        </div>`;
      });
    });
    pasteReportEl.innerHTML = html;
    wireReportActions(rep);
  }

  function wireReportActions(rep) {
    if (!pasteReportEl) return;
    pasteReportEl.querySelectorAll("[data-locate-id]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, {
            action: "BRANDING_LOCATE",
            panel: btn.dataset.locatePanel,
            id: btn.dataset.locateId
          });
          if (res && !res.success) showNotification(res.error || "Field not found.", "error");
          else showNotification("Field located on the page.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    });
    pasteReportEl.querySelectorAll("[data-dismiss-index]").forEach(btn => {
      btn.addEventListener("click", () => setItemDismissed(parseInt(btn.dataset.dismissIndex, 10), true));
    });
    pasteReportEl.querySelectorAll("[data-restore-index]").forEach(btn => {
      btn.addEventListener("click", () => setItemDismissed(parseInt(btn.dataset.restoreIndex, 10), false));
    });
    pasteReportEl.querySelectorAll("[data-report-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const a = btn.dataset.reportAction;
        if (a === "dismiss-panel") {
          const n = await setReportDismissed(m => m.panel === btn.dataset.panel && !m.dismissed);
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "dismiss-all") {
          const n = await setReportDismissed(m => !m.dismissed);
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "toggle-dismissed") {
          showDismissed = !showDismissed;
          await updatePasteReportView();
        }
      });
    });
  }

  if (btnCopyReport) {
    btnCopyReport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
      if (!rep || !rep.missed) {
        showNotification("No paste report to copy.", "error");
        return;
      }
      const lines = [];
      const activeCount = rep.missed.filter(m => !m.dismissed).length;
      const dismissedCount = rep.missed.length - activeCount;
      lines.push(`Cola branding paste report — ${rep.at ? new Date(rep.at).toLocaleString() : ""}${rep.projectId ? " • project: " + rep.projectId : ""}`);
      lines.push(`Applied: ${rep.applied || 0} • Skipped: ${rep.missed.length}${dismissedCount ? ` (${dismissedCount} dismissed)` : ""}`);
      if (rep.missed.length) {
        const byPanel = {};
        rep.missed.forEach(m => { (byPanel[m.panel || "unknown"] = byPanel[m.panel || "unknown"] || []).push(m); });
        Object.keys(byPanel).forEach(pid => {
          lines.push("");
          lines.push(`## ${PANEL_LABELS[pid] || pid} (${byPanel[pid].length})`);
          byPanel[pid].forEach(m => {
            lines.push(`- ${m.dismissed ? "[dismissed] " : ""}${formatMissedItem(m)}${m.id ? ` [id: ${m.id}]` : ""}`);
          });
        });
      }
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        showNotification("Report copied to clipboard!");
      } catch (err) {
        showNotification("Could not copy: " + err.message, "error");
      }
    });
  }

  if (btnClearReport) {
    btnClearReport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      if (q4_branding_snapshot && q4_branding_snapshot.lastPaste) {
        delete q4_branding_snapshot.lastPaste;
        await chrome.storage.local.set({ q4_branding_snapshot });
      }
      await updatePasteReportView();
      showNotification("Paste report cleared.");
    });
  }

  // Refresh report automatically when a paste finishes in any tab
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_branding_snapshot) {
        updatePasteReportView();
      }
    });
  } catch (_) {}

  if (btnBrandingAll) {
    btnBrandingAll.addEventListener("click", async () => {
      const all = BRANDING_PANELS.map(p => p.id);
      await chrome.storage.local.set({ q4_branding_selection: all });
      await renderBrandingPanels();
      showNotification("All 7 branding panels selected.");
    });
  }

  if (btnBrandingCopy) {
    btnBrandingCopy.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getBrandingSelection();
        showNotification(`Copying ${selection.length} branding panels…`);
        const res = await sendMessageToTab(tab.id, { action: "BRANDING_EXTRACT", selection });
        if (res && res.success) {
          await chrome.storage.local.set({ q4_branding_snapshot: res.data });
          await updateBrandingView();
          showNotification(`Branding copied! ${res.data.totalCount || 0} fields across ${Object.keys(res.data.panels || {}).length} panels.`);
        } else {
          showNotification("Branding copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBrandingPaste) {
    btnBrandingPaste.addEventListener("click", async () => {
      try {
        const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
        if (!q4_branding_snapshot) {
          showNotification("No branding snapshot to paste. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getBrandingSelection();
        const res = await sendMessageToTab(tab.id, { action: "BRANDING_INJECT", data: q4_branding_snapshot, selection });
        if (res && res.success) {
          showNotification(res.missedProps?.length
            ? `${res.appliedCount} pasted, ${res.missedProps.length} skipped. Review, then Save manually.`
            : `${res.appliedCount} branding fields pasted! Review, then Save manually.`);
        } else {
          showNotification("Branding paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }
  if (btnBrandingExport) {
    btnBrandingExport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      if (!q4_branding_snapshot) {
        showNotification("No branding snapshot to export.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(q4_branding_snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const proj = (q4_branding_snapshot.projectId || "branding").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `q4-branding-${proj}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification("Branding JSON exported!");
    });
  }

  if (btnBrandingImportTrigger) {
    btnBrandingImportTrigger.addEventListener("click", () => brandingImportFile.click());
  }

  if (brandingImportFile) {
    brandingImportFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const snap = JSON.parse(event.target.result);
          if (!snap.panels || snap.scope !== "global-branding") throw new Error("Invalid branding JSON schema.");
          await chrome.storage.local.set({ q4_branding_snapshot: snap });
          await updateBrandingView();
          showNotification("Branding snapshot imported!");
        } catch (err) {
          showNotification("Error reading JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      brandingImportFile.value = "";
    });
  }

  // ---- Page (props + modules provision) ----
  const pageSummary = document.getElementById("pageSummary");
  const pagePasteReport = document.getElementById("pagePasteReport");
  const btnPageCopy = document.getElementById("btnPageCopy");
  const btnPagePaste = document.getElementById("btnPagePaste");
  const pageOptProps = document.getElementById("pageOptProps");
  const pageOptModules = document.getElementById("pageOptModules");

  async function getPageSelection() {
    const { q4_page_selection } = await chrome.storage.local.get("q4_page_selection");
    if (q4_page_selection && typeof q4_page_selection === "object") {
      return { props: q4_page_selection.props !== false, modules: q4_page_selection.modules !== false };
    }
    return { props: true, modules: true };
  }

  async function renderPageSelection() {
    if (!pageOptProps || !pageOptModules) return;
    const sel = await getPageSelection();
    pageOptProps.checked = sel.props;
    pageOptModules.checked = sel.modules;
  }

  async function updatePageView() {
    if (!pageSummary) return;
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const modsEl = document.getElementById("pageModulesList");
    if (!q4_page_snapshot || !q4_page_snapshot.properties) {
      pageSummary.textContent = "No page snapshot yet. Open a page editor in the CMS and click Copy.";
      if (modsEl) modsEl.innerHTML = `<span class="text-on-surface-variant text-[11px]">Modules will be listed here after Copy.</span>`;
      return;
    }
    const n = q4_page_snapshot.properties.count || 0;
    const skipped = (q4_page_snapshot.properties.skipped || []).length;
    const when = q4_page_snapshot.extractedAt ? new Date(q4_page_snapshot.extractedAt).toLocaleString() : "";
    const proj = q4_page_snapshot.projectId ? ` • ${q4_page_snapshot.projectId}` : "";
    const mods = (q4_page_snapshot.modules && q4_page_snapshot.modules.meta) || [];
    const modsData = (q4_page_snapshot.modules && q4_page_snapshot.modules.data) || {};
    const activeMods = mods.filter(m => !m.inactive).length;
    pageSummary.textContent = `Snapshot (${n} properties${skipped ? `, ${skipped} skipped` : ""} • ${activeMods}/${mods.length} modules • ${Object.keys(modsData).length} contents${proj}) • ${when}`;
    if (modsEl) {
      if (!mods.length) {
        modsEl.innerHTML = `<span class="text-on-surface-variant text-[11px]">No modules table on this page.</span>`;
      } else {
        modsEl.innerHTML = mods.map(m => {
          const d = (m.itemId && modsData[m.itemId]) || null;
          const state = m.inactive ? "skip" : (d ? `${d.propCount || 0} props` : (m.href ? "listed" : "no link"));
          const stateCls = m.inactive ? "text-on-surface-variant" : (d ? "text-primary" : "text-on-surface-variant");
          return `
          <div class="flex justify-between items-center gap-2 py-[3px] border-b border-outline-variant">
            <div class="min-w-0">
              <div class="truncate text-on-surface text-[12px]">${esc(m.name)}${m.inactive ? ' <span class="text-on-surface-variant">(inactive — skipped)</span>' : ""}</div>
              <div class="text-on-surface-variant font-mono-data text-[10px] truncate">${esc(m.region || "")}${m.itemId ? " • " + esc(m.itemId.slice(0, 8)) : ""}</div>
            </div>
            <span class="shrink-0 text-[10px] font-medium ${stateCls}">${esc(state)}</span>
          </div>`;
        }).join("");
      }
    }
  }

  function renderPagePasteReport(res) {
    // v0.7.1 shim: full persistent report below supersedes this.
    if (!pagePasteReport) return;
    if (!res) {
      pagePasteReport.textContent = "No page paste yet.";
      return;
    }
    updatePageReportView();
  }

  // ---- Page paste report (v0.7.2, persistent via snapshot.lastPaste) ----
  let pageShowDismissed = false;

  function pageRealMissed(rep) {
    return ((rep && rep.missed) || []).filter(m => m.panel !== "modules");
  }

  function pageModulesNote(rep) {
    return ((rep && rep.missed) || []).some(m => m.panel === "modules");
  }

  function formatPageMissed(m) {
    const want = m.wanted != null && m.wanted !== "" ? `copied: "${String(m.wanted).slice(0, 60)}"` : null;
    return `${m.label || m.id || "field"}${want ? ` — ${want}` : ""}${m.reason ? ` — ${m.reason}` : ""}`;
  }

  async function setPageItemDismissed(index, dismissed) {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed || !rep.missed[index]) return;
    if (dismissed) rep.missed[index].dismissed = true;
    else delete rep.missed[index].dismissed;
    await chrome.storage.local.set({ q4_page_snapshot });
  }

  async function setPageDismissedAll() {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) return 0;
    let n = 0;
    rep.missed.forEach(m => { if (!m.dismissed && m.panel !== "modules") { m.dismissed = true; n++; } });
    if (n) await chrome.storage.local.set({ q4_page_snapshot });
    return n;
  }

  async function updatePageReportView() {
    if (!pagePasteReport) return;
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      pagePasteReport.textContent = "No page paste yet. Paste a page snapshot to generate one.";
      return;
    }
    const real = pageRealMissed(rep);
    const active = real.filter(m => !m.dismissed);
    const dismissedCount = real.length - active.length;
    const when = rep.at ? new Date(rep.at).toLocaleString() : "";
    const modsNote = pageModulesNote(rep) ? " • Modules provisioned via gate" : "";

    if (!real.length) {
      pagePasteReport.innerHTML = `<span class="text-on-surface">✓ Last paste (${esc(when)}): ${rep.applied || 0} applied, 0 skipped.${esc(modsNote)}</span>`;
      return;
    }
    let html = `<div class="mb-1 text-on-surface font-medium">${rep.applied || 0} applied • ${active.length} to review${dismissedCount ? ` • ${dismissedCount} dismissed` : ""} • ${esc(when)}${esc(modsNote)}</div>`;
    html += `<div class="mb-1.5 flex gap-3 items-center flex-wrap">`;
    if (active.length) {
      html += `<button data-page-action="dismiss-all" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss every remaining skipped item">Dismiss all</button>`;
    }
    if (dismissedCount) {
      html += `<button data-page-action="toggle-dismissed" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">${pageShowDismissed ? "Hide dismissed" : "Show dismissed"}</button>`;
    }
    html += `<button data-page-action="copy-report" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Copy report</button>`;
    html += `<button data-page-action="clear-report" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Clear</button>`;
    html += `</div>`;
    if (!active.length) {
      html += `<div class="text-on-surface">✓ All ${real.length} skipped items dismissed — nothing pending review.</div>`;
      pagePasteReport.innerHTML = html;
      wirePageReportActions();
      return;
    }
    real.forEach(m => {
      const idx = rep.missed.indexOf(m);
      if (m.dismissed && !pageShowDismissed) return;
      const locateBtn = m.id ? `<button data-page-locate="${esc(m.id)}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Show this field on the page">Locate</button>` : "";
      const dismissBtn = m.dismissed
        ? `<button data-page-restore="${idx}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Restore to the review list">Restore</button>`
        : `<button data-page-dismiss="${idx}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss this item">✕</button>`;
      html += `<div class="flex justify-between items-start gap-2 py-[2px] border-b border-outline-variant${m.dismissed ? ' report-item-dismissed' : ''}">
        <div class="min-w-0"><div class="truncate text-on-surface">${esc(m.label || m.id || "field")}${m.dismissed ? ' <span class="text-on-surface-variant">(dismissed)</span>' : ""}</div>
        <div class="text-on-surface-variant truncate font-mono-data text-[10px]">${esc(formatPageMissed(m))}</div></div>
        <span class="shrink-0 flex gap-1 items-start">${locateBtn}${dismissBtn}</span>
      </div>`;
    });
    pagePasteReport.innerHTML = html;
    wirePageReportActions();
  }

  function wirePageReportActions() {
    if (!pagePasteReport) return;
    pagePasteReport.querySelectorAll("[data-page-locate]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, { action: "PAGE_LOCATE", id: btn.dataset.pageLocate });
          if (res && !res.success) showNotification(res.error || "Field not found.", "error");
          else showNotification("Field located on the page.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    });
    pagePasteReport.querySelectorAll("[data-page-dismiss]").forEach(btn => {
      btn.addEventListener("click", () => setPageItemDismissed(parseInt(btn.dataset.pageDismiss, 10), true));
    });
    pagePasteReport.querySelectorAll("[data-page-restore]").forEach(btn => {
      btn.addEventListener("click", () => setPageItemDismissed(parseInt(btn.dataset.pageRestore, 10), false));
    });
    pagePasteReport.querySelectorAll("[data-page-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const a = btn.dataset.pageAction;
        if (a === "dismiss-all") {
          const n = await setPageDismissedAll();
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "toggle-dismissed") {
          pageShowDismissed = !pageShowDismissed;
          await updatePageReportView();
        } else if (a === "copy-report") {
          await copyPageReport();
        } else if (a === "clear-report") {
          const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
          if (q4_page_snapshot && q4_page_snapshot.lastPaste) {
            delete q4_page_snapshot.lastPaste;
            await chrome.storage.local.set({ q4_page_snapshot });
          }
          await updatePageReportView();
          showNotification("Page paste report cleared.");
        }
      });
    });
  }

  async function copyPageReport() {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      showNotification("No page paste report to copy.", "error");
      return;
    }
    const real = pageRealMissed(rep);
    const lines = [];
    lines.push(`Cola page paste report — ${rep.at ? new Date(rep.at).toLocaleString() : ""}${rep.projectId ? " • project: " + rep.projectId : ""}`);
    lines.push(`Applied: ${rep.applied || 0} • Skipped: ${real.length}${real.length - real.filter(m => !m.dismissed).length ? ` (${real.length - real.filter(m => !m.dismissed).length} dismissed)` : ""}`);
    real.forEach(m => {
      lines.push(`- ${m.dismissed ? "[dismissed] " : ""}${formatPageMissed(m)}${m.id ? ` [id: ${m.id}]` : ""}`);
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showNotification("Report copied to clipboard!");
    } catch (err) {
      showNotification("Could not copy: " + err.message, "error");
    }
  }

  // Refresh page report when a paste finishes in any tab
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_page_snapshot) {
        updatePageReportView();
        updatePageView();
      }
      if (area === "local" && (changes.q4_page_crawl || changes.q4_page_snapshot)) {
        updatePageCrawlView();
      }
      if (area === "local" && changes.q4_page_paste) {
        updatePagePasteView();
      }
    });
  } catch (_) {}

  const btnPageExport = document.getElementById("btnPageExport");
  const btnPageImportTrigger = document.getElementById("btnPageImportTrigger");
  const pageImportFile = document.getElementById("pageImportFile");

  if (btnPageExport) {
    btnPageExport.addEventListener("click", async () => {
      const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
      if (!q4_page_snapshot) {
        showNotification("No page snapshot to export.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(q4_page_snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const proj = (q4_page_snapshot.projectId || "page").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `q4-page-${proj}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification("Page JSON exported!");
    });
  }
  if (btnPageImportTrigger && pageImportFile) {
    btnPageImportTrigger.addEventListener("click", () => pageImportFile.click());
    pageImportFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const snap = JSON.parse(event.target.result);
          if (!snap.properties || snap.scope !== "page") throw new Error("Invalid page JSON schema.");
          await chrome.storage.local.set({ q4_page_snapshot: snap });
          await updatePageView();
          await updatePageReportView();
          showNotification("Page snapshot imported!");
        } catch (err) {
          showNotification("Error reading JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      pageImportFile.value = "";
    });
  }

  if (pageOptProps) {
    pageOptProps.addEventListener("change", async () => {
      const sel = await getPageSelection();
      sel.props = pageOptProps.checked;
      await chrome.storage.local.set({ q4_page_selection: sel });
    });
  }
  if (pageOptModules) {
    pageOptModules.addEventListener("change", async () => {
      const sel = await getPageSelection();
      sel.modules = pageOptModules.checked;
      await chrome.storage.local.set({ q4_page_selection: sel });
    });
  }

  if (btnPageCopy) {
    btnPageCopy.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Copying page properties…");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_EXTRACT" });
        if (res && res.success) {
          await chrome.storage.local.set({ q4_page_snapshot: res.data });
          await updatePageView();
          const n = res.data.properties?.count || 0;
          showNotification(`Page copied! ${n} properties.`);
        } else {
          showNotification("Page copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPagePaste) {
    btnPagePaste.addEventListener("click", async () => {
      try {
        const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
        if (!q4_page_snapshot) {
          showNotification("No page snapshot to paste. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getPageSelection();
        if (!selection.props && !selection.modules) {
          showNotification("Select at least Properties or Modules.", "error");
          return;
        }
        const modsDataCount = Object.keys((q4_page_snapshot.modules && q4_page_snapshot.modules.data) || {}).length;
        if (selection.modules && modsDataCount > 0) {
          // Destructive path → explicit confirmation gate (v0.7.5).
          showModulesPasteConfirm(q4_page_snapshot, selection, tab);
          return;
        }
        if (selection.modules && modsDataCount === 0) {
          showNotification("Modules selected but no contents copied. Run Copy contents first (or uncheck Modules).", "error");
          return;
        }
        showNotification("Pasting page…");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_INJECT", data: q4_page_snapshot, selection });
        if (res && res.success) {
          renderPagePasteReport(res);
          const skipped = (res.missedProps || []).filter(m => m.panel !== "modules");
          showNotification(skipped.length
            ? `${res.appliedCount} pasted, ${skipped.length} skipped. Review, then Save manually.`
            : `${res.appliedCount} page fields pasted! Review, then Save manually.`);
        } else {
          showNotification("Page paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Modules paste confirmation gate (v0.7.5, destructive) ----
  async function showModulesPasteConfirm(snapshot, selection, tab) {
    if (!pagePasteReport) return;
    const tabId = tab?.id;
    const modsDataCount = Object.keys((snapshot.modules && snapshot.modules.data) || {}).length;
    const propsNote = selection.props ? `paste ${snapshot.properties?.count || 0} properties, ` : "";
    pagePasteReport.innerHTML =
      `<div class="mb-1 text-on-surface font-medium">Confirm modules paste</div>` +
      `<div class="mb-2 text-on-surface">This will ${propsNote}inactivate the existing modules on this page and provision ${modsDataCount} modules from the snapshot (2-step per module, returning via the Section tab).</div>` +
      `<div class="flex gap-2">` +
      `<button data-modules-confirm="proceed" class="flex-1 bg-primary text-on-primary h-[32px] rounded-md font-medium text-[12px]">Proceed</button>` +
      `<button data-modules-confirm="cancel" class="flex-1 bg-surface-container-high text-on-surface h-[32px] rounded-md font-medium text-[12px] border border-outline-variant">Cancel</button>` +
      `</div>`;
    pagePasteReport.querySelector('[data-modules-confirm="cancel"]').addEventListener("click", () => updatePageReportView());
    pagePasteReport.querySelector('[data-modules-confirm="proceed"]').addEventListener("click", async () => {
      try {
        if (selection.props) {
          showNotification("Pasting properties first…");
          const r1 = await sendMessageToTab(tabId, { action: "PAGE_INJECT", data: snapshot, selection: { props: true, modules: false } });
          if (!r1 || !r1.success) {
            showNotification("Properties paste failed: " + ((r1 && r1.error) || "unknown"), "error");
            return;
          }
          renderPagePasteReport(r1);
        }
        showNotification("Starting inactivation… the tab will navigate.");
        const r2 = await sendMessageToTab(tabId, { action: "PAGE_PASTE_MODULES_START", selection, owner: ownerOf(tab) });
        if (r2 && r2.success) {
          showNotification(r2.total ? `Inactivating ${r2.total} modules…` : "Nothing to inactivate.");
          window.close();
        } else {
          showNotification("Modules paste failed: " + ((r2 && r2.error) || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Paste run status (v0.7.5) ----
  const pagePasteStatus = document.getElementById("pagePasteStatus");

  async function updatePagePasteView() {
    if (!pagePasteStatus) return;
    const { q4_page_paste, q4_page_snapshot } = await chrome.storage.local.get(["q4_page_paste", "q4_page_snapshot"]);
    if (!q4_page_paste || !q4_page_paste.phase) {
      const last = q4_page_snapshot && q4_page_snapshot.modulesPaste;
      const abort = q4_page_snapshot && q4_page_snapshot.pasteAbort;
      if (abort) {
        const exp = (abort.expected && abort.expected.section) || "?";
        const act = (abort.actual && abort.actual.section) || "?";
        pagePasteStatus.innerHTML = `<span class="text-error">⚠ Last run aborted — wrong page (expected Section ${esc(exp.slice(0, 8))}, now on ${esc(act.slice(0, 8))}). Extension error; nothing else was touched. Start a new Paste to retry.</span>`;
      } else if (last && last.created) {
        const errs = Object.keys(last.errors || {}).length;
        pagePasteStatus.innerHTML = `<span class="text-on-surface">Last provision: ${last.created.length} created${errs ? ` • ${errs} with errors` : ""}.</span>`;
      } else {
        pagePasteStatus.innerHTML = "";
      }
      return;
    }
    const done = (q4_page_paste.done || []).length;
    const errs = Object.keys(q4_page_paste.errors || {}).length;
    const total = q4_page_paste.total || 0;
    const phaseLabel = q4_page_paste.phase === "inactivate" ? "Inactivating existing modules"
      : q4_page_paste.phase === "create" ? "Creating modules" : ("Phase: " + q4_page_paste.phase);
    // v0.7.7: last trace + stalled indicator + manual Resume lever.
    const trace = q4_page_paste.trace || [];
    const lastTrace = trace.length ? trace[trace.length - 1] : null;
    let stalled = "";
    try {
      if (q4_page_paste.updatedAt && (Date.now() - new Date(q4_page_paste.updatedAt).getTime() > 60000)) {
        stalled = ` • stalled since ${new Date(q4_page_paste.updatedAt).toLocaleTimeString()}`;
      }
    } catch (_) {}
    pagePasteStatus.innerHTML =
      `<span class="text-on-surface">${esc(phaseLabel)}: ${done}/${total} done${errs ? ` • ${errs} failed` : ""}${esc(stalled)}.</span> Do not close this window; the tab navigates automatically. ` +
      `${lastTrace ? `<div class="text-on-surface-variant font-mono-data text-[10px] truncate">last: ${esc(lastTrace.msg)}</div>` : ""}` +
      `<div class="flex gap-3 mt-1"><button data-page-paste-resume class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Resume</button>` +
      `<button data-page-paste-cancel class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Cancel paste</button></div>`;
    const resumeBtn = pagePasteStatus.querySelector("[data-page-paste-resume]");
    if (resumeBtn) {
      resumeBtn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, { action: "PAGE_PASTE_RESUME" });
          showNotification(res && res.success ? `Resume requested${res.detail ? ": " + res.detail : "."}` : "Resume failed: " + ((res && res.error) || "unknown"), res && res.success ? "success" : "error");
          await updatePagePasteView();
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    }
    const cancelBtn = pagePasteStatus.querySelector("[data-page-paste-cancel]");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (tab?.id) {
            try { await sendMessageToTab(tab.id, { action: "PAGE_PASTE_CANCEL" }); } catch (_) {}
          } else {
            await chrome.storage.local.remove("q4_page_paste");
          }
          await updatePagePasteView();
          showNotification("Paste cancelled. Progress so far is kept.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    }
  }

  // ---- Page modules crawl (v0.7.4) ----
  const pageCrawlStatus = document.getElementById("pageCrawlStatus");
  const btnPageCrawl = document.getElementById("btnPageCrawl");
  const btnPageCrawlCancel = document.getElementById("btnPageCrawlCancel");

  async function updatePageCrawlView() {
    if (!pageCrawlStatus) return;
    const { q4_page_crawl } = await chrome.storage.local.get("q4_page_crawl");
    const showCancel = (show) => {
      if (!btnPageCrawlCancel) return;
      btnPageCrawlCancel.classList.toggle("hidden", !show);
      btnPageCrawlCancel.classList.toggle("flex", show);
    };
    if (!q4_page_crawl || !q4_page_crawl.queue) {
      pageCrawlStatus.textContent = "No crawl running.";
      showCancel(false);
      return;
    }
    const done = (q4_page_crawl.done || []).length;
    const errs = Object.keys(q4_page_crawl.errors || {}).length;
    const total = q4_page_crawl.total || (done + q4_page_crawl.queue.length + errs);
    pageCrawlStatus.innerHTML = `<span class="text-on-surface">Crawling module contents: ${done}/${total} done${errs ? ` • ${errs} failed` : ""}.</span> Do not close this window; the tab navigates automatically.`;
    showCancel(true);
  }

  if (btnPageCrawl) {
    btnPageCrawl.addEventListener("click", async () => {
      try {
        const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
        if (!q4_page_snapshot) {
          showNotification("Copy the page first (Copy button above).", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Starting module crawl… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_CRAWL_START", owner: ownerOf(tab) });
        if (res && res.success) {
          showNotification(`Crawling ${res.total} modules…`);
          window.close();
        } else {
          showNotification("Crawl failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Bulk inactivate scan (v0.8.0, read-only) ----
  const bulkStatus = document.getElementById("bulkStatus");
  const btnBulkScan = document.getElementById("btnBulkScan");
  const btnBulkCancel = document.getElementById("btnBulkCancel");

  // ---- Bulk page scope (v0.11.0): 'single' (this page, default) | 'all' ----
  const btnBulkScopeSingle = document.getElementById("btnBulkScopeSingle");
  const btnBulkScopeAll = document.getElementById("btnBulkScopeAll");

  async function getBulkScope() {
    try {
      const { q4_bulk_scope } = await chrome.storage.local.get("q4_bulk_scope");
      return q4_bulk_scope === "all" ? "all" : "single";
    } catch (_) { return "single"; }
  }

  function paintBulkScope(scope) {
    const single = scope !== "all";
    if (btnBulkScopeSingle) {
      btnBulkScopeSingle.setAttribute("aria-pressed", String(single));
      btnBulkScopeSingle.classList.toggle("text-on-surface", single);
      btnBulkScopeSingle.classList.toggle("text-on-surface-variant", !single);
    }
    if (btnBulkScopeAll) {
      btnBulkScopeAll.setAttribute("aria-pressed", String(!single));
      btnBulkScopeAll.classList.toggle("text-on-surface", !single);
      btnBulkScopeAll.classList.toggle("text-on-surface-variant", single);
    }
  }

  async function setBulkScope(scope) {
    try { await chrome.storage.local.set({ q4_bulk_scope: scope }); } catch (_) {}
    paintBulkScope(scope);
    try { await updateBulkView(); } catch (_) {}
  }

  if (btnBulkScopeSingle) btnBulkScopeSingle.addEventListener("click", () => setBulkScope("single"));
  if (btnBulkScopeAll) btnBulkScopeAll.addEventListener("click", () => setBulkScope("all"));

  function setBulkCancelVisible(show) {
    if (!btnBulkCancel) return;
    btnBulkCancel.classList.toggle("hidden", !show);
    btnBulkCancel.classList.toggle("flex", show);
  }

  const btnBulkResume = document.getElementById("btnBulkResume");
  const btnBulkInactivateResume = document.getElementById("btnBulkInactivateResume");

  function setBulkResumeVisible(show) {
    if (!btnBulkResume) return;
    btnBulkResume.classList.toggle("hidden", !show);
    btnBulkResume.classList.toggle("flex", show);
  }

  function setBulkInactivateResumeVisible(show) {
    if (!btnBulkInactivateResume) return;
    btnBulkInactivateResume.classList.toggle("hidden", !show);
    btnBulkInactivateResume.classList.toggle("flex", show);
  }

  async function sendBulkResume() {
    try {
      const tab = await getActiveTab();
      if (!tab?.id) return;
      const res = await sendMessageToTab(tab.id, { action: "BULK_RESUME" });
      if (res && res.success) {
        showNotification(res.resumed ? `Resumed${res.detail ? ": " + res.detail : "."}` : "Nothing to resume.");
        if (res.resumed) window.close();
      } else {
        showNotification("Resume failed: " + (res?.error || "unknown"), "error");
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  }

  if (btnBulkResume) btnBulkResume.addEventListener("click", sendBulkResume);
  if (btnBulkInactivateResume) btnBulkInactivateResume.addEventListener("click", sendBulkResume);

  async function updateBulkView() {
    if (!bulkStatus) return;
    const { q4_bulk_inact_scan } = await chrome.storage.local.get("q4_bulk_inact_scan");
    if (!q4_bulk_inact_scan) {
      bulkStatus.textContent = "Open a CMS list page and click Scan.";
      setBulkCancelVisible(false);
      await updateBulkInactivateView();
      return;
    }
    const t = q4_bulk_inact_scan.totals || { pending: 0, inactivated: 0 };
    const pages = (q4_bulk_inact_scan.visited || []).length;
    const single = (q4_bulk_inact_scan.scope || "all") !== "all";
    const scopePage = q4_bulk_inact_scan.scopePage;
    if (q4_bulk_inact_scan.done) {
      bulkStatus.innerHTML = single
        ? `<span class="text-on-surface">✓ Scan complete (this page${scopePage != null ? " " + scopePage : ""}): ${t.pending} pending, ${t.inactivated} already inactive.</span>`
        : `<span class="text-on-surface">✓ Scan complete: ${t.pending} pending, ${t.inactivated} already inactive, across ${pages} page(s).</span>`;
      setBulkCancelVisible(false);
    } else {
      bulkStatus.innerHTML = `<span class="text-on-surface">Scanning… ${t.pending + t.inactivated} rows seen on ${pages} page(s).</span> Do not close the tab; it paginates automatically.`;
      setBulkCancelVisible(true);
    }
    // v0.8.5: Resume offered whenever an unfinished scan exists.
    try {
      const active = q4_bulk_inact_scan && !q4_bulk_inact_scan.done;
      setBulkResumeVisible(!!active);
    } catch (_) {}
    await updateBulkInactivateView();
  }

  // ---- Bulk inactivate run (v0.10.0; delete run before it) ----
  const bulkInactivateStatus = document.getElementById("bulkInactivateStatus");
  const bulkProceedRow = document.getElementById("bulkProceedRow");
  const btnBulkProceed = document.getElementById("btnBulkProceed");
  const btnBulkProceedLabel = document.getElementById("btnBulkProceedLabel");
  const btnBulkInactivateCancel = document.getElementById("btnBulkInactivateCancel");

  function setBulkInactivateCancelVisible(show) {
    if (!btnBulkInactivateCancel) return;
    btnBulkInactivateCancel.classList.toggle("hidden", !show);
    btnBulkInactivateCancel.classList.toggle("flex", show);
  }

  async function updateBulkInactivateView() {
    if (!bulkProceedRow) return;
    const { q4_bulk_inact_scan, q4_bulk_inact_state, q4_bulk_inact_last } = await chrome.storage.local.get(["q4_bulk_inact_scan", "q4_bulk_inact_state", "q4_bulk_inact_last"]);
    const pending = (q4_bulk_inact_scan && q4_bulk_inact_scan.done) ? ((q4_bulk_inact_scan.totals || {}).pending || 0) : 0;
    const scanSingle = !!(q4_bulk_inact_scan && q4_bulk_inact_scan.scope === "single");
    const scanPage = q4_bulk_inact_scan ? q4_bulk_inact_scan.scopePage : null;
    if (q4_bulk_inact_state && q4_bulk_inact_state.phase) {
      bulkProceedRow.classList.remove("hidden");
      const done = (q4_bulk_inact_state.done || []).length;
      const errs = Object.keys(q4_bulk_inact_state.errors || {}).length;
      const total = q4_bulk_inact_state.total || pending;
      const phaseLabel = q4_bulk_inact_state.phase === "verify" ? "Verifying" : "Inactivating";
      const runScope = q4_bulk_inact_state.scope === "single" && q4_bulk_inact_state.scopePage != null ? ` (page ${q4_bulk_inact_state.scopePage})` : "";
      if (btnBulkProceedLabel) btnBulkProceedLabel.textContent = `${phaseLabel}… ${done}/${total}${runScope}`;
      if (btnBulkProceed) btnBulkProceed.disabled = true;
      if (bulkInactivateStatus) bulkInactivateStatus.innerHTML = `<span class="text-on-surface">${phaseLabel}… ${done}/${total} done${runScope}${errs ? ` • ${errs} failed` : ""}.</span> Do not close the tab.`;
      setBulkInactivateCancelVisible(true);
      setBulkInactivateResumeVisible(true);
      return;
    }
    if (btnBulkProceed) btnBulkProceed.disabled = false;
    setBulkInactivateCancelVisible(false);
    setBulkInactivateResumeVisible(false);
    if (pending > 0) {
      bulkProceedRow.classList.remove("hidden");
      if (btnBulkProceedLabel) btnBulkProceedLabel.textContent = scanSingle && scanPage != null ? `Inactivate ${pending} items (page ${scanPage})` : `Inactivate ${pending} items`;
      if (bulkInactivateStatus) bulkInactivateStatus.innerHTML = `<span class="text-on-surface">This will inactivate ${pending} items${scanSingle && scanPage != null ? " on page " + scanPage : ""} (uncheck Active + Save each). Items can be re-activated — Cancel keeps progress.</span>`;
    } else {
      bulkProceedRow.classList.add("hidden");
      if (q4_bulk_inact_last) {
        const errs = Object.keys(q4_bulk_inact_last.errors || {}).length;
        const lastScope = q4_bulk_inact_last.scope === "single" && q4_bulk_inact_last.scopePage != null ? ` (page ${q4_bulk_inact_last.scopePage})` : "";
        if (bulkInactivateStatus) bulkInactivateStatus.innerHTML = `<span class="text-on-surface">✓ Last run: ${q4_bulk_inact_last.inactivated} of ${q4_bulk_inact_last.total} inactivated${lastScope}${errs ? ` • ${errs} failed` : ""}.</span>`;
      } else if (bulkInactivateStatus) {
        bulkInactivateStatus.innerHTML = "";
      }
    }
  }

  if (btnBulkProceed) {
    btnBulkProceed.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const ok = confirm(`Inactivate scanned pending items? Each item's Active box will be unchecked and saved. Items can be re-activated later.`);
        if (!ok) return;
        showNotification("Starting inactivate… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "BULK_INACTIVATE_START", owner: ownerOf(tab) });
        if (res && res.success) {
          showNotification(`Inactivating ${res.total} items…`);
          window.close();
        } else {
          showNotification("Inactivate failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPageCrawlCancel) {
    btnPageCrawlCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "PAGE_CRAWL_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_page_crawl");
        }
        await updatePageCrawlView();
        await updatePageView();
        showNotification("Crawl cancelled. Contents already copied are kept.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBulkInactivateCancel) {
    btnBulkInactivateCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "BULK_INACTIVATE_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_bulk_inact_state");
        }
        await updateBulkInactivateView();
        showNotification("Inactivate cancelled. Already inactivated items stay inactive.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBulkScan) {
    btnBulkScan.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Scanning list… the tab will paginate.");
        const res = await sendMessageToTab(tab.id, { action: "BULK_SCAN_START", owner: ownerOf(tab) });
        if (res && res.success) {
          showNotification("Scan running…");
          window.close();
        } else {
          showNotification("Scan failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBulkCancel) {
    btnBulkCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "BULK_SCAN_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_bulk_inact_scan");
        }
        await updateBulkView();
        showNotification("Scan cancelled. Progress so far is kept.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_bulk_inact_scan) updateBulkView();
      if (area === "local" && (changes.q4_bulk_inact_state || changes.q4_bulk_inact_last)) updateBulkInactivateView();
    });
  } catch (_) {}

  // ---- People (v0.12.0: person copy + paste + ZIP) ----
  const personSummary = document.getElementById("personSummary");
  const personImagesList = document.getElementById("personImagesList");
  const personPasteReport = document.getElementById("personPasteReport");
  const personZipStatus = document.getElementById("personZipStatus");
  const btnPersonCopy = document.getElementById("btnPersonCopy");
  const btnPersonPaste = document.getElementById("btnPersonPaste");
  const btnPersonZip = document.getElementById("btnPersonZip");
  const btnPersonExport = document.getElementById("btnPersonExport");
  const btnPersonImportTrigger = document.getElementById("btnPersonImportTrigger");
  const personImportFile = document.getElementById("personImportFile");

  async function updatePersonView() {
    if (!personSummary) return;
    const { q4_person_snapshot } = await chrome.storage.local.get("q4_person_snapshot");
    if (!q4_person_snapshot || !q4_person_snapshot.fields) {
      personSummary.textContent = "No person copied yet. Open a Person editor in the CMS and click Copy.";
      if (personImagesList) personImagesList.innerHTML = `<span class="text-on-surface-variant text-[11px]">Images will be listed here after Copy.</span>`;
      return;
    }
    const n = Object.keys(q4_person_snapshot.fields).length;
    const imgs = (q4_person_snapshot.images || []).filter(im => im.cmsPath);
    const when = q4_person_snapshot.extractedAt ? new Date(q4_person_snapshot.extractedAt).toLocaleString() : "";
    const proj = q4_person_snapshot.projectId ? ` • ${q4_person_snapshot.projectId}` : "";
    const dept = q4_person_snapshot.department && q4_person_snapshot.department.text ? ` • ${q4_person_snapshot.department.text}` : "";
    personSummary.textContent = `"${q4_person_snapshot.name || "Person"}" (${n} fields • ${imgs.length} images${proj}${dept}) • ${when}`;
    if (personImagesList) {
      if (!(q4_person_snapshot.images || []).length) {
        personImagesList.innerHTML = `<span class="text-on-surface-variant text-[11px]">No image slots found on this person.</span>`;
      } else {
        personImagesList.innerHTML = q4_person_snapshot.images.map(im => {
          const state = im.cmsPath ? "set" : "empty";
          const stateCls = im.cmsPath ? "text-primary" : "text-on-surface-variant";
          return `
          <div class="flex justify-between items-center gap-2 py-[3px] border-b border-outline-variant">
            <div class="min-w-0">
              <div class="truncate text-on-surface text-[12px]">${esc(im.label || im.slot)}</div>
              <div class="text-on-surface-variant font-mono-data text-[10px] truncate">${esc(im.cmsPath || "(empty)")}</div>
            </div>
            <span class="shrink-0 text-[10px] font-medium ${stateCls}">${esc(state)}</span>
          </div>`;
        }).join("");
      }
    }
  }

  function renderPersonPasteReport(res) {
    if (!personPasteReport) return;
    if (!res) {
      personPasteReport.textContent = "No person paste yet.";
      return;
    }
    updatePersonReportView();
  }

  async function updatePersonReportView() {
    if (!personPasteReport) return;
    const { q4_person_snapshot } = await chrome.storage.local.get("q4_person_snapshot");
    const rep = q4_person_snapshot && q4_person_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      personPasteReport.textContent = "No person paste yet. Paste a person snapshot to generate one.";
      return;
    }
    const active = rep.missed;
    const when = rep.at ? new Date(rep.at).toLocaleString() : "";
    if (!active.length) {
      personPasteReport.innerHTML = `<span class="text-on-surface">✓ Last paste (${esc(when)}): ${rep.applied || 0} applied, 0 need review.</span>`;
      return;
    }
    let html = `<div class="mb-1 text-on-surface font-medium">${rep.applied || 0} applied • ${active.length} need review • ${esc(when)}</div>`;
    active.forEach(m => {
      html += `<div class="flex justify-between items-start gap-2 py-[2px] border-b border-outline-variant">
        <div class="min-w-0"><div class="truncate text-on-surface">${esc(m.label || m.key || "field")}</div>
        <div class="text-on-surface-variant truncate font-mono-data text-[10px]">${esc((m.wanted ? `copied: "${String(m.wanted).slice(0, 60)}" — ` : "") + (m.reason || ""))}</div></div>
      </div>`;
    });
    if (rep.editorNote) {
      html += `<div class="text-on-surface-variant text-[10px] mt-1">Editor: ${esc(rep.editorNote)}</div>`;
    }
    personPasteReport.innerHTML = html;
  }

  function downloadBase64Zip(filename, base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xFF;
    const blob = new Blob([bytes], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  if (btnPersonCopy) {
    btnPersonCopy.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Copying person…");
        const res = await sendMessageToTab(tab.id, { action: "PERSON_EXTRACT" });
        if (res && res.success) {
          await chrome.storage.local.set({ q4_person_snapshot: res.data });
          await updatePersonView();
          await updatePersonReportView();
          const n = Object.keys(res.data.fields || {}).length;
          const imgs = (res.data.images || []).filter(im => im.cmsPath).length;
          showNotification(`Person copied! ${n} fields${imgs ? ` + ${imgs} images` : ""}.`);
        } else {
          showNotification("Person copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonPaste) {
    btnPersonPaste.addEventListener("click", async () => {
      try {
        const { q4_person_snapshot } = await chrome.storage.local.get("q4_person_snapshot");
        if (!q4_person_snapshot) {
          showNotification("No person snapshot to paste. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Pasting person…");
        const res = await sendMessageToTab(tab.id, { action: "PERSON_INJECT", data: q4_person_snapshot });
        if (res && res.success) {
          renderPersonPasteReport(res);
          const skipped = (res.missedProps || []).length;
          showNotification(skipped
            ? `${res.appliedCount} pasted, ${skipped} need review (images need manual re-upload).`
            : `${res.appliedCount} person fields pasted! Review, then Save manually.`);
        } else {
          showNotification("Person paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonZip) {
    btnPersonZip.addEventListener("click", async () => {
      try {
        const { q4_person_snapshot } = await chrome.storage.local.get("q4_person_snapshot");
        if (!q4_person_snapshot) {
          showNotification("No person snapshot. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Downloading images and building ZIP…");
        if (personZipStatus) personZipStatus.textContent = "Downloading images and building ZIP…";
        const res = await sendMessageToTab(tab.id, { action: "PERSON_EXPORT_ZIP", data: q4_person_snapshot });
        if (res && res.success && res.data) {
          downloadBase64Zip(res.data.filename, res.data.base64);
          const firstErr = (res.data.errors && res.data.errors[0]) || "";
          if (personZipStatus) personZipStatus.innerHTML = `<span class="text-on-surface">✓ ${esc(res.data.filename)} (${res.data.downloaded} images downloaded${res.data.failed ? `, ${res.data.failed} failed` : ""}${res.data.empty ? `, ${res.data.empty} empty` : ""}).</span>${firstErr ? `<div class="text-error text-[10px] mt-1">First error: ${esc(firstErr.slice(0, 200))} — details in the ZIP manifest.json.</div>` : ""}`;
          showNotification(res.data.failed
            ? `ZIP downloaded with ${res.data.failed} missing images. Re-upload them manually.`
            : "Person ZIP downloaded!");
        } else {
          if (personZipStatus) personZipStatus.textContent = "";
          showNotification("ZIP export failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        if (personZipStatus) personZipStatus.textContent = "";
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonExport) {
    btnPersonExport.addEventListener("click", async () => {
      const { q4_person_snapshot } = await chrome.storage.local.get("q4_person_snapshot");
      if (!q4_person_snapshot) {
        showNotification("No person snapshot to export.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(q4_person_snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = (q4_person_snapshot.name || "person").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "person";
      a.href = url;
      a.download = `q4-person-${slug}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification("Person JSON exported!");
    });
  }

  if (btnPersonImportTrigger && personImportFile) {
    btnPersonImportTrigger.addEventListener("click", () => personImportFile.click());
    personImportFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const snap = JSON.parse(event.target.result);
          if (!snap.fields || snap.scope !== "person") throw new Error("Invalid person JSON schema.");
          await chrome.storage.local.set({ q4_person_snapshot: snap });
          await updatePersonView();
          await updatePersonReportView();
          showNotification("Person snapshot imported!");
        } catch (err) {
          showNotification("Error reading JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      personImportFile.value = "";
    });
  }

  // ---- People department bulk (v0.13.0) ----
  const personBulkSummary = document.getElementById("personBulkSummary");
  const personBulkStatus = document.getElementById("personBulkStatus");
  const btnPersonBulkStart = document.getElementById("btnPersonBulkStart");
  const btnPersonBulkCancel = document.getElementById("btnPersonBulkCancel");
  const btnPersonBulkResume = document.getElementById("btnPersonBulkResume");
  const btnPersonBulkZip = document.getElementById("btnPersonBulkZip");
  const personBulkPersons = document.getElementById("personBulkPersons");

  async function loadBulkPerson(itemId) {
    const { q4_person_bulk } = await chrome.storage.local.get("q4_person_bulk");
    const snap = q4_person_bulk && q4_person_bulk.persons && q4_person_bulk.persons[itemId];
    if (!snap) {
      showNotification("Person no longer in the department copy.", "error");
      return null;
    }
    await chrome.storage.local.set({ q4_person_snapshot: snap });
    await updatePersonView();
    await updatePersonReportView();
    return snap;
  }

  async function renderBulkPersons(state) {
    if (!personBulkPersons) return;
    const ids = ((state && state.done) || []).filter(id => state.persons && state.persons[id]);
    if (!ids.length) {
      personBulkPersons.innerHTML = `<span class="text-on-surface-variant text-[11px]">Persons will be listed here after a department copy.</span>`;
      return;
    }
    personBulkPersons.innerHTML = "";
    ids.forEach((id) => {
      const snap = state.persons[id];
      const el = document.createElement("div");
      el.className = "flex items-center justify-between py-[6px] border-b border-outline-variant group hover:bg-surface-container-high -mx-2 px-2";
      el.innerHTML = `
        <div class="flex flex-col truncate pr-2">
          <span class="font-medium font-body-sm text-on-surface truncate">${esc(snap.name || id.slice(0, 8))}</span>
          <span class="text-on-surface-variant font-mono-data text-[10px] mt-[1px]">${Object.keys(snap.fields || {}).length} fields • ${(snap.images || []).filter(im => im.cmsPath).length} images</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-bulk-person-action="load" data-item="${esc(id)}" title="Load into the paste clipboard">Load</button>
          <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-bulk-person-action="paste" data-item="${esc(id)}" title="Paste directly into the open Person editor">Paste</button>
        </div>
      `;
      personBulkPersons.appendChild(el);
    });
    personBulkPersons.querySelectorAll("[data-bulk-person-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const itemId = btn.dataset.item;
        const action = btn.dataset.bulkPersonAction;
        if (action === "load") {
          const snap = await loadBulkPerson(itemId);
          if (snap) showNotification(`"${snap.name}" loaded. Open the destination Person and click Paste.`);
        } else if (action === "paste") {
          try {
            const snap = await loadBulkPerson(itemId);
            if (!snap) return;
            const tab = await getActiveTab();
            if (!tab?.id) return;
            const res = await sendMessageToTab(tab.id, { action: "PERSON_INJECT", data: snap });
            if (res && res.success) {
              showNotification(`${res.appliedCount} pasted, ${(res.missedProps || []).length} need review. Save manually.`);
            } else {
              showNotification("Paste failed: " + (res?.error || "unknown"), "error");
            }
          } catch (err) {
            showNotification(err.message, "error");
          }
        }
      });
    });
  }

  function setBulkBtnVisible(btn, show) {
    if (!btn) return;
    btn.classList.toggle("hidden", !show);
    btn.classList.toggle("flex", show);
  }

  async function updatePersonBulkView() {
    if (!personBulkSummary) return;
    const { q4_person_bulk } = await chrome.storage.local.get("q4_person_bulk");
    const showCancel = (show) => setBulkBtnVisible(btnPersonBulkCancel, show);
    const showResume = (show) => setBulkBtnVisible(btnPersonBulkResume, show);
    if (!q4_person_bulk || !q4_person_bulk.queue) {
      personBulkSummary.textContent = "Open a Person List in the CMS, select the department filter, then start the bulk copy.";
      if (personBulkStatus) personBulkStatus.innerHTML = "";
      await renderBulkPersons(null);
      showCancel(false);
      showResume(false);
      return;
    }
    const done = (q4_person_bulk.done || []).length;
    const errs = Object.keys(q4_person_bulk.errors || {}).length;
    const total = q4_person_bulk.total || (done + q4_person_bulk.queue.length + errs);
    const dept = (q4_person_bulk.department && q4_person_bulk.department.text) || "department";
    if (q4_person_bulk.finished) {
      personBulkSummary.innerHTML = `<span class="text-on-surface">✓ Department copy complete: ${done} of ${total} persons ("${esc(dept)}")${errs ? ` • ${errs} failed` : ""}.</span>`;
      if (personBulkStatus) personBulkStatus.innerHTML = `<span class="text-on-surface">Download the department ZIP below — it contains every person plus all images.</span>`;
      await renderBulkPersons(q4_person_bulk);
      showCancel(false);
      showResume(false);
      return;
    }
    personBulkSummary.innerHTML = `<span class="text-on-surface">Copying "${esc(dept)}": ${done}/${total} done${errs ? ` • ${errs} failed` : ""}.</span> Do not close the tab; it navigates automatically.`;
    if (personBulkStatus) personBulkStatus.innerHTML = "";
    await renderBulkPersons(q4_person_bulk);
    showCancel(true);
    showResume(true);
  }

  if (btnPersonBulkStart) {
    btnPersonBulkStart.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Starting department copy… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "PERSON_BULK_START", owner: ownerOf(tab) });
        if (res && res.success) {
          showNotification(`Copying ${res.total} persons…`);
          window.close();
        } else {
          showNotification("Department copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonBulkCancel) {
    btnPersonBulkCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "PERSON_BULK_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_person_bulk");
        }
        await updatePersonBulkView();
        showNotification("Department copy cancelled. Persons already copied are kept.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonBulkResume) {
    btnPersonBulkResume.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const res = await sendMessageToTab(tab.id, { action: "PERSON_BULK_RESUME" });
        if (res && res.success) {
          showNotification(res.resumed ? "Department copy resumed." : "Nothing to resume.");
          if (res.resumed) window.close();
        } else {
          showNotification("Resume failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonBulkZip) {
    btnPersonBulkZip.addEventListener("click", async () => {
      try {
        const { q4_person_bulk } = await chrome.storage.local.get("q4_person_bulk");
        if (!q4_person_bulk || !(q4_person_bulk.done || []).length) {
          showNotification("No department copy yet. Start a department copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Downloading department images and building ZIP…");
        if (personBulkStatus) personBulkStatus.textContent = "Downloading images and building ZIP…";
        const res = await sendMessageToTab(tab.id, { action: "PERSON_BULK_EXPORT_ZIP" });
        if (res && res.success && res.data) {
          downloadBase64Zip(res.data.filename, res.data.base64);
          const firstBulkErr = (res.data.errors && res.data.errors[0]) || "";
          if (personBulkStatus) personBulkStatus.innerHTML = `<span class="text-on-surface">✓ ${esc(res.data.filename)} (${res.data.persons} persons • ${res.data.downloaded} images downloaded${res.data.failed ? `, ${res.data.failed} failed` : ""}${res.data.empty ? `, ${res.data.empty} empty` : ""}).</span>${firstBulkErr ? `<div class="text-error text-[10px] mt-1">First error: ${esc(firstBulkErr.slice(0, 200))} — details in the ZIP manifest.json.</div>` : ""}`;
          showNotification(res.data.failed
            ? `Department ZIP downloaded with ${res.data.failed} missing images. Re-upload them manually.`
            : "Department ZIP downloaded!");
        } else {
          if (personBulkStatus) personBulkStatus.textContent = "";
          showNotification("Department ZIP failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        if (personBulkStatus) personBulkStatus.textContent = "";
        showNotification(err.message, "error");
      }
    });
  }

  // ---- People department bulk paste (auto-save + image alert) ----
  const personBulkPasteSummary = document.getElementById("personBulkPasteSummary");
  const personBulkPasteAlert = document.getElementById("personBulkPasteAlert");
  const personBulkPasteReport = document.getElementById("personBulkPasteReport");
  const btnPersonBulkPasteStart = document.getElementById("btnPersonBulkPasteStart");
  const btnPersonBulkPasteCancel = document.getElementById("btnPersonBulkPasteCancel");
  const btnPersonBulkPasteResume = document.getElementById("btnPersonBulkPasteResume");

  async function updatePersonBulkPasteView() {
    if (!personBulkPasteSummary) return;
    const { q4_person_paste } = await chrome.storage.local.get("q4_person_paste");
    const showCancel = (show) => setBulkBtnVisible(btnPersonBulkPasteCancel, show);
    const showResume = (show) => setBulkBtnVisible(btnPersonBulkPasteResume, show);
    if (personBulkPasteAlert) personBulkPasteAlert.classList.add("hidden");
    if (!q4_person_paste || !q4_person_paste.queue) {
      personBulkPasteSummary.textContent = "Open the destination Person List, then start the bulk paste. Each person is created, filled and saved automatically.";
      if (personBulkPasteReport) personBulkPasteReport.innerHTML = `<span class="text-on-surface-variant text-[11px]">Paste results will be listed here.</span>`;
      showCancel(false);
      showResume(false);
      return;
    }
    const done = (q4_person_paste.done || []).length;
    const errs = Object.keys(q4_person_paste.errors || {}).length;
    const total = q4_person_paste.total || (done + q4_person_paste.queue.length + errs);
    const dept = (q4_person_paste.department && q4_person_paste.department.text) || "department";
    if (q4_person_paste.finished) {
      const pend = q4_person_paste.pendingImageCount || 0;
      personBulkPasteSummary.innerHTML = `<span class="text-on-surface">✓ Department paste complete: ${done} of ${total} persons saved ("${esc(dept)}")${errs ? ` • ${errs} failed` : ""}.</span>`;
      if (pend > 0 && personBulkPasteAlert) {
        personBulkPasteAlert.classList.remove("hidden");
        personBulkPasteAlert.textContent = `Action needed: ${pend} images still need to be uploaded. Open each person below, upload its files from the department ZIP, re-select the images and save again.`;
      }
      showCancel(false);
      showResume(false);
    } else {
      personBulkPasteSummary.innerHTML = `<span class="text-on-surface">Pasting "${esc(dept)}": ${done}/${total} saved.</span> Do not close the tab; it navigates automatically.`;
      showCancel(true);
      showResume(true);
    }
    if (personBulkPasteReport) {
      const rows = (q4_person_paste.done || []).map(r => {
        const imgs = (r.images || []).length;
        return `<div class="flex justify-between items-center gap-2 py-[3px] border-b border-outline-variant">
          <div class="min-w-0">
            <div class="truncate text-on-surface text-[12px]">${esc(r.name || "")}</div>
            <div class="text-on-surface-variant font-mono-data text-[10px] truncate">${r.applied || 0} fields saved${imgs ? ` • ${imgs} images to upload` : ""}</div>
          </div>
          <span class="shrink-0 text-[10px] font-medium ${imgs ? "text-error" : "text-primary"}">${imgs ? imgs + " images" : "done"}</span>
        </div>`;
      }).join("");
      const errRows = Object.keys(q4_person_paste.errors || {}).map(k =>
        `<div class="text-error text-[11px] py-[2px]">Failed: ${esc(k.slice(0, 8))} — ${esc(String(q4_person_paste.errors[k]).slice(0, 120))}</div>`).join("");
      personBulkPasteReport.innerHTML = rows + errRows ||
        `<span class="text-on-surface-variant text-[11px]">Paste results will be listed here.</span>`;
    }
  }

  if (btnPersonBulkPasteStart) {
    btnPersonBulkPasteStart.addEventListener("click", async () => {
      try {
        const { q4_person_bulk } = await chrome.storage.local.get("q4_person_bulk");
        if (!q4_person_bulk || !(q4_person_bulk.done || []).length) {
          showNotification("No department copy yet. Copy a department first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Starting department paste… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "PERSON_BULK_PASTE_START", owner: ownerOf(tab) });
        if (res && res.success) {
          showNotification(`Pasting ${res.total} persons with auto-save…`);
          window.close();
        } else {
          showNotification("Department paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonBulkPasteCancel) {
    btnPersonBulkPasteCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "PERSON_BULK_PASTE_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_person_paste");
        }
        await updatePersonBulkPasteView();
        showNotification("Department paste cancelled. Persons already saved stay saved.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPersonBulkPasteResume) {
    btnPersonBulkPasteResume.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const res = await sendMessageToTab(tab.id, { action: "PERSON_BULK_PASTE_RESUME" });
        if (res && res.success) {
          showNotification(res.resumed ? "Department paste resumed." : "Nothing to resume.");
          if (res.resumed) window.close();
        } else {
          showNotification("Resume failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_person_snapshot) {
        updatePersonView();
        updatePersonReportView();
      }
      if (area === "local" && changes.q4_person_bulk) updatePersonBulkView();
      if (area === "local" && changes.q4_person_paste) updatePersonBulkPasteView();
    });
  } catch (_) {}

  // Refresh the tab-pin banner whenever a long run changes state.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (PIN_RUNS.some(r => changes[r.key])) {
        try { renderPinBanner(); } catch (_) {}
      }
    });
  } catch (_) {}

  // Initial render
  await renderPinBanner();
  await updatePersonView();
  await updatePersonReportView();
  await updatePersonBulkView();
  await updatePersonBulkPasteView();
  await updateClipboardView();
  await updateHistoryView();
  await updatePresetsView();
  await renderBrandingPanels();
  await updateBrandingView();
  await updatePasteReportView();
  await renderPageSelection();
  await updatePageView();
  await updatePageReportView();
  await updatePageCrawlView();
  await updatePagePasteView();
  try { paintBulkScope(await getBulkScope()); } catch (_) {}
  await updateBulkView();
});