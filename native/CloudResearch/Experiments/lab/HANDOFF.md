# Lab / Workspace agent — handoff (2026-12-30)

Scope: CLOUD_AGENT_PROMPT §11 (research lab + dashboard) and §15–23 (EB Engine 3.0 creative
workspace prototype). No git state was changed; the lead commits. Nothing outside
`native/CloudResearch/{Lab,Dashboard,Tests,Workspace,MacValidation/stages/lab,Evidence/lab-*,Experiments/lab}` was written.

## What exists

### Part A — research lab
- `Lab/metrics.py` (numpy + Pillow): PSNR, MSE/RMSE, linear relative error and relMSE, max error
  with (y, x, channel), percentiles, histograms, Gaussian SSIM (per channel, mean, Rec.709 luma),
  difference heatmaps, temporal flicker (relative to a reference sequence), per-frame sequence
  metrics with worst-frame detection, PNG (8/16-bit) and PFM readers/writers, sRGB transfer.
  `film_metrics()` reproduces `native/Phase674/Speed/report.py` motion(): ffmpeg `psnr`/`ssim`
  stats files, PSNR from mean `mse_avg`, SSIM "All" mean/min/argmin; tagged
  `convention: ffmpeg-yuv420-film` and never mixed with linear metrics. EXR not supported (no new
  deps; convert to PFM). CLI: `compare`, `film`.
- `Lab/metrics.hpp`: same PSNR/MSE/max-error definitions for C++ prototypes (tested against Python).
- `Lab/evidence.py`: validator for EVIDENCE.md (fields, types, labels, owners, id/folder, dates,
  hardware keys, image existence/size), scaffold, baseline registry (`Lab/baselines.json`, holds
  `a4-film-historical`), comparison with per-metric rules and regression detection, reports with
  run/baseline/host hardware and git revision. It refuses to rank results whose label or
  hardware differ (exit 3).
- `Lab/seed_historical.py` → `Evidence/lab-hist-*` (8 records, label **historical**, quoted from
  measurements.json with the ADVISOR-1 caveats in notes). `Lab/selfcheck.py` →
  `Evidence/lab-metrics-selfcheck-001` (label **measured**, Linux CPU).
- `Tests/run-all.sh`: discovers Python test dirs (unittest, or plain scripts when no TestCase),
  `run-tests.sh`/`test.sh`/`tests/run.sh`, npm `test` scripts, and the evidence validator, across
  every agent's folder without editing them; `--quick`, `--filter`, `--json`. Own suites:
  `test_metrics.py`, `test_metrics_hpp.py`, `test_evidence.py`, `test_dashboard.py`, `test_run_all.py`.
- `Dashboard/`: `build.py` → `data.js`; static `index.html` (no dependencies, works from file://):
  owner/label filters, label badges, validation errors, detail view with command/hardware/revision,
  quality-vs-performance scatter (any two metrics; mixed labels/hardware flagged), image
  comparison (wipe, side by side, difference heatmap with gain; precomputed heatmaps fall back for
  file://), historical tables (films, per-shot, stills, pilots, sunset) badged historical.
  Image pairs are detected from `<stem>-reference/-candidate` names or a `reference` image with
  same-stem siblings (finds 7 pairs in perf/realism evidence today). `fixtures/` holds one
  synthetic pair labelled *fixture*.
- `MacValidation/stages/lab/`: `20-lab-tests.sh` (level 2), `35-workspace-screenshots.sh`
  (level 3, needs npm + Playwright), `70-film-convention.sh` (level 7: checks that film_metrics
  reproduces A4's decoded PSNR 52.2634 / SSIM 0.9974236 / min 0.976104 @ 479 on the real masters).

### Part B — workspace prototype (`Workspace/`, own package.json and lockfile)
- Research (`Research/creative-applications.md`, `Research/eb2-editor-audit.md`), design system
  (`DesignSystem/DESIGN-SYSTEM.md` with four directions, `tokens.css`), architecture
  (`Architecture/WORKSPACE-ARCHITECTURE.md`), component inventory, keymap/interaction spec,
  workflows, native roadmap (`Documentation/NATIVE-ROADMAP.md`) and a draft versioned C interface
  (`Native/eb_core.h`, compiles as C99/C++17, not implemented).
- `src/core/` (DOM-free): project schema `eb.project` v1, reversible ops, store with command
  registry (30 commands), undo/redo, merged interactions, history jump, rollback on error,
  selection/session, autosave + recovery, validation + migration hook, EB 2.0 `.ebproject`
  importer, lens/DoF/EV/timecode, sun position + illuminance, procedural terrain/river/scatter,
  keys/rigs/cut track evaluation, input-hash dependency graph, render estimate from A4.
- `src/ui/`: shell with ten workspaces, resizable/collapsible docks saved per workspace, tabbed
  panels that follow the selection, command palette, keymap, Three.js viewport (River Valley,
  picking, gizmos with one-step undo, snapping, look-through + camera piloting, program view,
  composition guides, HUD, measured frame stats, camera monitors), and the World, Model,
  Material, Simulate, Animate, Cinema, Light, Composite, Develop and Render panels. Simulated
  parts carry violet SIMULATED badges.

## Measured vs other labels
- **measured (cloud)**: `lab-metrics-selfcheck-001` — film_metrics PSNR equals a numpy recompute
  within 2e-5 dB on a synthetic CRF 35 clip; compare_images on 512×288 RGB: 130.2 ms median
  (129.0–130.9, 7 runs, `taskset -c 3`). Browser frame stats in the Develop workspace are measured
  in whichever browser runs the app.
- **historical**: everything in `lab-hist-*` and the dashboard history tables (M1 Pro).
- **estimated**: Render workspace estimate = least-squares fit of the eight A4 shots
  (319.5 ms + 17.46 ms/spp per 4K frame, residual 90 ms) + 11.5 s setup/finish, scaled linearly by
  pixels; reproduces A4 within 0.8%; range includes the residual and the 17% run spread.
- **hypothesized**: EB Realtime estimate (60 Hz target, nothing measured); material
  compatibility rules.
- **simulated**: viewport render modes, cache builds, solvers, render queue progress, grading.

## What failed / was not possible
- **Screenshots**: `npx playwright install --with-deps chromium` (tried once, from Workspace/)
  failed: downloads go to `PLAYWRIGHT_DOWNLOAD_HOST=http://127.0.0.1:1` (connection refused),
  `/opt/pw-browsers` is empty, and no Chrome/Chromium/Firefox exists on the machine. No
  screenshots were taken or fabricated; the visual design was therefore **not reviewed from
  rendered pixels**. The UI is verified structurally by the jsdom smoke test (all workspaces
  mount, interactions wire through the store) with a stand-in renderer; layout, spacing and
  WebGL output still need eyes on a real browser.
- EXR reading (would need a new dependency).

## Commands
```sh
python3 -m unittest discover -s native/CloudResearch/Tests -t native/CloudResearch/Tests   # lab suites
native/CloudResearch/Tests/run-all.sh [--quick] [--json out.json]                          # everything (~2.5 min, Sampling is slowest)
python3 native/CloudResearch/Lab/evidence.py validate
python3 native/CloudResearch/Lab/seed_historical.py --check
taskset -c 3 python3 native/CloudResearch/Lab/selfcheck.py
python3 native/CloudResearch/Dashboard/build.py   # then open Dashboard/index.html
cd native/CloudResearch/Workspace && npm install && npm test && npm run typecheck && npm run build && npm run dev
```
Results at handoff: run-all 11/11 suites pass; Workspace `npm test` 40/40; `tsc` clean; `vite build` OK.

## For the lead
- Commit `Dashboard/data.js` after rebuilding it (it is generated); `Dashboard/out/` and
  `Workspace/node_modules`, `Workspace/dist` are ignored. `Workspace/package-lock.json` is the
  workspace's own lockfile (the root package.json/lockfile are untouched).
- Other agents can register baselines with `Lab/evidence.py baseline add`, which writes
  `Lab/baselines.json` (lab-owned file).

## Next steps
1. On the Mac (or any machine with a browser): `MacValidation/stages/lab/35-workspace-screenshots.sh`,
   then review the 18 PNGs and iterate on spacing/contrast; keep committed PNGs < 400 KB.
2. Run `70-film-convention.sh` on the Mac to confirm film_metrics against the real A4 masters.
3. Replace the A4-fit estimate with live per-pass timings once a native EB Hybrid exists.
4. Lab: add a parameter-sweep runner that drives an experiment over a grid and writes one
   evidence record per point (the validator, baselines and dashboard scatter are ready for it).
5. Workspace: node-graph authoring, component-level modelling, a real progressive accumulation
   mode for the browser "Path" preview, audio lane in Cinema.
