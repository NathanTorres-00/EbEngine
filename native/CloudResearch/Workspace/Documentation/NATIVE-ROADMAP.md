# Native roadmap: from the browser prototype to Swift / AppKit / SwiftUI / Metal

Target architecture (CLOUD_AGENT_PROMPT §21, docs/EB-Engine-3.0.md §04): Swift + AppKit shell,
SwiftUI controls, Metal viewports, a shared C++ engine core behind a versioned C interface,
Python automation, Metal Shading Language kernels. This document maps every prototype layer to
that target and orders the work. Nothing here pre-empts the Phase 7 approval milestone; the
production editor starts only after that joint decision (docs/Phase-6.7.md).

## Layer mapping

| Prototype (this folder) | Native target | Notes |
|---|---|---|
| `src/core/types.ts` project schema `eb.project` v1 | C++ `eb::Project` + JSON schema file | Keep the JSON schema as the interchange and test format; native may store binary sidecars for heavy data (heightfields, caches) referenced by hash |
| `src/core/ops.ts`, `store.ts` (ops, history, merge, rollback, jump) | C++ `eb::CommandStack` | Port op semantics exactly; the prototype tests become conformance tests through the C API |
| `src/core/commands.ts` registry | C++ command registry, exposed by `eb_command_run` / `eb_command_list` | Same ids and argument JSON so palette, shortcuts, Python and agents share one surface |
| `src/core/animation.ts` (keys, rigs, cut track) | C++ scene evaluator at rational time (`eb_rational_time`) | One immutable frame snapshot per time, shared by all views (EB-Engine-3.0 §04) |
| `src/core/deps.ts` input-hash invalidation | C++ derived-data graph + persistent cache store | Keys: schema, algorithm version, input hashes, region, time range |
| `src/core/terrain.ts`, scatter | C++ procedural world graph, GPU-evaluated where useful | The prototype's determinism tests carry over |
| `src/core/lens.ts`, `sun.ts` | C++ camera/optics and sky model | Lens definitions must match EB 2.0 (`fov = 2·atan(sensor·9/32 / focal)`) for importer parity |
| `src/core/estimate.ts` | C++ estimator fed by measured per-pass timings on the Mac | Replace the A4 fit with live measurements per project; keep the label and range |
| `src/core/serialize.ts` importer for 2.0 | `eb_project_import_eb2` | Read-only on the source; report skipped fields |
| `src/ui/app.ts` shell, docking, palette, keymap | AppKit `NSWindow` + `NSSplitViewController` per workspace, SwiftUI panels hosted with `NSHostingView`, menu bar from the command registry | Title-bar workspace switcher → `NSToolbar` with segmented control; palette → borderless `NSPanel` |
| `src/ui/panels.ts`, `workspaces.ts` | SwiftUI views bound to an observable `ProjectModel` wrapper over the C API | Panels re-render from change notifications (`eb_project_observe`) |
| `src/ui/fields.ts` (scrub, math, key diamond) | Custom SwiftUI `NumericField` with `NSEvent` drag tracking | One interaction per drag → `eb_interaction_begin/end` |
| `src/ui/viewport.ts` (Three.js) | `MTKView` driven by `eb_view_draw`; gizmos drawn by the core in an overlay pass | Picking via `eb_view_pick` (ID buffer) |
| `src/ui/overlays.ts` (guides, HUD) | Core Animation layers over the Metal view | Guides stay resolution-independent vector layers |
| Develop console (JavaScript) | Embedded Python (CPython) bound to the C API | Same `eb.run(id, args)` shape |
| localStorage autosave | `NSDocument` autosave-in-place + recovery snapshots in Application Support | Matches the 2.0 desktop recovery behaviour |

## Design tokens → native

| Token | Value | AppKit / SwiftUI |
|---|---|---|
| `--g-1` app background | `#121316` | `NSColor(named: "ebBackground")` |
| `--g-2` panel | `#17191c` | `ebPanel` |
| `--accent` | `#e9a23b` | `ebAccent`, also `NSColor.controlAccentColor` override inside the app |
| `--role-camera` / `--role-light` / `--role-material` / `--role-sim` / `--role-key` | `#59b0e3` / `#f0d27a` / `#c08ff0` / `#55cfa0` / `#e8c547` | asset catalog colours |
| `--font-ui` / `--font-mono` | SF Pro Text / SF Mono | `.system(size: 12)` / `.system(size: 11, design: .monospaced)` with `.monospacedDigit()` |
| `--row` 24 px, `--row-dense` 20 px, `--header` 26 px | — | control size `.small`, custom row heights |

## Order of work (after Phase 7 approval)

1. **Core conformance harness** — implement `eb_core.h` (see `Native/eb_core.h`) for projects,
   commands and history only; port `Tests/core.test.mjs` cases to a C++ test runner calling the
   C API. Exit: all ported tests pass on macOS and Linux CI.
2. **Evaluation + dependencies** — rational-time evaluator, cut track, rigs, derived-data graph.
   Exit: prototype animation/deps tests pass; a camera evaluated by Cinema and Render agree.
3. **App shell** — AppKit window, split views, workspace toolbar, command menu and palette
   generated from `eb_command_list`, keymap file. Exit: switching workspaces preserves selection,
   playhead and undo (same as the prototype smoke test).
4. **Metal viewport** — `MTKView` + EB Realtime path from the research renderer; picking;
   gizmos; look-through cameras with guides. Exit: 60 Hz 1080p orbit on the M1 Pro with
   presentation intervals reported (docs/EB-Engine-3.0.md §03 interactive target).
5. **World, Cinema, Light, Material, Render** in that order, each reusing the prototype's panel
   structure; Render talks to the real job system and replaces the A4 estimate with live data.
6. **Model, Simulate, Animate, Composite, Develop** with real solvers, curve editing and
   Python.

## Risks

- SwiftUI performance for dense, frequently updating inspectors: keep heavy lists (hierarchy,
  dope sheet) in AppKit (`NSOutlineView`, custom `NSView`), use SwiftUI for forms.
- Undo integration: route `NSUndoManager` to the core stack rather than mirroring it.
- JSON across the C boundary is simple but not free; batch notifications per frame and move
  hot paths (transform drags) to typed calls if profiling shows cost.
- Viewport and export must share the scene snapshot without sharing temporal history
  (independent views, docs/EB-Engine-3.0.md §04).
