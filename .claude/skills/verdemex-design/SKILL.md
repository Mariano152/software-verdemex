---
name: verdemex-design
description: Verdemex Fleet OS design system and frontend-design principles. Use for ANY UI work in frontend/ — restyling pages, new components, layout, mobile, colors, typography, icons, motion.
---

# Verdemex design system

The audience is operations staff on desktops and drivers and sellers on phones, so the copy is in Spanish (with correct accents).
Aim for a calm, precise, "eco-operational" look: confident and modern, data-dense where it helps,
never generic or templated. Every screen should read as part of one system.

## Principles (frontend-design)
- **Hierarchy first.** Each screen has one primary action and one focal number or table. Make secondary information quieter
  (`--color-text-light`, smaller size) instead of adding more boxes.
- **Restraint with color.** Green stays the brand. Use the accent lime `#97d700` sparingly for highlights and charts.
  Status colors are only for status.
- **Rhythm.** Use the 4px spacing scale (`--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64). Align everything to it.
- **Depth.** Use the existing soft green shadows. Cards get `--radius-md`, controls `--radius-sm`.
- **Motion.** Use 150–250ms ease-out on hover/press and modal entry. Always respect `prefers-reduced-motion`.
- **Icons.** Use `react-icons` (already installed: prefer `Lu*` Lucide or `Fi*`). Don't use emojis as UI icons.
  Decorative icons get `aria-hidden="true"`. Icon-only buttons get an `aria-label`.
- **Polish.** Empty states have an icon, a sentence and an action. Show skeletons while loading instead of a lone spinner.
  Long tables have sticky headers. Numbers use `font-variant-numeric: tabular-nums` and `es-MX` formatting.

## Tokens (`frontend/src/index.css :root`). Always use variables; never hard-code new colors.
| Token | Value | Use |
|---|---|---|
| `--color-primary` | `#43b02a` | Brand fills, accents, charts, large decorative shapes only. **Fails AA for text (2.8:1).** |
| `--color-primary-strong` | `#2b7a1e` | Text links, primary button background, focus ring (5.4:1 on white) |
| `--color-primary-dark` | `#1a4d26` | Headings, sidebar |
| `--color-accent` | `#97d700` | Highlights on dark green only |
| `--color-text` / `--color-text-light` | `#203126` / `#5d6b5c` | Body / secondary text |
| `--color-warning-text` | `#b45309` | Warning text (`#d97706` is for fills/icons only) |
| `--color-danger` | `#c24132` | Errors and destructive actions |
| `--focus-ring` | `0 0 0 3px rgba(43,176,42,.45)` plus a 2px `--color-primary-strong` outline | Every focusable element |

Typography: system UI stack `system-ui, 'Segoe UI', Roboto, sans-serif` (no web-font download).
Type scale uses `clamp()`: h1 `clamp(1.5rem, 1.2rem + 1.2vw, 2rem)`, body 1rem/1.6, small 0.875rem.

## Layout and responsiveness (mobile-first)
- Base CSS targets about 360px. Enhance with `@media (min-width: 640px | 1024px | 1280px)`.
  Don't add new `max-width` queries.
- Don't force a desktop viewport. `index.html` uses `width=device-width, initial-scale=1`.
- On `<1024px` the sidebar becomes an off-canvas drawer (hamburger button, overlay, Esc closes it, focus returns to the button).
  On `≥1024px` it is the collapsible sidebar.
- On small screens, tables either scroll horizontally inside a wrapper (`overflow-x:auto`, with a visible scroll hint)
  or turn into cards.
- Touch targets are at least 44×44px. Form inputs are at least 16px so iOS doesn't zoom.
- **Desktop must keep looking at least as good as today.** Refine it; don't redesign the information architecture.

## Accessibility (WCAG 2.2 AA)
- Text contrast is at least 4.5:1, and 3:1 for large text and UI borders. Check with a quick contrast script
  when you introduce a color pair.
- Use `:focus-visible` styles everywhere. Never use `outline:none` without a replacement.
- Modals: `role="dialog"`, `aria-modal`, `aria-labelledby`, focus moves in and is trapped, Esc closes, and focus returns to the opener.
- Every input has a `<label>`. Errors are linked with `aria-describedby`. Status messages use `role="status"`/`alert`.
- Add a skip link to `#main-content`. There is one `<h1>` per page and headings don't skip levels.

## Don'ts
- Don't use `alert()`, `confirm()` or `prompt()`. Use `NotificationModal` / `useConfirmDialog`.
- Don't add new UI or CSS frameworks, CSS-in-JS, or web fonts without the owner's approval.
- Don't lose any data a page already shows, or any action it already offers.
