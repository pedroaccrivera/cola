# 03 - Visual System

The redesign keeps the **Obsidian Utility** identity (deep-violet brand, tonal dark mode,
Hanken Grotesk / Inter / JetBrains Mono). It retunes type, shape and iconography for a
taller, wider, longer-lived surface, and it removes the visual debt the popup accumulated.

Design read and dials are in `README.md` (VARIANCE 3 / MOTION 3 / DENSITY 8).

---

## 1. What changes, and why

| Token family | Now | Proposal | Why |
|--------------|-----|----------|-----|
| Base body size | 12px | **13px** | A panel is not a 380px popup. More canvas means more legibility. |
| Label size | 10px caps | **11px caps** | 10px caps at 0.05em is below comfortable for a panel. |
| Corner radius | mixed 2/4/6/8px | **one scale: 6 / 10 / pill** | Shape consistency lock. Mixed radii read as unfinished. |
| Icons | emoji (`📋 📥 🎨 📄 ⚠`) | **Phosphor, one family** | Emoji render inconsistently across OS/Chrome and read as placeholder. |
| Motion | ad-hoc | **tokenized, feedback-only** | Runs are long; motion must inform, and must honor reduced-motion. |
| Accent | violet, plus success green, warning amber | **kept, locked** | One accent; semantic green/amber/red only for state. |
| Tonal dark surfaces | adjacent tones low contrast | **separated** | Panel has more area; layering must read. |

Inter is **retained** as the body face deliberately: it is part of the established
Obsidian Utility identity and this is an evolution, not a rebrand. Hanken Grotesk stays the
display face; JetBrains Mono stays the data face.

---

## 2. Typography

Self-hosted faces in `/fonts` (already present). No `<link>` to Google Fonts.

| Role | Family | Size / line | Weight | Notes |
|------|--------|-------------|--------|-------|
| Display / brand | Hanken Grotesk | 18 / 24 | 600 | Panel title, overlay titles |
| Section headline | Hanken Grotesk | 15 / 20 | 600 | Workspace section headers |
| Body | Inter | 13 / 20 | 400 | Default. Cap measure at 65ch |
| Body small | Inter | 12 / 18 | 400 | Secondary rows |
| Label caps | Inter | 11 / 14 | 700, `+0.06em` | Eyebrow-style labels, status keys |
| Data / mono | JetBrains Mono | 12 / 16 | 400 | IDs, counts, values, trace lines |

Rules:
- **Numbers use mono** wherever they are data (counts, progress, property values). This is
  the DENSITY 8 signature.
- **Data values are monospaced chips** (as the skipped-field tooltip already does), not
  plain italic text.
- No all-caps for anything longer than a short label.
- `text-wrap: balance` on headlines; `pretty` on body.

---

## 3. Color

Keep the existing token names in `DESIGN.md`; the panel adds a small set of **semantic
status tokens** so state color is used identically everywhere.

### 3.1 Accent lock

- **Violet** (`--color-primary`) is the only brand accent. Used for: primary actions,
  active workspace, focus ring, links.
- **Green** (`--success`) = positive/paste/done. **Amber** (`--warning`) = skipped/needs
  attention. **Red** (`--color-error`) = destructive/error. These are states, never decor.

### 3.2 New semantic status tokens

```css
/* Status (aliases over existing success/warning/error) */
--status-info:        var(--color-primary);
--status-positive:    var(--success);
--status-attention:   var(--warning);
--status-danger:      var(--color-error);

/* Lane / run surface tints (light) */
--lane-module:   color-mix(in srgb, var(--color-primary) 8%, transparent);
--lane-page:     color-mix(in srgb, var(--success) 10%, transparent);
--lane-person:   color-mix(in srgb, var(--warning) 12%, transparent);
--lane-branding: color-mix(in srgb, var(--color-primary) 8%, transparent);
```

### 3.3 Dark-mode tonal separation

Deepen the darkest step and lift the card step so adjacent surfaces read:

```css
[data-theme="dark"] {
  --color-surface-container-lowest: #0b0a0d; /* panel backdrop, unchanged */
  --color-surface-container:        #1c1a21; /* was #211f26, lowered for separation */
  --color-surface-container-high:   #2b2831; /* rows hover */
  --color-surface-container-highest:#36333d; /* chips, separators */
  --color-outline-variant:          #4a4650;
}
```

### 3.4 Contrast guardrails (WCAG AA)

- Body text ≥ 4.5:1 on its surface; large text ≥ 3:1.
- `--color-on-surface-variant` must be checked against both `container` and
  `container-high` in light mode (the current `#49454f` is safe; do not lighten it).
- **Button contrast**: no light-on-light. Primary = violet bg + white text. Success =
  green bg + white text (light) / near-black text (dark, per `--on-success`).
- **Computed vs declared**: `--success` ends up green-on-white text in several places;
  audit each against its actual background, not against a token assumption.

---

## 4. Shape lock

One documented rule set, applied everywhere:

| Role | Radius | Token |
|------|--------|-------|
| Controls (buttons, inputs, chips-in-form) | **6px** | `--radius` |
| Surfaces (cards, panels, popovers, run console) | **10px** | `--radius-lg` |
| Status pills / badges / avatars | **full** | `--radius-pill` |

No 2px corners, no 8px cards next to 4px buttons. The rule is written in one place and
referenced by every component.

---

## 5. Iconography

- **One family: Phosphor.** For the vanilla panel, use `@phosphor-icons/web` (font or
  inline SVG) or a curated local subset. For any React surface, `@phosphor-icons/react`.
- **Standard weight**: Regular for inline/body icons, Fill for active/selected states.
  A single `--icon-size` scale: 14 / 16 / 20 / 24px.
- **No emoji in the UI.** Replace the current toolbar emoji explicitly:

| Now | Replace with (Phosphor) |
|-----|-------------------------|
| `📋` Copy module | `copy` |
| `📥` Paste module | `clipboard` / `arrow-down-to-line` |
| `🎨` Branding | `palette` |
| `📄` Page | `file-text` |
| `⚠` skipped | `warning` |
| `🗑️` clear/delete | `trash` |
| `📌` tab pin | `push-pin` |
| run engines | `spinner-gap`, `pause`, `play`, `x` |

- **Do not hand-roll decorative SVGs.** The one exception already in the codebase is the
  Cola logo mark, which is brand, not iconography.

---

## 6. Motion

`MOTION_INTENSITY: 3` - feedback only.

```css
--dur-fast: 120ms;
--dur:      180ms;
--ease:     cubic-bezier(0.16, 1, 0.3, 1);
```

Motivated uses (each justifiable in one sentence):
- **State transition**: workspace switch cross-fade (180ms) - tells the user the context changed.
- **Feedback**: button `:active` `translateY(1px)` - acknowledges the press.
- **Feedback**: run-console progress bar width - shows real progress.
- **Feedback**: toast slide-in - announces completion off-screen.

Forbidden:
- Decorative loops, parallax, perpetual shimmer on static content.
- `window.addEventListener("scroll")` anywhere.
- Animating layout properties; only `transform`/`opacity` (plus progress width, which is
  a bounded, linear indicator).

Reduced motion:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
}
```

Progress under reduced motion becomes a **stepped** bar with a numeric `4/7`, never a
smooth animation.

---

## 7. Elevation

- **Dark**: tonal layering only (`lowest` backdrop, `container` cards, `high` hover),
  no drop shadows on surfaces. This is already the Obsidian Utility rule; keep it.
- **Light**: hairline `1px var(--color-outline-variant)` on surfaces; a single soft
  shadow (`--elevation-2`) only for popovers, menus and the run console when it floats.
- Shadows are tinted toward the background hue, not pure black.

---

## 8. Density and spacing

4px base unit. Panel-appropriate rhythm:

| Use | Value |
|-----|-------|
| Panel edge padding | 16px |
| Section gap | 20px |
| Row padding | 8px 10px |
| Control height | 32px (default), 36px (primary deck) |
| Min hit target | 32px (panel is pointer-first; 40px on the dock) |
| Long-list max height | 240px with internal scroll |

Rails and rows use hairline separators, not card-in-card nesting. Cards appear only where
elevation communicates real grouping (the run console, the clipboard lanes).

---

## 9. Accessibility

- **Focus**: one visible `:focus-visible` ring (`2px --color-primary`, offset 2px) on every
  interactive element, including rows and rail items.
- **ARIA**: the run console is an `aria-live="polite"` region; progress uses
  `role="progressbar"` with `aria-valuenow/min/max`; status pills carry `role="status"`.
- **Keyboard**: full tab order; `Esc` closes popovers; the command deck is reachable with
  a single shortcut; skip-to-workspace is not needed at this size but the rail is a
  `role="tablist"`.
- **Semantics over color**: skipped/error states carry an icon and text, not color alone.
- **Zoom**: the panel must survive 200% zoom without horizontal scroll at 320px width.
