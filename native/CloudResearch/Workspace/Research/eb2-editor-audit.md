# Audit of the EB Engine 2.0 editor

Read-only review of `editor/`, `desktop/`, `native/Lab/`, `engine/cinema.js`, README.md,
docs/EB-Engine-3.0.md and docs/Phase-6.7.md at the revision this branch started from.
Nothing in those folders was changed.

## What exists

| Area | 2.0 implementation | Notes |
|---|---|---|
| Shell | `editor/shell.html`, `studio.css`: top bar (project menu, undo/redo, Edit/Explore/Render tabs, Agent, Search ⌘K, Save), left outliner, right inspector, bottom dock (Assets, Materials, Timeline, Profiler, Console) | Three-column CSS grid with resizable sides (`--l`, `--r`); mint accent `#a5e1c1` on `#1c1e21` panes |
| Scene model | `editor/model.js`: flat `items` array of objects with numeric ids, `parent`, `kind` (Box…Model, Point/Spot/Area lights, Sculpt/Scatter brush layers), transform triples and material scalars on the object | Material is a property bag on each object, not a shared asset |
| Project file | `.ebproject` version 1: `scene.items`, embedded base64 `assets`, camera `bookmarks` (8-number pose) | Validation in `validate()`; assets embedded, large files cost memory |
| Undo | `studio.js` `snapshot()` clones the whole scene + selection; `commit(before)` compares JSON strings and records a transaction | Correct but O(scene) per edit; no command names, no coalescing of drags, no inspection |
| Commands | ⌘K search over controls and actions; EB Agent (⌘J) proposes registered edits, previews and applies with one undo | Good seed of a command registry, but controls and actions are found by label, not by id |
| World | `editor/world.js`: transforms with W/E/R gizmos, Paint layers (scatter, raise/lower/flatten/smooth) on the Valley terrain | README: sculpting leaves water depth, planting and baked light stale (no dependency tracking) |
| Cinema | `editor/cinema.js` + `engine/cinema.js`: physical lens (sensor mm, focal mm, f-stop, focus m, shutter °, roll, colour timing), shots with keys, rigs Free/Dolly/Crane/Orbit, curves, guides overlay, 24/25/30/60 fps export | Film state lives outside the scene model (`film` object) and is saved separately into the project |
| Render | Export PNG/MP4 via WebCodecs; desktop render queue that is session-only; benchmark harness | Queue not persisted; no time estimate |
| Desktop | Electron (`desktop/main.cjs`) with native menus, recovery snapshot every 5 s, asset cache, Blender/VDB conversion subprocesses, Swift Foundation Models agent helper | Recovery skips agent previews and active exports |
| Render Lab | `native/Lab/*.swift`: SwiftUI + Metal lab window with wipe against a reference, pass selector, sample count, path preview | The first native UI in the repo: proves AppKit/SwiftUI hosting of a Metal surface |

## What works well and is carried forward

- Dark, restrained chrome with one accent; resizable side panels; Tab hides panels.
- ⌘K search and an agent that proposes edits as a previewable, single-undo transaction.
- Physical lens vocabulary and units, 16:9 gate convention (`fov = 2·atan(sensor·9/32 / mm)`),
  rig types and keyed shots. The prototype keeps these definitions so a 2.0 film can be imported.
- Project validation on open and portable files.

## What 3.0 must fix

1. **Several sources of truth.** Scene items, film/shots, Valley settings and render settings
   live in different objects with different save paths (README: "Valley settings and dropped
   clouds are session-only"). 3.0: one versioned project document; every workspace reads it.
2. **Undo by whole-scene snapshot.** Replace with named commands that record their inverse,
   coalesce continuous drags, and can be listed (history panel) and replayed by scripts.
3. **No dependency tracking.** Terrain edits leave water, planting and lighting stale. 3.0 keeps
   explicit derived-data nodes with valid/stale state (World dependency inspector, Simulate cache).
4. **Materials on objects.** Make materials shared assets referenced by id so a material edit
   updates every assigned object (CLOUD_AGENT_PROMPT §18).
5. **Cameras outside the scene.** Cameras become scene objects with a lens component; shots refer
   to camera ids; a camera created in Cinema appears in World's hierarchy.
6. **Session-only queues and estimates missing.** Persist the render queue in the project and
   show an estimate with its basis and label.
7. **Mode tabs mixed with tasks.** Edit/Explore/Render mixes interaction modes with tasks; 3.0
   separates workspaces (tasks) from the viewport navigation mode and from the render mode
   (Realtime/Hybrid/Path).

## Phase boundary

The prototype stays inside `native/CloudResearch/Workspace/`. It does not modify the 2.0 editor
and does not pre-empt the Phase 7 approval milestone for production editor integration
(docs/Phase-6.7.md: "No automatic transition to Phase 7"; docs/EB-Engine-3.0.md gate 7).
