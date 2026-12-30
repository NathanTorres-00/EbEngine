# EB Engine 3.0 — creative workspace prototype (browser)

An isolated, high-fidelity browser prototype of the EB Engine 3.0 workspace: ten workspaces over
one shared project, command system, viewport and clock. It validates interface design, panel
layout, workspace switching, state management and the River Valley creative flow
(build → inspect → modify → direct → render). It is **not** the production editor and does not
touch `editor/`, `desktop/` or the Phase 7 approval milestone.

**What is real**: project model, command registry, undo/redo with merged drags, history jumps,
selection shared across workspaces, autosave and recovery, save/open (JSON file and browser
library), EB 2.0 `.ebproject` import, procedural terrain/river/scatter, picking and transform
gizmos, camera look-through and piloting, lens maths (FOV, DoF, hyperfocal, EV), cut track and
camera rigs, keys on any numeric property, sun position and exposure, shared materials with live
preview, dependency invalidation, render queue state, preflight checks.

**What is simulated** (labelled in the UI with violet `SIMULATED` badges): every rendering mode
in the viewport (WebGL raster with different quality settings), cache builds, all physics
solvers, render jobs (progress advances at ~60× their estimate, no frames are written), render
layers, colour grading (CSS approximation), GPU profiling. The render-time estimate is labelled
**estimated** and derived from the historical M1 Pro filmStayA4 export
(`native/Phase674/Speed/measurements.json`); EB Realtime estimates are **hypothesized**.

## Launch

```sh
cd native/CloudResearch/Workspace
npm install            # installs into Workspace/node_modules only (not the root package)
npm run dev            # http://127.0.0.1:5190/
npm run build          # static bundle in dist/ (open dist/index.html via any static server)
```

URL options: `?ws=cinema` opens a workspace, `?select=Boulder` selects by name, `?fresh` skips the
autosave recovery prompt. Chrome, Safari or Firefox with WebGL2.

## Test

```sh
npm test               # node --test: project model, commands, workflow, jsdom UI smoke test
npm run typecheck      # tsc --noEmit (strict, erasable TypeScript only)
npm run screenshots    # needs `npx playwright install chromium`; writes Screenshots/*.png
```

`npm test` runs 40 deterministic tests in about 4 s without a browser: the jsdom smoke test
mounts the whole shell with a stand-in renderer, visits every workspace, drives the palette,
keyboard, hierarchy, inspector scrubbing and playback, and checks that a camera made in Cinema
appears in World and a material edit reaches every assigned object. It does not check pixels.
`native/CloudResearch/Tests/run-all.sh` also runs it.

## Try the River Valley flow

1. **World** (⌘1): select *Conifer Forest*, raise *Count* or the terrain *Height*; watch scatter
   re-place and the Dependencies tab mark caches stale. Drag a *Boulder* from Assets into the view.
2. **Cinema** (⌘6): the viewport shows the cut track (program). Pick a shot in the shot list,
   change its move (dolly/crane/orbit), lens and aperture; press `C` with a camera selected to
   pilot it (drag to look, right-drag to truck, wheel to dolly). Toggle guides on the right.
3. **Light** (⌘7): drag *Time of day*; try the presets; switch auto exposure off to see EV.
4. **Material** (⌘3): edit *Wet Stone*; the boulder and bank rocks update together.
5. **Render** (⌘0): choose Hybrid/Path and a preset, read the estimate and its basis, fix
   preflight warnings, queue the sequence, download a delivery report when it finishes.

Press ⌘K for the command palette; every action is a registered command. The Develop console
exposes the same registry: `eb.run('object.add', {kind:'mesh', primitive:'torus'})`.

## Keyboard

See [Interactions/KEYMAP.md](Interactions/KEYMAP.md). Highlights: ⌘1…⌘0 workspaces, Q/W/E/R
tools, F frame, H hide, ⌘D duplicate, ⌘G group, ⌫ delete, I key transform, C look through,
⇧C program view, ⌘⌥C camera from view, Space play, J/K/L, ←/→ step, Tab panels, \` full viewport.

## Layout

| Folder | Contents |
|---|---|
| `src/core/` | DOM-free project model, ops, store, commands, serialization, lens, sun, terrain, animation, dependencies, estimate |
| `src/ui/` | Shell (`app.ts`), panels, workspaces, viewport (Three.js), overlays, fields, icons |
| `src/styles/app.css` | Component styles; tokens in `DesignSystem/tokens.css` |
| `Research/` | Creative-application study and EB 2.0 editor audit |
| `DesignSystem/` | Direction study, tokens, typography, colour, spacing, iconography, components |
| `Architecture/` | Workspace architecture proposal |
| `Components/`, `Interactions/` | Component inventory and interaction/keymap spec |
| `Native/` | Draft versioned C interface `eb_core.h` (compiles; not implemented) |
| `Documentation/` | Native migration roadmap, workflow walkthroughs |
| `Tests/` | node --test suites and the screenshot script |
| `Screenshots/` | Empty: no browser was available in the build environment (see its README) |

## Round two

- **Render estimate** (`src/core/estimate.ts`, label estimated): per-sample slope 20.67 ms/spp from
  the historical lupine sweep (`native/Phase6731/Evidence/Film3-Lupine*.json`), frames-weighted
  per-shot base from the eight A4 shots, fixed per-job/per-shot/per-frame costs that do not scale
  with resolution, hypothesized pixel shares for GPU work (bracketed in the range), and a
  leave-one-shot-out check (14.9% frames-weighted, worst −19%/+58%) shown in the panel with a
  warning that scene content does not change the estimate. `node Tools/estimate-evidence.mjs`
  writes `Evidence/lab-estimate-loso-001`.
- **CPU preview renderer** (`src/core/cpu-render.ts`): real low-resolution frames of the project
  on the CPU (Node and browser). Render workspace → *CPU preview frames* renders the current frame
  or every Nth frame of each shot, labels each frame's time *measured* (this machine's CPU), and
  downloads PNG/ZIP. `node Tools/render-frames.mjs --help`-style options are in the file header;
  `--evidence <id>` writes a measured evidence record with a contact sheet.
- The River Valley template's cameras were recomposed from the terrain: the round-one cameras faced
  valley walls and the Valley-reveal crane went below the ground (found by the CPU renderer).
  Preflight now warns when a camera is below the terrain.
- `Tests/creative-milestone.test.mjs`: construct → inspect → modify → direct a shot → render frames
  to `out/milestone/` (the brief's first creative milestone, end to end in Node).
