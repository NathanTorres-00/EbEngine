# Component inventory

Reusable interface components and where they live. All take data from, and write through, the
shared store (no component keeps its own copy of project data).

| Component | Code | Notes |
|---|---|---|
| Title bar + workspace switcher | `src/ui/app.ts` `buildTitlebar`, `renderTitle` | Project name with dirty dot, File menu, undo/redo, ten workspace tabs, viewport/final render-mode chips, palette button |
| Dock column with stacked or tabbed panels | `App.mountColumn`, `App.mountPanel` | Per-workspace panel lists; tabbed columns follow the selection (inspector ⇄ settings) |
| Splitter | `App.splitter` | Drag to resize, double-click to collapse; sizes persisted |
| Command palette | `App.openPalette` | Fuzzy search over UI actions, registry commands, add-object entries and objects |
| Popup menu | `popupMenu` in `app.ts` | File and Add menus |
| Section (collapsible) | `fields.ts` `section` | Role-coloured titles for camera/light/material/simulation sections |
| Number field | `fields.ts` `numberField` | Scrub label, math entry, unit, optional slider, key diamond |
| Vector field | `vec3Field` | X/Y/Z with axis colours |
| Select, toggle, colour, text, readout | `fields.ts` | Native controls styled to tokens |
| Segmented control | `segmented` | Modes and presets |
| Badge | `badge` | SIMULATED / ESTIMATED / HISTORICAL / HYPOTHESIZED / MEASURED |
| Tree (hierarchy) | `panels.ts` `hierarchy` | Filter, disclosure, kind glyphs, lock/visibility toggles, drag to reparent |
| Asset tiles | `panels.ts` `assets` | Drag into viewport or click to add |
| Timeline | `panels.ts` `timeline` | Canvas ruler with timecode, shot lane (cut track), key lane, playhead, transport |
| Dope sheet + curve view | `workspaces.ts` `dopeSheet` | Key lanes, Alt-click delete, interpolation, presets |
| Shot list | `workspaces.ts` `shotList` | Expandable shot rows with camera, in/out, move, ease, travel |
| Camera monitors | `workspaces.ts` `monitors` | Thumbnails per camera with program tally |
| Sun path diagram | `workspaces.ts` `sunDiagram` | Polar elevation/azimuth plot |
| Material preview + node view | `materialPreview`, `nodeGraph` | Live preview sphere; generated node graph |
| Estimate card | `workspaces.ts` `estimate` | Big number, range, budget bar, basis, per-shot table |
| Viewport overlays | `src/ui/overlays.ts` | Tool strip, view switcher, HUD, stats, composition guides, grade preview, before/after split |
| Toasts and status bar | `dom.ts` `toast`, `App.updateStatus` | Selection, timecode, history depth, autosave, prototype badge |
