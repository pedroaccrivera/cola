# Cola (v0.17.2)

**Cola** is a lightweight Google Chrome Extension (Manifest V3) built to clone and duplicate full module configurations in the Q4 CMS (Evergreen and Legacy) across pages, sections, and client projects with a single click.

> **The name:** *cola* is a double entendre — copying/pasting, and the school/college cheat sheet. Both are shortcuts: clone the full configuration instead of rebuilding it by hand.

> **UI (v0.15.x):** the primary surface is the **bottom DevDock** injected into the CMS page
> (UI.V6: **Now / Library / Activity** destinations plus a ⇧⇧ chord palette), plus a
> **detached cockpit** window (toolbar icon or the dock's detach button). The old 380×520
> popup and the floating FAB were retired. See `docs/redesign/` for the plan and
> `docs/redesign/PROGRESS.md` for the phase-by-phase log.

---

## 🚀 How to Install in Google Chrome

Follow these steps to load the extension in Developer Mode:

### Step-by-Step Installation:

1. Open **Google Chrome**.
2. Navigate to:
   `chrome://extensions`
   and press `Enter`.
3. In the top-right corner, enable the **"Developer mode"** toggle.
4. In the top-left corner, click **"Load unpacked"**.
5. Select this project folder:
   `cola/`
6. **"Cola"** is now active and ready to use!
7. *(Tip)*: Click the puzzle icon 🧩 on the Chrome toolbar and pin 📌 **Cola** for instant access.

---

## 🎛️ Features & Capabilities

### 1. Active Clipboard & One-Click Clear
- **Live Status Card**: Shows title, module type, region, and property count currently stored.
- **🗑️ Clear Clipboard**: Clears the active clipboard instantly with one click.

### 2. Recent Copies History (Last 10)
- Automatically saves a rolling history of the **last 10 copied modules**.
- **📋 Use**: Loads any previous module from history back into the active clipboard.
- **📥 Direct Paste**: Pastes a selected history item directly into the active tab in one action.
- **🗑️ Delete / Clear All**: Manage and clear your history list at any time.

### 3. Saved Presets & Templates
- Save frequently used configurations (e.g., *"News 3-col Grid"*, *"FAQ Accordion Default"*, *"Executive Team Cards"*) with custom names.
- Load presets into the clipboard anytime across different client projects.

### 4. Export / Import JSON
- Export module configurations as `.json` files to share with teammates.
- Import `.json` files directly into the clipboard.

### 5. Global Branding Clone
- Copy/paste the 7 Global Branding panels (Settings, Fonts, Colors, Module/Global/Navigation/Banner styling) across projects.
- Panel selection, blocking overlay, skipped-field report with in-page marks, Locate/Dismiss, Export/Import JSON. Manual Save.

### 6. Page Clone (Properties + Modules)
- Copy a page's properties (incl. Select2, document pickers, Page Type) and all its active modules (sequential crawl reusing the module cloner).
- Paste with Properties ✓ / Modules ✓ checkboxes: applies properties, **saves the page** (so the pasted properties are persisted before the modules run reloads it), inactivates existing destination modules, provisions each module 2-step (top-3 → Save → full → Save) returning via the Section tab, saving the mother page between creations. Closest-match selects, wrong-page abort, full trace. Properties-only paste stays manual Save.

### 7. Bulk Inactivate List Items
- Scan a CMS list grid on the current page or across all pages (page-scope selector, this-page default; all-pages keeps the directed pager walk with guaranteed termination), then inactivate every pending item: unchecks each item's Active box and clicks Save per item, verifying the checkbox on the reloaded item page. Cancel/Resume anytime, dock controls, last-run report. Reversible — the last run records its exact item list, so one click re-activates them all.
- **Date-range filter** (v0.15.9): restrict a run to items **Before X**, **Between X and Y**, or **After Z** (bounds inclusive; All is the default). The date column is auto-detected from the list header (`Report Date`, `Data`…) and can be overridden. The filter is snapshotted on the scan, so the pending count and the run only touch in-range items; rows without a parseable date are excluded and reported.
- **Date order** (v0.17.0): the scan samples the date column and resolves **MM/DD vs DD/MM** from unambiguous values (a day or month above 12), so a day-first list no longer parses as `noDate`. The resolved order is shown on the scan and every date is rendered in it; a list whose values are all ambiguous (≤12) refuses a filtered scan with an actionable error instead of guessing, and the **Date format** selector (`Auto` / `MM/DD/YYYY` / `DD/MM/YYYY`) forces it. Optional **Last 7 / 30 / 90 days** presets fill the range in one click.
- **Re-activate** (v0.17.0): the finished run stores its exact item list (capped at 2,000), so the last-run card offers **Re-activate N item(s)** behind a confirmation. Already-active items are skipped, items deleted since the run are reported, Save failures are retried twice, and Cancel/Resume work across postbacks and from the detached window. Runs that predate this version (no recorded list) simply hide the action.
- **"Test" junk filter** (v0.15.9, **on by default**): skips colleagues' throwaway test items — a row whose **name contains a "Test" word** and whose **author is neither the current CMS user nor a system account** (`system`/`magneto`, the company crawler). Your own, system and magneto test items are kept. Name/author columns are auto-detected from the header; uncheck the box in the Bulk tab to include everything.

### 8. FAQ Cloner (v0.15.2)
- **Capture** on any FAQ page (e.g. an investor site): **Detect** understands Q4 Evergreen `.evergreen-faq` widgets plus generic `<details>`, `<dl>`, `[aria-expanded]` and sectioned accordions/lists (one page with several FAQ sections sharing the same item shape) — for sectioned blocks, Detect creates one group per heading. **Pick manually** uses a DevTools-style element picker — hover outlines the element with its selector/size, page clicks are blocked while picking, and clicking the question title auto-expands a collapsed answer so the second click can select it. On a sectioned page, **one pick captures every section** of the same block (picked section + siblings), so you don't have to point at each one. Picker and auto-detect groups for the same section replace each other instead of duplicating. Each pick adds or replaces groups in the capture.
- **Captures are scoped by origin.** The source is the normalized hostname (`file://` pages use their decoded path), so an FAQ captured on one project never mixes with lists from another. Re-capturing the same origin merges into that origin (several pages, lists and picks are fine); capturing a *new* origin archives the active source and asks for confirmation before switching. Archived sources keep their own groups and selection, and a saved origin switches back instantly.
- **Source selector.** The FAQ tab and the build tab show the active source (host + URL) with a dropdown of every archived origin. Only the active source is displayed and built; switching restores that origin's groups and per-group selection. Sources can be removed individually, and previous/next switching is one click.
- **Migration is safe.** Captures saved by 0.14.x are split by the origin embedded in picker hints. If a legacy capture mixes an auto-detected group with a picker group from another origin, it is flagged **mixed**, the build refuses it, and the dock offers **Clear & recapture** instead of silently building the wrong project.
- **Open it anywhere:** the toolbar icon opens the dock in the active tab even on a non-Q4 origin site (the FAQ bundle is injected on demand); it only falls back to the detached window when the page cannot be injected (e.g. `chrome://` pages). On origin pages the dock opens on **Now** with the capture view (v0.15.33: the page is detected as FAQ origin, and a manual function pin is scoped to the page it was set on).
- Answers keep the **original source HTML**, cleaned of scripts/styles/iframes/forms, ids/classes/data-*/on*/style attributes; relative links, images and posters are absolutized against the source page. Empty answers are skipped and reported.
- **Build** on the destination **Faq List** page: select the groups, rename each list, and optionally map a group to an existing list (default: normalized name match, with a full-grid pager walk). The run creates or opens each list, adds only the **missing** questions (multiset diff by normalized title), sets the answer through RadEditor, and finishes with a Save. Nothing is submitted or published: new lists stay **In Progress**.
- The run survives every WebForms postback (state + phase live in `chrome.storage`, owned by one tab), can be cancelled/resumed/taken over from the dock, and reports the final summary in the FAQ tab. A blocking overlay mirrors progress with a Cancel button; the detached cockpit drives the same run through the message proxy.
- v1 scope: images stay linked at their origin URL (no upload), no publishing, no multi-language, and the public `q4Faq` module is not created automatically.

---

## 🧪 How to Test

### Testing on Live Q4 CMS (e.g. `novagold2026corp.s4.q4web.com`)
#### A. Cloning to an existing module:
1. Open the configuration editor of the module you want to clone.
2. Click the blue **"📋 Copy Module"** button on the in-page toolbar at the top (or in the extension Popup).
3. A toast notification will confirm: *"Module Name copied! (X properties)"*.
4. Navigate to the destination page/project and open the target module edit screen.
5. Click the green **"📥 Paste Module"** button.
6. Inputs, Select2 dropdowns, grid layouts, and style properties will be populated.
7. Click **Save** in the CMS.

#### B. Creating a new module from a clone (CMS 2-Step Workflow):
> **Note**: In the Q4 CMS, newly created modules only render *Module Title*, *Module Definition*, and *Region Name* initially. Detailed properties only appear after the first *Save*.
1. With the module copied to your clipboard, open the new module creation page.
2. Click **"📥 Paste Module"**: Cola fills in the *Title*, *Definition*, and *Region*.
3. Click **Save** in the CMS.
4. The CMS reloads the page rendering the full properties and style accordions.
5. Click **"📥 Paste Module"** again: all 130+ detailed properties and grid widths are populated.
6. Click **Save**.

---

## ⌨️ Keyboard

Cola never takes a modifier from the browser — **⌘/Ctrl shortcuts always belong to
the browser or the page**. Cola's own shortcuts are **⇧⇧ chords**: press **both
Shifts** (left and right) together, then tap the key.

The moment the second Shift goes down, a cheat-sheet toast lists every chord —
one row per key, like the command panel, with the disabled ones dimmed. Release
⇧⇧ without tapping and the **command palette opens by itself**, even if the dock
is collapsed (the palette needs room, so the dock expands).

| Chord | Action |
|---|---|
| `⇧⇧` then `K` | command palette |
| `⇧⇧` then `F` | Library search |
| `⇧⇧` then `C` | copy (the current context's primary copy) |
| `⇧⇧` then `V` | paste (only when the context allows it) |
| `⇧⇧` then `N` / `L` / `A` | go to Now / Library / Activity |
| `esc` | close the palette/menu, collapse the dock |

Nothing happens while the cursor is in a text field — a browser field, a CMS
field, or the dock's own search boxes — so Shift keeps typing capitals normally.
Auto-repeat is ignored, and a chord only fires when its command is enabled, so a
disabled `⇧⇧V` cannot start a paste.

---

## 🗺️ Roadmap

The current release is **0.17.2**. The next three milestones are planned but
not implemented:

| Milestone | Theme |
|---|---|
| `0.16.0` | UI.V6 overhaul: total dock reskin (3 destinations, ⇧⇧ chord palette, run shelf) — **shipped** as `0.15.10`–`0.15.34` |
| `0.17.0` | Bulk: unambiguous date order (`MM/DD` vs `DD/MM`) + re-activate the last run — **shipped** |
| `0.18.0` | Audit: undo for branding, bulk and page clone + contrast/orphan checks |
| `0.19.0` | FAQ v2: image upload (spike-gated), CMS language field, publish research |

Details and sequencing: [`docs/redesign/10-roadmap-0.16-0.19.md`](docs/redesign/10-roadmap-0.16-0.19.md).

---

## 📁 File Structure

```
cola/
├── manifest.json            # Manifest V3 (service worker + content scripts)
├── scripts/
│   ├── background.js        # Service worker: toggles/injects the dock, detached window
│   ├── tab-binding.js       # Run-ownership guard (sessionStorage token)
│   ├── branding.js          # Global Branding engine
│   ├── page.js              # Page clone engine
│   ├── person.js            # Person / department engine
│   ├── bulk-inactivate.js   # Bulk inactivate engine
│   ├── faq.js              # FAQ capture + CMS build state machine
│   ├── content.js           # Content-script router (engine)
│   ├── content-main.js      # MAIN-world bridge
│   ├── dock.js              # DevDock controller (bottom dock shell + 8 tabs)
│   ├── dock.css             # DevDock styles (Obsidian Vibrant)
│   ├── floating-toolbar.css # Toasts / overlay / field marks
│   └── bulk-inactivate.css  # Bulk overlay styles
├── popout/                  # Library pop-out (full tab)
│   ├── panel.html
│   └── panel.js
├── icons/                   # icon-16 / 48 / 128
├── fonts/                   # Inter / Hanken Grotesk / JetBrains Mono (self-hosted)
├── docs/redesign/           # redesign plan + PROGRESS (phase log)
├── docs/faq-clone/          # approved FAQ cloner plan (selectors, risks)
└── README.md                # Installation and usage guide
```