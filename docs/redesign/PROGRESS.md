# Implementation Progress

**Series:** `0.13.x` (DevDock redesign). One `0.0.1` bump per completed phase.
**Plan:** `docs/redesign/` (`README` + `01-format-decision` … `08-selective-injection-and-dry-run`).
**Branch:** `feat/dev-dock-0.13` (branched from `design/sidepanel-redesign`).

## Phase tracker

| Phase | Version | Status | Notes |
|-------|---------|--------|-------|
| 0. Spike | `0.13.0` | **done** | Dock mounts, toggles, reserves space, drives module copy/paste |
| 1. Shell | `0.13.1` | backlog | Tab strip, 3 columns, lanes, run console, status bar, resize |
| 2. Modules | `0.13.2` | backlog | clipboard + history + presets + selective injection + export |
| 3. Page | `0.13.3` | backlog | props + modules crawl/provision + Dry run |
| 4. People | `0.13.4` | backlog | person + department + ZIP |
| 5. Branding | `0.13.5` | backlog | panels + skipped-field review |
| 6. Bulk Inactivate | `0.13.6` | backlog | scope + scan + inactivate |
| 7. Retire the FAB | `0.13.7` | backlog | dock becomes the only surface |
| 8. Pop-out + Library + polish | `0.13.8` | backlog | pop-out page, a11y/dark QA |
| 9. Audit | `0.13.9` | backlog | restore points, timeline, diff, integrity |

Commit hashes are in `git log`; each phase is one commit with a matching version bump.

---

## Phase 0 - `0.13.0` - Spike (done)

**Goal:** prove the content-script dock mounts, toggles, reserves bottom space, and drives
one existing engine handler (module copy/paste) without touching the engine.

**Delivered**
- `scripts/dock.css` - Obsidian Vibrant tokens + dock shell styles, all scoped under
  `.cola-dock`; hides the legacy FAB while the dock is active (`.cola-dock-on`).
- `scripts/dock.js` - content-script controller. Boots after `content.js` in the same
  isolated world and reuses `window.Q4Cloner` (`extractData` / `injectData` /
  `saveToHistory`). Mounts the dock; collapse/expand (persisted); drag-resize (persisted);
  reserves bottom space on the detected scroll root (occlusion mitigation); context
  detection; module copy/paste.
- `manifest.json` - registers `scripts/dock.js` + `scripts/dock.css` as content scripts;
  version -> `0.13.0`.
- `package.json` - version -> `0.13.0`.
- `docs/redesign/PROGRESS.md` - this log.

**Feature flag:** `q4_shell === 'popup'` disables the dock; `q4_dock_enabled === false`
disables it. Default: dock on.
**New storage:** `q4_dock_state = { collapsed, height, tab }` (`q4_theme` reused).

**Untouched:** every engine, every message name, every storage key, the MAIN-world bridge,
run ownership (`ownerTabId` / `tabToken`).

**Verified:** `node --check`; headless harness with a stubbed extension environment renders
with zero console errors; the copy/paste buttons call the existing handler.

**Notes:** the popup still works (removed only in Phase 7). The FAB is hidden while the dock
is on, which is reversible via the flag.

