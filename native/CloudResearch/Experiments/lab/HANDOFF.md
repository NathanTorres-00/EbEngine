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

---

# Round two (2026-12-30)

No git state changed; only lab-owned paths were written (Lab/, Dashboard/, Tests/, Workspace/,
MacValidation/stages/lab/, Evidence/lab-*, Experiments/lab/). No browser was downloaded or
installed and no stand-in renderer was used for screenshots; pixel review of the UI stays with Mac
stage 35. The CPU renderer below produces project frames, not UI screenshots.

## 1. Render estimate fix (ADVISOR-2) — `Workspace/src/core/estimate.ts`, label **estimated**
- Per-sample slope **20.667 ms/spp** = least squares over the historical lupine clips
  (`native/Phase6731/Evidence/Film3-Lupine32/32B/44.json`: 22/32/32/44 spp; confirmed, and a test
  re-reads those files). Per-frame base **265.2 ms** = frames-weighted mean of the eight A4 shots'
  (GPU ms/frame − slope × spp) from `Evidence/perf-model-001/model.json` (test checks the embed).
- Fixed, never pixel-scaled: setup + finish + first-shot AS/probe build (21.9 s per job), shot
  transitions (0.14 s), CPU–GPU gap (5.46 ms/frame). Only GPU work scales with pixels, by
  **hypothesized** shares (per-sample 0.8 [0.5–1.0], base 0.5 [0.2–1.0]); the range spans them.
- Leave-one-shot-out: **14.9 %** frames-weighted error, worst −19.5 % (Canopy/Forest) and **+58 %
  (Flight)**. Round-one fit: 34.9 %, and −154 % when lupine is held out (its slope came from one
  shot). In-sample A4 reproduction is exact by construction and is not claimed as accuracy.
- Render panel shows the LOO error and a warning that scene content does not change the estimate;
  the high end includes the 17.4 % A1/A3/A4 run spread. Evidence: `lab-estimate-loso-001`
  (`node native/CloudResearch/Workspace/Tools/estimate-evidence.mjs [--check]`).
- Caveat: the slope is lupine content; other shots bound theirs at up to ~65 ms/spp, so spp
  increases on non-lupine shots may be underestimated (stated in the UI).

## 2. Real CPU frames + creative milestone — `Workspace/src/core/cpu-render.ts`
- Deterministic TypeScript ray tracer (Node and browser): heightfield march (≥257 samples), BVH
  over analytic primitives for meshes and scatter, thin-lens DoF, sun shadow, one sky-visibility
  ray, water Fresnel reflection + depth attenuation, fog, viewport exposure, ACES, Composite grade;
  dependency-free PNG and ZIP writers. Not EB Engine; times are this machine's CPU.
- Render workspace: **CPU preview frames** panel (current frame or every Nth frame of each shot,
  row-chunked, MEASURED badge per frame, PNG/ZIP download); preflight warns when a camera is
  below the terrain. `Workspace/Tools/render-frames.mjs` writes PNGs + manifest to `Workspace/out/`.
- **Finding:** the round-one River Valley template cameras faced valley walls 0.5–8 m away and the
  Valley-reveal crane went underground (frames ~40–95). Nobody saw it because no pixels were
  reviewed. The template is recomposed from `riverCenter`/`heightAt`; a regression test checks every
  frame. The viewport (three.js) inherits the fix; it still needs a look on the Mac.
- Evidence `lab-workspace-cpu-render-001` (**measured, cloud CPU**, `taskset -c 3`, 9 frames × 5
  runs, 320×180, 4 spp): median 4.0 s/frame (2.7–4.4 s), contact sheet 120 KB.
- `Workspace/Tests/creative-milestone.test.mjs`: empty project → terrain/river/forest/boulder →
  inspect → modify → camera + dolly shot + focal keys + focus target → 4 frames rendered to
  `Workspace/out/milestone/` with a measured-time manifest; checks motion and that the boulder is
  in frame. Also `Tests/render.test.mjs` (7) and a UI smoke test for the panel. npm test 49/49.

## 3. Sweep runner + budgeted optimizer — `Lab/sweep.py`, `Lab/sweeps/lupine-pattern-spp.json`
- Drives `Sampling/out/lupine_v2` unmodified (CLI from its header), one record per point, summary
  with Pareto front and best-under-budget, linear cost-model pruning, repeats (median cost), binary
  SHA-256 per invocation, `cli_mismatch` / `output_format_changed` points kept and reported.
- Demo (**measured**, cloud CPU, 5 runs, 64-spp reference): 12/12 points ok; best under 1.5 s =
  engine@8 (31.21 dB, 1.21 s). At equal spp the patterns cost the same and quality gaps under
  ~1 dB are inside the reference's noise (halves 34.9 dB) — a runner demonstration, not a
  sampling result. No CLI or binary change happened during the run (perf rebuilt it at 05:03, before).

## 4. Regression tracking — `Lab/regress.py`, `Lab/regress-thresholds.json`, `Lab/history.jsonl`
- `Tests/run-all.sh --regress` appends an entry (revision, hardware fingerprint, suites, probes,
  tracked evidence) and checks it against the previous entry on the same hardware. Two entries so
  far (cloud, hw `d607aeff29f0`): 15/15 suites; probes CPU render 96×54 ≈ 132–135 ms, metrics
  compare 256×144 ≈ 19.7–19.9 ms (measured). Mac stage `25-regress-history.sh` adds Mac entries.
- Dashboard: regression history table and per-metric sparkline.

## 5. Temporal tools — `Lab/metrics.py`, `Lab/temporal_demo.py`
- `flicker_map`, `ghosting_map` (history-retention alpha), `sequence_report` (worst PSNR/SSIM/
  flicker/ghost frames, heatmaps), `metrics.py sequence` CLI; synthetic tests in `Tests/test_temporal.py`.
- Evidence `lab-temporal-demo-001` (**measured**): CPU-rendered orbit frames, 1 spp vs naive 0.7
  moving average vs 16-spp reference: flicker 0.059 → 0.024, ghost alpha −0.01 → 0.60, PSNR
  26.7 → 29.7 dB. The ghost map is noisy because the 16-spp reference is noisy.
- Dashboard sequence viewer: scrubber, play, wipe, side by side, flicker/ghost heatmaps, per-frame
  PSNR strip with worst frames (checked in jsdom, no script errors; not pixel-reviewed).

## 6. `Dashboard/data.js` rebuilt: 43 records, 0 invalid, 22 pairs, 1 sequence, 2 history entries.

## Commands
```sh
cd native/CloudResearch/Workspace && npm test && npm run typecheck && npm run build
node native/CloudResearch/Workspace/Tools/render-frames.mjs --width 320 --height 180 --spp 4 --step 48 [--repeat 5 --evidence lab-workspace-cpu-render-001]
node native/CloudResearch/Workspace/Tools/estimate-evidence.mjs [--check]
python3 native/CloudResearch/Lab/sweep.py run native/CloudResearch/Lab/sweeps/lupine-pattern-spp.json --budget 1.5 --no-prune
taskset -c 3 python3 native/CloudResearch/Lab/temporal_demo.py
native/CloudResearch/Tests/run-all.sh --regress
python3 native/CloudResearch/Dashboard/build.py
```

## For the lead / next agent
- Commit `Lab/history.jsonl` (append-only; never rewrite it) and the rebuilt `Dashboard/data.js`.
- `Workspace/Tests/core.test.mjs` reads `Evidence/perf-model-001/model.json` and the Phase6731
  lupine JSON; if perf changes the A4 decomposition, update `A4` in estimate.ts and rerun
  `estimate-evidence.mjs`.
- Mac: run stage 35 (screenshots: the recomposed template cameras and the new CPU preview panel
  need eyes), stage 25 (first Mac history entry), stage 70.
- Next: reprojection-based temporal accumulation in the CPU renderer to give the ghost metric a
  real candidate; a 2048-spp reference sweep via `sweep.py` once perf's v2 study lands; shot
  composition of "Along the river" is still dominated by the near bank.
