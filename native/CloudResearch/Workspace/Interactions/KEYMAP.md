# Interaction specification and keymap

Shortcuts are handled in `src/ui/app.ts` (`onKey`) and listed in the command palette; ⌘ is Ctrl
on non-Mac keyboards. Keys are ignored while a text field, number field or menu has focus.

| Keys | Action | Command / handler |
|---|---|---|
| ⌘K | Command palette (commands, workspaces, objects) | `app.palette` |
| ⌘Z / ⇧⌘Z (⌘Y) | Undo / redo | `app.undo` / `app.redo` |
| ⌘S / ⌘O | Save file / open file | `app.save` / `app.open` |
| ⌘1 … ⌘0 | World, Model, Material, Simulate, Animate, Cinema, Light, Composite, Develop, Render | `app.ws.*` |
| Q / W / E / R | Select / move / rotate / scale tool | session `tool` |
| Ctrl (hold) | Snap: 0.5 m, 15°, 0.1 scale | `Viewport.setSnapping` |
| F | Frame selection (or the whole scene) | `app.frameSel` |
| H | Toggle visibility | `object.toggleVisible` |
| ⌘D / ⌘G | Duplicate / group | `object.duplicate` / `object.group` |
| ⌫ / Delete | Delete selection (and dependent shots/tracks) | `object.delete` |
| I | Key position + rotation at the playhead | `key.transform` |
| C | Look through the selected camera (again to exit) | `app.lookSelected` |
| ⇧C | Program view: follow the cut track | `app.lookProgram` |
| ⌘⌥C | New camera from the current free view | `camera.add` |
| Space | Play / pause | `app.play` |
| J / K / L | Step back / stop / play | transport |
| ← / → (⇧ ×10) | Previous / next frame | `App.setFrame` |
| Home / End | Sequence start / end | `app.toStart` / `app.toEnd` |
| Tab | Toggle side panels | `app.panels` |
| \` | Full viewport | `app.fullscreen` |
| Esc | Close palette, else clear selection | — |

## Pointer interactions

| Where | Gesture | Result |
|---|---|---|
| Viewport (free view) | left-drag / right-drag / wheel | orbit / pan / zoom (OrbitControls) |
| Viewport | click, ⇧/⌘-click | select, toggle selection (terrain is a fallback behind nearer hits) |
| Viewport gizmo | drag a handle | transform; one undo step per drag |
| Viewport (looking through a camera) | left-drag / right-drag / wheel | look (pan/tilt) / truck-pedestal / dolly the camera object; one undo step per gesture |
| Viewport | drop from Assets | add primitive, light, camera or scatter at the terrain hit point |
| Hierarchy | click, ⇧/⌘-click, double-click | select, toggle, rename |
| Hierarchy | drag a row onto another | reparent (onto a group: into it; else beside it) |
| Number field label | drag horizontally (⇧ ×10, ⌥ ×0.1) | scrub; one undo step |
| Number field | type `2*3+1`, ↑/↓ | arithmetic entry, step |
| Key diamond | click | key this property at the playhead (filled = key on this frame) |
| Timeline | click/drag ruler | scrub the shared clock |
| Timeline | drag a shot edge | trim in/out; one undo step |
| Timeline | click a shot | select its camera |
| Splitters | drag / double-click | resize / collapse a dock (saved per workspace) |
| Composite split | drag the amber divider | ungraded left / graded right |
| Node graph | drag a node | arrange (UI state only) |

## Feedback rules

- Every edit updates the viewport and all visible panels from the same store event; panels
  re-render at most once per animation frame and never during an active drag.
- Errors from commands appear as a red toast and leave the project unchanged (rollback).
- Simulated, estimated and hypothesized values are badged where they appear.
