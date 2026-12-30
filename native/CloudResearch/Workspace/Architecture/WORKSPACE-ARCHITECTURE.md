# EB Engine 3.0 workspace architecture (proposal, validated by the browser prototype)

Status: prototype. Everything below exists in `src/` unless marked *planned*. Engine rendering,
simulation solvers and Metal profiling are *simulated* in the browser and labelled so in the UI.

## 1. One document, many views

```
                    ┌──────────────── Project document (eb.project v1) ────────────────┐
                    │ objects{id→SceneObject} · order[] · materials{} · world · light   │
                    │ cinema{shots, activeCamera, guides} · animation{tracks} · simulate │
                    │ composite · render{settings, queue, history} · meta · nextId       │
                    └──────────────▲───────────────────────────────▲────────────────────┘
                                   │ reversible ops (set / splice)  │ read
   ┌──────────────┐  dispatch(id,args)  ┌───────────────┐   events   ├───────────────┬────────────┐
   │ UI controls  ├────────────────────►│ Store         ├───────────►│ Viewport      │ Panels     │
   │ shortcuts    │                     │  registry     │            │ (Three.js)    │ (10 work-  │
   │ palette      │                     │  history      │            └───────────────┘  spaces)   │
   │ console/agent│                     │  session      │──autosave──► localStorage / file        │
   └──────────────┘                     └───────────────┘
```

- **Project** (`src/core/types.ts`): plain JSON with stable string ids. Objects carry optional
  components (`mesh`, `camera` lens, `light`, `scatter`, `sim`); materials are shared assets
  referenced by id; cameras are objects, shots reference camera ids; tracks reference object ids
  and property paths. Hierarchy = `parent` + the global `order` list.
- **Session** (`Store.session`): selection, playhead frame, playing, current workspace, the
  camera the viewport looks through, current tool. Shared by every workspace, not saved.
- **Commands** (`src/core/commands.ts`): ~30 registered commands (`object.add`,
  `object.transform`, `material.set`, `shot.set`, `key.set`, `settings.set`, `render.enqueue`,
  …). A command receives a transaction (`tx.set`, `tx.splice`, `tx.push`, `tx.newId`) and every
  change is recorded as an op with its previous value. The inverse of a command is its ops
  inverted in reverse order, so undo restores the document byte-for-byte (tested).
- **History**: named entries (`label`, `command`, `args`, `ops`); continuous edits inside
  `beginInteraction/endInteraction` with the same merge key collapse into one entry (gizmo drags,
  slider scrubs, timeline trims). `jumpTo(seq)` drives the history panel. Operational state
  (render queue progress, cache build status) uses `undoable: false` commands: saved, logged, not
  undoable — like a render queue in Resolve.
- **Failure safety**: a command that throws rolls back its partial ops before the error surfaces.
- **Serialization** (`src/core/serialize.ts`): versioned JSON with full referential validation
  (parents, cycles, materials, shot cameras, track targets), a migration hook, and a read-only
  importer for EB 2.0 `.ebproject` files (objects, lights, camera bookmarks, film shots with
  rigs and end keys; skipped fields are listed in `meta.template`).
- **Autosave/recovery**: debounced write to localStorage after each change; at start the app
  offers to restore the newer autosave. Explicit save writes a `.ebproj.json` file and a copy in
  the browser project library.

## 2. Derived data and dependencies

`src/core/deps.ts` declares derived-data nodes (terrain heightfield, river channel, scatter
placement, water cache, wind cache, lighting probes). Each node hashes exactly its inputs plus
its dependencies' hashes; a cache is valid only while its stored hash matches. Editing terrain
therefore marks river, scatter, water, wind and probes stale; editing wind marks only the wind
and water caches stale (tested). The prototype simulates the build time; the invalidation logic
is the design intended for the native core (docs/EB-Engine-3.0.md §04 "Persistent reuse").

## 3. Evaluation at a time

`src/core/animation.ts` evaluates any object at a fractional frame (tracks applied to property
paths), the cut track (`shotAt`), and camera rigs (dolly, crane, orbit with ease) the same way
EB 2.0 `engine/cinema.js` does. The viewport, camera monitors, HUD and render queue all call the
same functions, so Cinema, Animate and Render never disagree about where a camera is.

## 4. Workspaces = layouts over shared panels

`src/ui/workspaces.ts` defines each workspace as left/right/bottom panel lists, default sizes,
optional tabbing and an `onEnter` hook (Cinema enters program view). Panels are functions of the
store; they re-render on matching store events, batched per animation frame and deferred while
an interaction is in progress. Layout sizes and collapsed state persist per workspace.

| Workspace | Left | Right | Bottom | Real in the prototype | Simulated / planned |
|---|---|---|---|---|---|
| World | Scene, Assets | World settings ⇄ Inspector | Timeline, Dependencies, History | Procedural terrain, river, water level, weather fog, scatter with slope/river constraints, drag-and-drop assets, dependency invalidation | Sculpting, erosion sim, biome painting, streaming |
| Model | Scene, Assets | Inspector, Model | Timeline, History | Primitives, transforms, snapping, noise/subdivision modifiers, geometry counts | Vertex/edge/face editing, booleans, UVs, retopology |
| Material | Materials, Scene | Material editor | Node graph, Timeline | Shared PBR materials, layers with masks, live preview ball, compatibility warnings, assignment | Node authoring, texture inspection |
| Simulate | Scene | Simulation ⇄ Inspector | Dependencies, Timeline | Per-object sim components, cache state + invalidation, range coupling | All solvers |
| Animate | Scene | Inspector | Dope sheet & curves, Timeline | Keys on any numeric property, interpolation, curve view, motion presets, key navigation | IK/FK, rigs, mocap, audio |
| Cinema | Shot list, Camera monitors | Camera & lens, Guides | Sequence | Cameras as objects, filmback/focal/aperture/focus/shutter with keys, DoF/FOV/EV readouts, shot list with rigs, cut track, program view, piloting, composition guides, monitors, timecode | DoF/motion blur in the preview, audio |
| Light | Scene, Presets | Light ⇄ Inspector | Timeline | Sun from time/day/latitude, illuminance, CCT, sun path diagram, auto/manual EV, A/B states, artificial lights | GI, probes, HDRI |
| Composite | Render layers | Grade | Timeline | Grade parameters stored in project, before/after split, vignette, grain preview | Linear compositing, LUTs, passes |
| Develop | Scene, Command log | Diagnostics | Console, History | Script console over the command registry, command log, measured browser frame/draw stats, scene graph diagnostics | Python, GPU/Metal profiling |
| Render | Render selection | Settings, Estimate, Preflight | Queue, Export history | Mode/preset/resolution/spp, viewport-independent settings, historical-data estimate with range, preflight checks, persistent queue, delivery report JSON | Actual rendering (queue progress simulated) |

## 5. Render modes

`render.viewportMode` and `render.mode` are independent fields (viewport quality never changes
export quality, CLOUD_AGENT_PROMPT §19). In the browser all three viewport modes are WebGL raster
with different pixel ratio and shadow filtering; the UI labels them simulated. The final mode
drives the estimate and every queued job.

## 6. Estimates

`src/core/estimate.ts` fits wall ms per 4K frame = 319.5 + 17.46 × spp to the eight shots of the
historical filmStayA4 export (M1 Pro), adds 11.5 s setup/finish, scales by pixel count and
reports a range that includes the residual and the 17% spread between the three identical-build
runs. It reproduces A4 to 0.8% (tested) and labels itself *estimated*; Realtime returns a
*hypothesized* number because nothing has been measured.

## 7. Boundaries for the native port

The `src/core` folder is DOM-free and Three-free and is exercised by `node --test`. It is the
reference behaviour for the C++ core described in Documentation/NATIVE-ROADMAP.md; the UI folder
maps to AppKit/SwiftUI views; the viewport maps to an MTKView fed by the shared scene evaluator.
