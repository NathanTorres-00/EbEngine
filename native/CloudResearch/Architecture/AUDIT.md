# Architecture audit · Study C / StayCA film pipeline

Perf agent, 2026-12-30. Source reading of `native/Phase6731` (Lab, Metal, Core,
Tools), `native/Phase674` and `native/Phase674/Speed`, plus the committed
evidence. No Metal code was compiled or run. Numbers carry the labels of
[README.md](../README.md#result-labels): **historical** (M1 Pro record),
**measured** (this cloud), **estimated**, **projected**, **hypothesized**.
The quantitative model is in [PERFORMANCE-MODEL.md](PERFORMANCE-MODEL.md);
the ranked plan in [ROADMAP.md](ROADMAP.md).

## 1. Summary

1. **The film is a multi-pass accumulation rasterizer.** Every spatial sample
   re-rasterizes and fully re-shades the whole frustum-culled scene at
   3840×2160 and runs a full-screen resolve (water, sky, screen-space
   occlusion). Lupine does this 44 times per frame over 4.59 M triangles with a
   projected depth complexity of 24.6 (measured, cloud geometry stats).
   Per-sample work is **≈ 682 s of the 803 s GPU span (85%)** (estimated).
   Per-frame work (indirect light, reflection, shadow refresh, flux, grade)
   is ≈ 121 s. Fixed costs (setup, finish, shot transitions, CPU–GPU gaps)
   total ≈ 31 s.
2. **Lupine is 212 s (25.4%) of A4** (historical). Its frame is
   ≈ 129 ms + 20.7 ms × spp (historical-derived fit over four film-mode clips).
3. **Isolated stills overweight indirect light by up to 8×.** Each still starts
   a cold light history and runs eight rounds of four rays per cell
   (`Lab/Transport.swift:178`), while the film runs one round (three times the
   rays only for cells whose reprojection fails). This explains why Packed1
   (−36% on stills) and Bound1 (−30%) vanished in pilots: both optimize
   indirect traversal. `profile.json` shares must be corrected before use.
4. **A4 is not 30.9% faster than Release E; it equals it.** Release E masters
   took 835.0–843.7 s (historical, three films, 1.0% range). A4 took 833.9 s
   with more content. Of the 372.9 s saved against the single Study C run,
   ≈ 54.7 s is CPU–GPU overlap from the resident worker (historical-derived),
   at most ≈ 64 s is GPU work removed by SwiftCA (estimated upper bound) and
   the remaining ≈ 245 s is **not explained by recorded still deltas; load/power
   is likely but unverified** (estimated residual; the bound itself rests on
   SwiftCA's nine-still gain against a single stale 12.777 s run). The per-frame
   CPU gap did fall 43.4 → 5.5 ms, which *is* a code change (resident worker).
   Stronger evidence that the single Study C film ran under worse conditions:
   Release E's three masters have a GPU span of 533–539 ms/frame against Study
   C's 772 ms/frame (−31%), while paired alternating stills on AC power put
   Study C only 1.7–1.8% slower than Release E (historical;
   Evidence/perf-model-historical-001).
5. **Repeatability is the dominant uncertainty.** The same StayCA build
   measured 833.9 / 925.9 / 978.6 s (17.4% range, historical). Release E's
   three controlled masters spread 1.0%. Any optimization under ~5% is
   invisible without an A-B-B-A protocol (MacValidation/README.md §4).
6. **The thin-lens sample pattern is degenerate.** Pixel jitter and lens
   position come from the same index (`Renderer.swift:586-601`): jitter x and
   lens radius are both monotone in j, and jitter y equals one minus the lens
   angle over 2π. On the CPU lupine fixture this pattern stops converging
   (44 → 88 spp gains 0.8 dB). **Corrected in round two (ADVISOR-2):** the
   one-expression fix (R2 jitter, `engine-r2`, `EB_PATTERN=r2`) does *not*
   beat engine-44 at 32 spp (v1: tone-mapped PSNR 36.97 vs 37.94 dB, max
   0.711 vs 0.660). The variant that did is the multi-line `prog` pattern
   (Halton jitter + progressive lens radius and angle + a radical-inverse
   helper; `variants.py pattern`, `EB_PATTERN=halton`), and in v1 only on four
   metrics: SSIM was not computed. v2 (Evidence/perf-sampling-lupine-002,
   three scene seeds, SSIM for every variant) finds prog-32 better on linear
   RMSE and max error in all seeds but **worse on SSIM in all three** (0.9400
   vs 0.9445 mean); prog first beats engine-44 on all five metrics in all
   seeds at **40 spp**. The supported projection is therefore ≈ 15.9 s
   (4 samples × 20.67 ms × 192 frames, projected), not 47.6–67.5 s; v1's
   47.6 s rested on one fixture, one seed, one frame and four metrics.
   Isolated variants show the gain needs both changes: Halton jitter with the
   engine lens, or R2 jitter with the progressive lens, need 64 spp to beat
   engine-44 everywhere (ROADMAP #1, re-ranked).
7. **Most "fresh" indirect cells are not disoccluded.** On a foliage fixture
   with the film's camera motions, 51–88% of the cells that receive 3× rays
   were visible in the previous frame (river-like 51%, forest-like 58%,
   lupine-like 88%; Evidence/perf-disocclusion-001; round one wrote 47–88% in
   error).
8. **Geometry is large, non-indexed and fully re-processed per sample.**
   9,669,620 static triangles in a 928 MB 32-byte-per-vertex triangle soup,
   no back-face culling, frustum culling only (`EB_CULL=1`), one draw per
   pass. 17–42% of in-frustum triangles are smaller than one 4K pixel, so
   2×2 quad over-shading is substantial (measured counts; cost requires
   Apple Silicon).

## 2. System overview

```mermaid
flowchart LR
  subgraph Delivery["deliver.py (Speed)"]
    J[job.py: water solve or verified clone<br/>setup 7.6 s] --> W[persistent worker<br/>eblab sequence]
    W -->|shot i| F[film&#40;&#41; per shot<br/>own ffmpeg + checkpoint]
    F --> M[ffmpeg concat -c copy<br/>+ h264_metadata<br/>finish 3.8 s]
  end
  subgraph Init["Renderer.init (once per film)"]
    S[Core/Scene.cpp makeScene<br/>9.67 M tris, 928 MB] --> B[MTLBuffer shared]
    B --> SH[4096² sun shadow map bake]
    B --> P[pipeline compile<br/>makeLibrary source, fast math]
    B --> V[Visibility.boundMesh<br/>302 k clusters of 96 verts]
    B -.first render.-> AS[Transport: static BLAS build<br/>+ 40×12×44 irradiance probes]
  end
  W --> Init
  F -->|frame j| R[Renderer.render]
  R --> FS[FilmSink 2 shared slots<br/>writer thread]
  FS --> E[ffmpeg swscale BGRA→YUV420<br/>h264_videotoolbox 130 Mb/s]
```

Source: `Phase674/Speed/deliver.py`, `resident.py`, `worker.swift`,
`sequence.py`; `Phase6731/Lab/Film.swift`, `FilmSink.swift`, `Renderer.swift`,
`Transport.swift`, `Visibility.swift`; `Phase6731/Tools/job.py`.

### Per-frame frame graph (`Lab/FrameGraph.swift`, `Renderer.render`)

```mermaid
flowchart TD
  CPU[CPU: copy 786 KB flow slice into shared texture<br/>swap prepared animation buffer] --> SKY[skyHarmonics if sun moved]
  SKY --> FLUX[poolPhotons + poolFilter<br/>EB_FLUX=2]
  FLUX --> VIS[selectClusters + scan + gather<br/>main and mirror lists]
  VIS --> IND[valleyPaths + gatherValley<br/>320×180 cells, 1 round steady / 8 cold]
  IND --> FIL[filterValley 9×9 bilateral]
  FIL --> REF[reflection: full mirrored raster<br/>sample 0, and spp/2 on River/Dive]
  REF --> LOOP
  subgraph LOOP["for each spatial sample i < spp"]
    G[geometry: jittered + thin-lens camera<br/>raster all clusters + living mesh<br/>valleyOpaque / valleyShade → color rgba16F]
    G --> RS[water/resolve: full-screen<br/>sky, AO taps, river, bubbles<br/>blend into sum rgba16F]
  end
  LOOP --> GR[finish: AgX grade + invalid-value count → bgra8]
  GR --> RB[blit to leased FilmSink slot]
  RB --> WAIT[waitUntilCompleted on last buffer<br/>then prepareNext animation on CPU]
```

Command buffers are cut every two samples (`QueuePolicy`, `EB_BATCH=2`) with
up to three in flight (`EB_PENDING=3`), but **frames do not overlap**:
`render()` retires every buffer before returning (`Renderer.swift:499`,
`:367-372`), and the next frame's CPU work (flow upload, encoding) starts
only then. A4 shows a 5.47 ms mean gap per frame (563.06 ms wall vs 557.59 ms
GPU span, historical), 7.9 s over the film.

## 3. Subsystems

### 3.1 Scene construction and geometry

- `Core/Scene.cpp` `makeScene(level=12)` → `alpine()` generates terrain,
  scanned bank boulders (`stone-body.bin` with 1–3 levels of subdivision and
  displacement from `rock_01.raw`), 4,900 stones, grass, ferns, conifers
  ("spire", 150 whorls mid-distance), ash trees from `ash-*.bin` assets, flowers
  and litter. Study C adds `EB_BOTANY/EB_SCAN/EB_SETTLE/EB_VEIL/EB_LENS`.
- Output is a **non-indexed triangle list**, `struct Vertex {float4 pos,
  normal}` with material ID in `pos.w` and tint in `normal.w`. Measured with
  the shim (Evidence/perf-geometry-stats-001): 9,669,620 triangles,
  928,236,576 bytes; by material: needles (id 5) 4.56 M, terrain 1.96 M,
  broad leaves (7) 1.14 M, grass (6) 0.88 M, rock 0.45 M, bark 0.36 M.
- The shim reproduces the Mac counts exactly only with FMA contraction
  (`-mfma -ffp-contract=on`); without it 489 near-degenerate triangles are
  dropped differently by `tri()`'s `isfinite` test. Any cross-platform scene
  digest must pin contraction.
- Geometry stays resident: one shared `MTLBuffer` (`Renderer.init`), the CPU
  copy is released (`releaseScene`). The resident worker keeps it across all
  eight shots (StayCA); the original job relaunched the app per shot
  (`Tools/job.py`), rebuilding scene, AS and pipelines eight times.
- Animated geometry (`Core/Life.h` `life(frame, stage, route)`): waterfall
  sheets, spray, bubbles, fish, birds, insects; 127 k–168 k triangles per frame
  (measured). Built on the CPU each frame; StayCA builds frame N+1 into a spare
  buffer after committing frame N (`prepareNext`, `Renderer.swift:202`).
- Wind sway is applied **only in the vertex shader** (`River.metal`
  `attributes()`, STAGE ≥ 7, ids 3–10.5, up to 3.4 cm). The shadow caster,
  the acceleration structure and the indirect rays all see unswayed foliage.

### 3.2 Visibility and culling

- `Visibility.swift` + `Visibility.metal`: 302,176 clusters of 96 vertices
  (32 triangles) with bounding spheres, frustum test per frame for the main
  and mirrored view, compaction by scan, one indirect draw. Occlusion
  (`EB_CULL=2`, a 256×144 depth cover) exists but is not used in the film.
- The cluster test uses the **centre camera**. Thin-lens samples shift the eye
  by up to 9 mm and shear the projection (`Renderer.swift:594-601`). SwiftCB
  (`Speed/planes.py`) added the missing support term and was set aside as
  slower; whether the current test ever drops a visible edge cluster in the
  Forest/Lupine shots is unverified (hypothesized risk, cheap to test).
- No back-face culling: pipelines keep the default `MTLCullMode.none`.
  Foliage is two-sided by design; terrain and rocks are not, which is a
  possible free saving on opaque closed meshes (requires-apple-silicon).

### 3.3 Acceleration structure

- One primitive acceleration structure over the static mesh, `opaque = true`,
  built once on first render (`Transport.swift`). It feeds `valleyPaths`
  (indirect), `irradiance` probes (once) and the strict path modes.
- Animated geometry is **not** in the AS. Indirect light therefore ignores the
  waterfall sheets, spray, fish and birds, and foliage motion. Adding them is
  a realism question with a per-frame build/refit cost; see the CPU
  refit-vs-rebuild benchmark (Evidence/perf-bvh-refit-001).

### 3.4 Command submission and scheduling

- One `MTLCommandQueue`, command buffers cut every `batch=2` samples,
  `limit=3` pending (`FrameGraph.swift` `QueuePolicy`).
- `collect()` blocks on `waitUntilCompleted` for each retired buffer; the frame
  ends with a full drain. No `MTLSharedEvent`, no completion handlers, no
  overlap of frame N+1 encoding with frame N execution.
- `FrameGraph` performs liveness (dead-pass removal), dependency edges and
  slot lifetimes, but the renderer executes steps strictly in declaration
  order and does not use the lifetimes for aliasing. Plans are cached per
  `Layout` (≤ 64).
- Pipelines are compiled from concatenated source at start-up
  (`makeLibrary(source:options:nil)`, `Renderer.swift:309-311`): **fast math
  on**, no `[[invariant]]`, no binary archive. Shader specialization is by
  `#define` (`EB_FEATURES`, `STAGE`, `TIER`).

### 3.5 Shaders

- `valleyOpaque` (opaque static geometry, no discard after Phase 6.7 G)
  and `valleyShade` (cut-out and animated geometry, with discards) both call
  `valleySurface` (`Valley.metal`, ~400 lines): scanned triplanar terrain,
  stone side projection, litter, moss, needles/leaf hash normals, petals,
  transmission, direct sun with 4096² PCF shadow, sky SH, traced indirect
  lookup (`traced()`), fog. Every spatial sample pays it.
- `resolve` (`River.metal:484`) runs once per sample over every pixel:
  screen-space occlusion (4 taps in the film, rotated per sample), river
  shading with reflection/refraction lookups, bubble refraction (Study C),
  sky for background pixels, additive blend into `sum`.
- `finish` grades once per frame (AgX, invalid-value counter).
- The tile path (`Speed/tile.py`, `Speed/foliage.metal`) stores foliage
  interpolants in two memoryless rgba32F planes and shades them in a
  full-screen tile pass, one lane per pixel. It is the only experiment with a
  sustained pilot gain (8–9%), and it is blocked by a deterministic 22-level
  pixel in Sunset. The source review (`Phase674/ClaudeTileReview/REVIEW.md`)
  identifies fast-math rounding plus discontinuous decisions (facing sign,
  hash cells) as leading hypotheses.

### 3.6 Lighting

- Direct sun: static 4096² shadow map baked at start (refreshed only for the
  golden route 17); moving actors cast no shadow-map shadows.
- Sky: nine SH coefficients recomputed only when the sun moves.
- Indirect: `valleyPaths` traces one camera ray per 12×12-pixel cell
  (320×180 at 4K), then 4 hemisphere paths (2 near-mirror for river cells),
  ×3 where reprojection of the previous frame's guide fails
  (`Transport.metal:251-267`). `gatherValley` reprojects history with
  depth/normal/primitive checks (history mode 2), `filterValley` applies a
  9×9 bilateral filter. Cuts and seeks restart with eight rounds.
- Flux: `poolPhotons`/`poolFilter` (Study C, `EB_FLUX=2`) once per frame.

### 3.7 Water

- `Tools/water.cpp`: CPU shallow-water solve, 192×256 cells at 12.5 cm,
  dt = 1/96 s, written for all 1,440 frames as rgba32F (height, velocity,
  foam) = 1.13 GB `flow.bin`, memory-mapped by the renderer. It is part of
  cold delivery setup (7.6 s including hashing and APFS clone in A4).
- Per frame the CPU copies one 786 KB slice into a shared texture
  (`Renderer.swift:515`) before encoding; the GPU reads it in the geometry
  pass (bank wetness), the resolve (river surface) and flux.

### 3.8 Sampling and reconstruction

- Spatial samples: deterministic per-sample jitter
  (`(2j/spp−1, 2·frac(0.618j)−1)/size`) and a golden-angle thin-lens disk
  (`Renderer.swift:586-601`), the same for every pixel and frame. Samples are
  averaged with equal weight in `sum`. Because jitter x ∝ j and lens radius
  ∝ √j share the index, and frac(0.618j) = 1 − frac(0.382j) is the lens
  angle, the four camera dimensions are not independently stratified; only
  the two thin-lens shots (Forest 9 mm, Lupine 8 mm) are affected.
- No adaptive sampling, no per-pixel variance, no temporal accumulation of
  the beauty image. Temporal reuse exists only in the 1/12-resolution light
  grid. MetalFX spatial upscaling exists (`EB_SCALE=1`) but is not used.
- Budgets: 8/8/10/44/10/10/12/9. The lupine went 22 → 44 to remove grain in
  the blurred background (Phase6731 README); a lower-sample pilot lost
  motion stability.

### 3.9 Encoding and delivery

- `FilmSink`: two shared 33 MB slots, a serial writer thread writing raw
  BGRA into an ffmpeg pipe. ffmpeg converts BGRA→YUV420 (swscale, CPU) and
  encodes with `h264_videotoolbox` at 130 Mb/s, `-bf 0`, one process per
  shot; `ffmpeg -f concat -c copy` joins and tags (finish 3.84 s). With
  ~563 ms frames the writer is never the bottleneck (A4 `read` 0.0003 ms,
  enqueue `pipe` 10.5 ms overlapped).
- Each shot writes a checkpointed mp4; shot 4 is deliberately restored from
  checkpoint as a recovery test.

## 4. Cost structure (from PERFORMANCE-MODEL.md)

```mermaid
pie showData title A4 833.9 s (estimated split of GPU span)
  "Per-sample raster+shade+resolve" : 682
  "Per-frame GPU (indirect, reflection, flux, grade)" : 121
  "Shot transitions" : 11.5
  "CPU-GPU gap" : 7.9
  "Setup" : 7.6
  "Finish" : 3.8
```

| Audit item from the brief | Finding | Evidence |
|---|---|---|
| CPU utilization and scheduling | CPU mostly idle; serial producer, animation prepared one frame ahead | `Renderer.swift:202`, A4 gap 5.47 ms/frame |
| GPU utilization | GPU-bound; 802.9 s GPU span of 833.9 s | measurements.json A4 `mean` |
| GPU occupancy, divergence | Not measured anywhere in the record | requires-apple-silicon (counters) |
| Memory bandwidth | ~265 MB/sample of render-target traffic at 4K (color store+load, sum load+store) ≈ 11.7 GB per lupine frame | estimated from formats in `Renderer.swift` Surface |
| Unified memory | 3.25 GB Metal peak, 3.09 GB RSS; flow.bin mmapped; vertex buffer shared mode | measurements.json |
| Geometry processing | 2.1–6.9 M triangles per sample, all re-transformed per sample | perf-geometry-stats-001 |
| Fragment processing, overdraw | Projected depth complexity 10–26; HSR on opaque only | perf-geometry-stats-001 |
| Ray traversal | 57,600 cells × 4–12 paths per frame; ~85 s film-wide (estimated) | model |
| AS construction | Once per film inside shot 0 frame 0 (A4 max frame 2.27 s) | measurements.json quantiles |
| Resource lifetime | Graph computes lifetimes, renderer does not alias; depth memoryless (arch ≥ 2) | `FrameGraph.swift`, `Renderer.swift` Surface |
| Frame synchronization | Full drain per frame | `Renderer.swift:499` |
| Simulation | CPU shallow water once per film; animation CPU per frame | `Tools/water.cpp`, `Life.h` |
| Video encoding, file I/O | Overlapped, not limiting | Film.swift, FilmSink.swift |
| Repeated work across frames | Whole-scene re-shading per sample; static shadow map reused; sky SH cached | this audit |
| Cold start | AS build and probe bake inside the first frame of shot 0 | A4 max frame 2271 ms |

## 5. Optimizations already tried

| Experiment | Change | Result | Disposition | Source |
|---|---|---|---|---|
| Phase 6.7 F | 32-triangle clusters | no independent win in sequential screen | kept 96-vertex clusters | `Phase67/README.md:22` |
| Phase 6.7 G | Opaque specialization, discards confined to other draws | largest win of 6.7 | adopted (`valleyOpaque`) | `Phase67/README.md:22` |
| 6.7.3.1 side projection | One copy of the stone pattern, skip slopes < 25° | river still 979→823 ms, trout 772→516 ms, 56 dB | adopted | `Phase6731/README.md` |
| 6.7.3.1 light history | Reject history on surface change, 3× fresh rays | more accurate, scores less "steady" | adopted; fresh rays 17% of forest shot | `Phase6731/README.md` |
| Lupine 22→44 spp | Quality | +20.8 ms per sample | adopted | `Film3-Lupine44.json` |
| SwiftCA | Skip zero contributions, share direct light | stills 12.777→12.040 s (−5.8%) | adopted in StayCA | measurements.json |
| SwiftCB | Tighter camera culling with lens support | stills 12.586 s | set aside | `Speed/planes.py` |
| SwiftCC | Beauty-only shader branches | stills 10.444 s (−18%) | excluded after slower pilot | `Speed/shading.py` |
| StayCA resident worker | One geometry/AS upload per film, prepared animation | films 978.6 / 925.9 / 833.9 s | demonstrated, repeatability open | `Speed/resident.py`, `worker.swift` |
| TileTest1 | Tile-deferred foliage | stills 7.679 s (−40%); 48-frame pilot 28.52 vs 32.28 s (load differed) | blocked by 22-level pixel | measurements.json, sunset.json |
| Packed1 | Batch indirect rays by count | stills 8.195 s (−36%); pilot 871.0 vs 851.8 s projected | rejected | round2.json, `Speed/packed.py` |
| Bound1 | Cap ray tmax behind water | stills 9.005 s (−30%); pilot 851.3 vs 851.8 s | rejected | round2.json, `Speed/bounds.py` |
| Whole | Unified material on tile | pilot 783.2 vs 851.8 s (−8.1%), stills peak 2 | candidate | round2.json, `Speed/split.py` |
| Select | Tile shading in five shots | pilot 776.6 vs 851.8 s (−8.8%), stills peak 4 | candidate, outlier open | round2.json |
| Sunset decision tests | Move facing / noise decisions back to raster | peak stays 22; direct shading with tile attachments gives 1 | cause unresolved | sunset.json, `ClaudeTileReview/` |

**Why still gains failed to survive pilots** (new explanation, estimated): the
nine-still harness (`Film.swift` `EB_SCREEN`) renders unrelated views, so
every still runs eight cold indirect rounds. Raw `profile.json` puts indirect
at 40–48% of four of five stills; with the film's one-round cadence it is
5–16% (`model.py` `profile_shares`, fresh fraction 0.1–0.5). Packed1 and Bound1
only touch indirect; their still gains were mostly cold-start gains. The
correction also brings the lupine per-sample share from 0.54 (raw) to 0.84,
close to the 0.78 film-mode fit, which supports it. Tile shading acts on
per-sample work, which is why it is the one still gain that partly survived.

## 6. Assumptions worth reconsidering

1. **"Per-sample = full scene."** Six of eight shots are pinhole
   (`aperture = 0`); their samples only jitter by sub-pixel amounts, yet each
   re-runs vertex processing, rasterization and full shading. MSAA coverage
   with per-pixel shading, or shading reuse across samples, could remove much
   of that (hypothesized; quality trade to be measured).
2. **"Lupine needs 44 uniform samples everywhere."** Its foreground is in
   focus; the 44 samples are needed for the bokeh background and thin stems.
   Uniform allocation spends the same on both (CPU fixture:
   Evidence/perf-sampling-lupine-001; the pattern share of the gain is
   smaller than round one claimed, see perf-sampling-lupine-002).
3. **"Stills predict films."** They do not for anything touching indirect
   light; use 24-frame film-mode clips (the Film3-Lupine harness) as the
   cheapest valid proxy.
4. **"A4 is 30.9% faster."** It is against an outlier run. Against Release E
   it is the same time with more content. Report it that way.
5. **"Static AS is enough."** It is fast but makes traced light ignore
   animated water sheets and swaying foliage; a refit path should be costed
   before realism work adds animated geometry to rays.
6. **"Fast math is free."** It is the leading hypothesis for the tile
   outlier and makes cross-pipeline equality impossible to guarantee.

7. **"The repository holds the A4 shaders."** It does not: of the A4 source
   hashes in `measurements.json`, River, Transport, Valley and Material differ
   from `native/Phase6731/Metal` (they were rewritten at build time by
   `Speed/build.py` from the Mac-only `Results/FieldC` copies; Material is
   `Repairs/Material.metal`). Reproducing A4 needs those local copies.
8. **"Wind is a raster-only effect."** It is, which keeps the AS static, but
   a refit would cost ≈ 3% of a rebuild with no measurable tree degradation
   (Evidence/perf-bvh-refit-001), so motion-correct traced light is
   affordable if realism work wants it.

## 7. What requires Apple Silicon

GPU counters (occupancy, ALU vs texture vs bandwidth limiters, HSR
efficiency, tile memory spills), the vertex vs fragment vs resolve split of
the 20.7 ms per lupine sample, the real cost of quad over-shading, compile
and correctness of every shader in `Shaders/Perf`, and every timing. The
stages in `MacValidation/stages/perf/` are ordered to answer these cheapest
first.
