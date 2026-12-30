# EB Engine 3.0 design system — "Graphite / Sodium"

The tokens live in [tokens.css](tokens.css); components are implemented in
`src/styles/app.css` and `src/ui/`. Icons are drawn in `src/ui/icons.ts`.

## Directions explored

| Direction | Idea | Kept / rejected |
|---|---|---|
| A. **Graphite / Sodium** | Neutral graphite chrome that recedes behind the image; one warm accent borrowed from sodium-vapour set lights and tally lamps for selection and the active tool; role colours identify data types (camera, light, material, simulation, keys). | **Selected.** The image stays the most saturated thing on screen; colour on chrome always means something. |
| B. Paper Light | Light, warm-grey UI like a print studio, black type, accent ink blue. | Rejected for the main app: a bright frame changes perceived exposure of the render and tires the eye in grading. Kept as a future option for documentation surfaces. |
| C. Signal Mint (2.0 lineage) | Continue the 2.0 mint `#a5e1c1` on `#1c1e21`. | Rejected: mint reads as "OK/success", collides with status colour; low contrast against foliage-heavy River Valley imagery. |
| D. Glass panels | Translucent vibrancy panels over the viewport. | Rejected for docked panels (busy over foliage, costs GPU); allowed only for transient HUDs (gizmo numeric entry, palette) with an opaque fallback. |

## Principles

1. **The viewport is the product.** Chrome uses the quietest colours; the viewport has the
   deepest surround (`--g-0`) so the image reads as the brightest, most saturated region.
2. **Colour has a job.** Amber = "you are acting on this" (selection, active tool, focus ring).
   Role colours = "this is a camera / light / material / simulation / key". Status colours only
   for state and always with an icon or word. No decorative gradients.
3. **Dense but calm.** 24 px rows, 20 px list rows, 11–12 px type, hairline separators instead of
   boxes. No cards: grouping is done with headers, spacing and alignment.
4. **Numbers are first-class.** Tabular monospace figures, units shown dimmed after the value,
   scrubbable labels, math in fields, keyframe diamond beside animatable values.
5. **Honest state.** Anything simulated, estimated or not connected to the engine carries a
   violet `SIMULATED` / `ESTIMATED` badge in place, not only in documentation.

## Typography

| Token | Size / line | Use |
|---|---|---|
| `--fs-title` | 13 / 16, 600 | Window title, workspace name |
| `--fs-body` | 12 / 16, 400 | Values, list rows, body |
| `--fs-small` | 11 / 14, 500, +0.02em | Field labels, panel headers (sentence case, not all caps) |
| `--fs-micro` | 10 / 12, 600, +0.06em | Badges, units, ruler numbers, timecode subscripts |
| `--font-mono` | 11–12 | Every number, timecode, ids |

System font stack (SF Pro on macOS) so the prototype previews native metrics; numerals use
`font-variant-numeric: tabular-nums`.

## Colour

Neutrals `--g-0` … `--g-7` step in roughly equal perceived lightness; text `--t-1` on `--g-2`
is 14.75:1, `--t-2` 7.90:1, `--t-3` 4.06:1 (only for units and hints, never for values; computed with the WCAG 2 formula).
Accent `#e9a23b` on `--g-2` is 8.13:1; role colours are 5.2–10.5:1 (playhead lowest). Role colours are separated in hue by ≥ 40° and checked
so that no two are told apart by red/green alone: each role also has its own glyph (camera = frustum glyph, light = sun
glyph, key = diamond, sim = wave), never colour alone.

## Spacing and sizing

4 px grid. Control rows 24 px, list rows 20 px, panel headers 26 px, title bar 38 px (room for
macOS traffic lights), status bar 22 px, splitters 5 px hit area with a 1 px visible line,
radius 4 px for controls and 3 px for chips. Minimum panel width 220 px; inspector default 300 px.

## Iconography

16 px grid, 1.5 px strokes, square caps, no fills except state (filled diamond = key on this
frame). Glyphs are original geometric drawings in `src/ui/icons.ts`: workspace icons
(World = contour lines, Model = cube edge, Material = split sphere, Simulate = wave, Animate =
curve with key, Cinema = frustum, Light = sun, Composite = stacked layers, Develop = brackets,
Render = aperture), tools (select, move, rotate, scale), object kinds and transport.

## Components

| Component | Behaviour |
|---|---|
| Title bar | Project name + dirty dot, workspace switcher (segmented, ⌘1…⌘0), viewport/final render-mode chips, palette button |
| Splitter | Drag to resize, double-click to collapse/restore, sizes saved per workspace layout |
| Panel | 26 px header with title, optional tabs, actions on the right; body scrolls; no card borders |
| Tree row | Disclosure, kind glyph in its role colour, name (double-click rename), visibility and lock toggles on hover; drag to reparent |
| Numeric field | Label scrubs on drag (Shift ×10, Alt ×0.1), accepts math (`2*3+1`), Enter commits, Esc reverts, unit suffix dimmed, optional key diamond |
| Slider row | Label, track, numeric field; one undo step per drag |
| Segmented control | 2–5 options, amber underline for the active option |
| Chip / badge | `SIMULATED`, `ESTIMATED`, `HISTORICAL`, `HYPOTHESIZED` in violet / amber / blue / grey outlines |
| Command palette | ⌘K; fuzzy search over every registered command and workspace; shows shortcut and category; Enter runs |
| Timeline | Ruler with timecode, shot lane (camera cuts), key lanes for the selection, playhead in `--playhead`, J/K/L, Space, I/O |
| HUD | Translucent compact readout in the viewport (transform values, lens, stats); opaque fallback |
| Toast | Bottom-centre status line, 2.4 s, also written to the Develop console |

## Accessibility

Focus ring 2 px amber with 1 px dark offset on every focusable control; full keyboard reach of
the workspace switcher, palette, tree and fields; `prefers-reduced-motion` disables transitions;
status never by colour alone; minimum hit target 20 × 20 px in dense lists (24 px elsewhere).
