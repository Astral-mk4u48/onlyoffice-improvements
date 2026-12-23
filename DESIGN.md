# DESIGN.md - OnlyOffice Enhancements

## Visual Direction: Drafting Paper & Blueprint Ink

An editorial, tactile office workbench grounded in drafting-paper neutrals and blueprint navy ink. The working sheet stays crisp and unobstructed while formatting controls, collaboration sync, and export tools sit in tight 1px-ruled rails around the perimeter.

## Color Tokens

| Role | Token | OKLCH | Hex Fallback | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Page Canvas | `--color-canvas` | `oklch(97.2% 0.004 245)` | `#F6F7F8` | Outer workbench surface behind the paper sheet |
| Elevated Sheet | `--color-surface` | `oklch(100% 0 0)` | `#FFFFFF` | Document page, grid cells, slide canvas, dialogs |
| Subtle Surface | `--color-surface-subtle` | `oklch(95.4% 0.005 246)` | `#EEF1F4` | Toolbar active toggles, table headers, hover fills |
| Primary Ink | `--color-ink` | `oklch(21% 0.018 258)` | `#111827` | Headings, body prose, cell values, primary icons |
| Muted Ink | `--color-ink-muted` | `oklch(44.5% 0.016 255)` | `#4B5563` | Supporting labels, metadata, inactive controls |
| Structural Border | `--color-border` | `oklch(91.5% 0.007 248)` | `#E2E6EA` | 1px hairlines across chrome, tables, and sheets |
| Blueprint Accent | `--color-accent` | `oklch(41.5% 0.095 246)` | `#0F4C81` | Primary CTA (Export PDF), active focus ring, selected tabs |
| Accent Tint | `--color-accent-soft` | `oklch(94.8% 0.018 246)` | `#EBF2F8` | Selected tab wash, active cell highlight, room sync tint |
| Synced Status | `--color-success` | `oklch(44% 0.11 150)` | `#166534` | Live sync status and export confirmation |
| Error Status | `--color-danger` | `oklch(48% 0.16 25)` | `#B91C1C` | Formula errors and validation messages |

## Typography

- **UI & Document Sans**: `Plus Jakarta Sans` (400, 500, 600, 700). Used for application chrome, document headings, prose, and presentation slides.
- **Technical Monospace**: `JetBrains Mono` (400, 500, 600). Used strictly for spreadsheet formulas, cell coordinates, keyboard shortcut keycaps, Markdown/XML inspection, and revision hashes.
- **Hierarchy**: Built through weight (`600`/`700` vs `400`) and ink contrast (`#111827` vs `#4B5563`) rather than oversized display jumps in chrome. Body prose line length stays within 55 to 75 characters.

## Layout Concept

Left-aligned full-viewport (`min-h-[100svh]`) office workspace with a single 56px top bar (brand mark, format mode switcher, document title, Collaborate button, Export PDF button, shortcut trigger), a compact 1px-ruled formatting bar, the primary elevated document sheet front and center, and an on-demand right-hand Collaboration & Export drawer.

## Memorable Principle

A single crisp white drafting sheet centered inside a restrained cool-slate workspace, where every toolbar control directly manipulates the active Document, Spreadsheet, or Presentation and exports valid PDF and OOXML artifacts.

## Spacing, Radii & Motion Guardrails

- Strict 4px/8px spacing scale (`4, 8, 12, 16, 24, 32px`), at most 3 spacing tiers per view.
- Concentric corner radii: outer workspace cards `12px`, inner controls `8px`, compact badges/keycaps `4px`.
- Crisp `1px` borders everywhere; layered surface-tinted shadows reserved only for modals, dropdowns, and elevated sheets.
- Interactive buttons enforce `min-h-[40px]` tap targets and `whitespace-nowrap`.
- Transitions run `150ms` to `200ms` with `ease-out`, triggered strictly by user actions, and honor `prefers-reduced-motion`.
