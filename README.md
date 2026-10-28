# Cola (v0.14.1)

**Cola** is a lightweight Google Chrome Extension (Manifest V3) built to clone and duplicate full module configurations in the Q4 CMS (Evergreen and Legacy) across pages, sections, and client projects with a single click.

> **The name:** *cola* is a double entendre — copying/pasting, and the school/college cheat sheet. Both are shortcuts: clone the full configuration instead of rebuilding it by hand.

> **UI (v0.14.x):** the primary surface is the **bottom DevDock** injected into the CMS page
> (eight tabs: Modules, Page, People, FAQ, Branding, Bulk, Audit, Library), plus a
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
   `clone-module/`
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
- Scan a CMS list grid on the current page or across all pages (page-scope selector, this-page default; all-pages keeps the directed pager walk with guaranteed termination), then inactivate every pending item: unchecks each item's Active box and clicks Save per item, verifying the checkbox on the reloaded item page. Cancel/Resume anytime, FAB controls, last-run report. Reversible — items can be re-activated.

### 8. FAQ Cloner (v0.14.1)
- **Capture** on any FAQ page (e.g. an investor site): **Detect** understands Q4 Evergreen `.evergreen-faq` widgets plus generic `<details>`, `<dl>` and `[aria-expanded]` patterns; **Pick manually** uses a DevTools-style element picker — hover outlines the element with its selector/size, page clicks are blocked while picking, and clicking the question title auto-expands a collapsed answer so the second click can select it. The pick derives the repeated item pattern, so any accordion/list works. Each pick adds or replaces one group in the capture.
- **Open it anywhere:** the toolbar icon opens the dock in the active tab even on a non-Q4 origin site (the FAQ bundle is injected on demand); it only falls back to the detached window when the page cannot be injected (e.g. `chrome://` pages). On origin pages the dock opens directly on the **FAQ** tab.
- Answers keep the **original source HTML**, cleaned of scripts/styles/iframes/forms, ids/classes/data-*/on*/style attributes; relative links, images and posters are absolutized against the source page. Empty answers are skipped and reported.
- **Build** on the destination **Faq List** page: select the groups, rename each list, and optionally map a group to an existing list (default: normalized name match, with a full-grid pager walk). The run creates or opens each list, adds only the **missing** questions (multiset diff by normalized title), sets the answer through RadEditor, and finishes with a Save. Nothing is submitted or published: new lists stay **In Progress**.
- The run survives every WebForms postback (state + phase live in `chrome.storage`, owned by one tab), can be cancelled/resumed/taken over from the dock, and reports the final summary in the FAQ tab. A blocking overlay mirrors progress with a Cancel button; the detached cockpit drives the same run through the message proxy.
- v1 scope: images stay linked at their origin URL (no upload), no publishing, no multi-language, and the public `q4Faq` module is not created automatically.

---

## 🧪 How to Test

### 1. Local Test Lab (`test-lab.html`)
1. Double-click or open `test-lab.html` in Google Chrome.
2. You will see two side-by-side modules:
   - **Source Module (Left)**: Configured with 130+ properties.
   - **Destination Module (Right)**: Blank / reset properties.
3. Click **"1. Copy from Source Module"**:
   - The log will confirm the capture of title, definition, grid groups, and all table properties.
4. Click **"2. Paste into Destination Module"**:
   - All fields on the right will populate instantly and show a green visual highlight.
5. Click **"3. Validate 100% Match"**:
   - The equivalence report verifies all values match accurately.

---

### 2. FAQ Test Lab (`test-lab-faq.html`)
1. Start a local server in the project folder (the lab loads `scripts/faq.js`): `python3 -m http.server 8765`.
2. Open `http://127.0.0.1:8765/test-lab-faq.html`.
3. Click **Run end-to-end test**. The lab plays the three CMS pages (list / new+edit / question) with real full-page reloads, so the run's postback/resume state machine is exercised for real. It creates one list with cleaned HTML, appends only the missing question to a mapped existing list on page 2, and prints PASS/FAIL plus the database state.
4. **Reset lab** clears the mock data and the extension storage keys used by the lab.

The capture half and the build state machine also have headless suites (Node + jsdom, installed with `npm i --no-save jsdom`):

```bash
node test/faq-capture.js   # cleanHtml, Evergreen/generic detection, empty-answer skip, DevTools picker, accordion reveal, selection merge
node test/faq-lite.js      # FAQ_* lite bridge + toolbar-icon injection / popout fallback
node test/faq-e2e.js       # create, append (pager walk), stay-on-question, silent-save retry, cancel, Save→grid
```

### 3. Testing on Live Q4 CMS (e.g. `novagold2026corp.s4.q4web.com`)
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

## 📁 File Structure

```
clone-module/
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
│   ├── popout.html
│   ├── popout.css
│   └── popout.js
├── icons/                   # icon-16 / 48 / 128
├── fonts/                   # Inter / Hanken Grotesk / JetBrains Mono (self-hosted)
├── docs/redesign/           # redesign plan + PROGRESS (phase log)
├── docs/faq-clone/          # approved FAQ cloner plan (selectors, risks)
├── test/                    # headless harnesses (jsdom): faq-capture, faq-lite, faq-e2e
├── test-lab.html            # Local interactive test lab (modules)
├── test-lab-faq.html        # Local interactive test lab (FAQ cloner)
└── README.md                # Installation and usage guide
```