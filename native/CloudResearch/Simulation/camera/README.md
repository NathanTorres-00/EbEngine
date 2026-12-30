# Cinematography audit (round two)

Evidence: [realism-camera-001](../../Evidence/realism-camera-001/result.json) (measured on the ported camera; the
film itself requires-apple-silicon). Plot: [plots/camera-motion.png](plots/camera-motion.png). Patch (Swift, not
compiled here): [expedition-smooth.patch](expedition-smooth.patch). Mac check:
[80-camera.sh](../../MacValidation/stages/realism/80-camera.sh).

`camera_audit.py` ports `expedition()` from native/Phase6731/Lab/Expedition.swift line by line (production and
`EB_INSERT`); the two places that call `groundY` read it from the unmodified Scene.cpp through the terrain tool.
Derivatives are central differences at 24 fps; the two frames at each end of a shot (or setup) are excluded from the
acceleration and jerk maxima.

## Motion (production)

| shot | speed m/s | max accel m/s^2 | max jerk m/s^3 | max view rate deg/s | max view accel deg/s^2 | FOV deg | focus |
|---|---|---|---|---|---|---|---|
| Cloud | 3.88 | 0.00 | 0.00 | 3.7 | 0.3 | 52-52 | - |
| Canopy | 2.64 | 0.00 | 0.00 | 2.8 | 0.5 | 52-52 | - |
| Branches | 0.89 | 0.06 | 0.05 | 0.8 | 0.2 | 49-49 | 11.00-11.00 m |
| Dew | 0.04 | 0.00 | 0.00 | 2.4 | 0.1 | 44-44 | 0.57-0.91 m |
| River | 0.72 | 0.00 | 0.00 | 3.3 | 0.2 | 52-52 | - |
| Dive | 0.58 | 2.40 | 22.08 | 1.5 | 0.3 | 57-57 | - |
| Flight | 1.15 | 0.00 | 0.00 | 4.4 | 0.2 | 43-43 | - |
| Sunset | 4.20 | 0.00 | 0.00 | 3.0 | 0.3 | 49-57 | - |

EB_INSERT cameras that differ:

| shot | speed m/s | max accel | max jerk | max view rate | max view accel | FOV | focus |
|---|---|---|---|---|---|---|---|
| Branches | 0.26 | 2.89 | 67.22 | 8.6 | 93.2 | 62-62 | 1.65-1.65 m |
| Dew | 0.04 | 0.00 | 0.00 | 2.4 | 0.1 | 28-28 | 0.57-0.91 m |
| River | 0.13 | 0.00 | 0.00 | 5.4 | 0.3 | 41-41 | - |
| Dive | 0.13 | 0.00 | 0.00 | 2.3 | 0.2 | 44-73 | - |

Cuts (production): eye speed before -> after, view change, eye jump.

| cut | frame | speed m/s | view change deg | eye jump m |
|---|---|---|---|---|
| Cloud->Canopy | 192 | 3.88 -> 2.64 | 11 | 5.0 |
| Canopy->Branches | 384 | 2.64 -> 0.90 | 10 | 4.3 |
| Branches->Dew | 576 | 0.90 -> 0.04 | 9 | 15.6 |
| Dew->River | 768 | 0.04 -> 0.72 | 47 | 5.6 |
| River->Dive | 960 | 0.72 -> 0.41 | 25 | 4.6 |
| Dive->Flight | 1152 | 0.41 -> 1.15 | 19 | 22.0 |
| Flight->Sunset | 1320 | 1.15 -> 4.20 | 34 | 8.3 |

Findings:

1. Every production move is linear in time (constant velocity, zero acceleration) except Branches (a sine sway, smooth)
   and **Dive**, whose descent uses `smoothstep` on a clamped window: acceleration steps at both ends of the window, so jerk
   spikes to 22.1 m/s^3. `smootherstep` (C2) makes jerk continuous and lowers its peak to
   9.2.
2. EB_INSERT **Branches** rides 0.42 m above `groundY`, which carries 1 m relief and the grass displacement map: the eye
   bobs (jerk 67 m/s^3, view acceleration 93 deg/s^2, view rate up to 8.6 deg/s on a 0.25 m/s
   walk). Averaging the ground over +-0.5 m (a rig's footprint) gives 20 and 31.
3. EB_INSERT **Dew** pulls focus with a linear ramp, i.e. a focus-velocity step (12 dioptre/s^2 in one frame); smootherstep
   gives 5. The production Dew pull already uses smoothstep over the whole shot.
4. EB_INSERT **Dive** switches setup at its frame 120 (film frame 1080): an unlisted cut inside a shot. It is a cut, not a
   move, and is reported separately; it should be listed in `cuts` (or noted) so film tools treat it as one.
5. Lens zoom: only Sunset zooms (FOV 49-57 deg, linear in `lens` = 1/tan(FOV/2)); no breathing is modelled (none is needed for a zoom).

## Depth of field against thin-lens optics

The engine shifts the eye on a disc of radius `aperture` (Vogel spiral, one position per film pass, radii
sqrt((i + .5)/N): correctly area-uniform) and shears the projection so the focus plane stays registered
(Renderer.swift). That is exactly a thin lens without the s/(s - f) magnification term: blur is under-estimated by
s/(s - f) - 1, which is negligible except at macro focus. f and N below are equivalents for an assumed sensor (the
engine has none).

| shot | lens | focus | full frame | Super 35 | thin lens vs engine | background / 2x-focus blur (4K) | passes | copy spacing |
|---|---|---|---|---|---|---|---|---|
| Branches | 2.18 | 11.00 m | 26 mm f/1.5 | 20 mm f/1.1 | +0.2% | 4 px / 2 px | 10 | 1.2 px |
| Dew | 2.45 | 0.57 m | 29 mm f/1.8 | 23 mm f/1.4 | +5.4% | 74 px / 37 px | 44 | 11.2 px |
| Dew | 2.45 | 0.91 m | 29 mm f/1.8 | 23 mm f/1.4 | +3.3% | 47 px / 23 px | 44 | 7.0 px |
| Branches (insert) | 1.65 | 1.65 m | 20 mm f/1.1 | 15 mm f/0.9 | +1.2% | 19 px / 10 px | 10 | 6.1 px |
| Dew (insert) | 4.00 | 0.57 m | 48 mm f/3.0 | 37 mm f/2.3 | +9.2% | 121 px / 61 px | 44 | 18.3 px |
| Dew (insert) | 4.00 | 0.91 m | 48 mm f/3.0 | 37 mm f/2.3 | +5.6% | 76 px / 38 px | 44 | 11.5 px |

The lupine (Dew) background is blurred over ~74 px at 4K, but the film averages only 44 eye positions, so a small bright
background point becomes 44 discrete copies ~11 px apart (insert lens 4.0: ~18 px). Because every pass moves the eye for the
whole frame, more passes cost the full frame each; cheaper fixes are a per-pixel lens offset in the traced passes
(ray-based DOF) or a gather blur of out-of-focus regions by the residual copy spacing (CoC / sqrt(N)) before
accumulation (both untested here). The other DOF shots (Branches, f/1.5 equiv.,
4 px blur) are fine.

## Exposure across cuts

The engine uses one fixed exposure (`EXPOSURE 2.1`, River.metal; vignette `1 - .42 |uv|^2`; AgX in Study.metal) with no
per-shot exposure and no adaptation. Continuity across cuts therefore depends only on scene brightness, and **cannot be
measured here**: no frames of the 1,440-frame film are committed and Metal is unavailable. `exposure_cuts.py <film.mp4>`
measures it on any finished film (log-average luminance jump in stops at each cut, largest step inside each shot);
stage 80 runs it with `EB_FILM`. If jumps exceed ~1.5 stops where not intended, the fix is a per-shot EV offset in
`expedition()` (a `c.exposure` field read by the resolve), set from those measurements.

```sh
native/CloudResearch/Simulation/terrain/build.sh            # groundY through the production Scene.cpp
python3 native/CloudResearch/Simulation/camera/camera_audit.py
python3 native/CloudResearch/Simulation/camera/exposure_cuts.py <film.mp4>   # on a finished film
python3 -m unittest discover -s native/CloudResearch/Simulation/camera
```
