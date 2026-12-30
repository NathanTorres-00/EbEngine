# Workflow walkthroughs

Each walkthrough is exercised automatically: the command-level version is
`Tests/workflow.test.mjs`, the UI-level pieces are in `Tests/ui-smoke.test.mjs`. Visual review
still needs a browser (see Screenshots/README.md).

## 1. Construct the River Valley from an empty project

1. File → New empty project. World → Start shows both templates.
2. World settings: enable *River*, set terrain *Height* and *Roughness*. (`settings.set world.*`)
3. ⌘K → “Add …” or Assets: drag *Forest patch*, *Rock field*, *Boulder* into the viewport; they
   land on the terrain hit point. Scatter honours slope limit and river clearance and re-places
   deterministically when the terrain changes.
4. Material workspace: create *Ground*, add a *Rock on slopes* layer; assign it to the terrain.
5. Dependencies tab: every derived cache shows which inputs changed; *Build all stale*.

## 2. Inspect and modify

- Click any object; the inspector shows Object, Transform, Geometry/Scatter/Light/Camera,
  Material and Simulation sections. Scrub labels or type maths; each drag is one undo step.
- History tab lists named steps; click one to jump.
- Develop → Diagnostics shows draw calls, triangles and measured frame interval; Command log
  shows every dispatched command with its arguments.

## 3. Direct

1. Cinema (⌘6) enters program view (cut track). Free view: orbit to a composition, ⌘⌥C makes a
   camera there; *+ Shot* adds a 96-frame shot after the last one.
2. Shot row: choose *Dolly*/*Crane*/*Orbit*, travel and ease; drag shot edges in the sequence to
   trim. Camera & lens: filmback, focal presets, f-stops, focus distance or focus target,
   shutter angle; optics readout gives FOV, near/far focus, hyperfocal, EV.
3. Key focal length or focus at two frames (diamond buttons) for a rack focus.
4. `C` pilots the camera; guides (thirds, golden, centre, safe, aspect masks) draw over the gate;
   monitors show every camera at the playhead with a program tally.

## 4. Light

Light (⌘7): time of day, day of year, latitude, north offset move the sun along the plotted
path; illuminance and colour temperature follow. Auto exposure meters EV100 from illuminance
(floored at EV 7 for night); turn it off for manual EV. Presets apply as one undo step; Store A/B
compares lighting states over the same cameras.

## 5. Render

Render (⌘0): pick EB Hybrid or EB Path and a preset; the estimate shows a number, a range and its
basis (historical A4 fit), plus per-shot rows and the 15-minute budget line. Preflight flags
missing cameras, overlapping shots, stale caches, odd resolutions, unsaved changes and
extrapolated sample counts. Queue the sequence or single shots; the simulated queue advances,
moves finished jobs to Export history and offers a delivery report (JSON, marked simulated).

## 6. Save, reopen, recover

⌘S downloads `<name>.ebproj.json` and stores a copy in the browser library (File menu lists it).
Changes autosave about a second after each edit; on the next launch the app offers to restore
the autosave. File → Open also accepts EB 2.0 `.ebproject` files (objects, lights, camera
bookmarks, film shots with rigs) and reports what it skipped.
