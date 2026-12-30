# Leaf transmission and backlight (round two)

Evidence: [realism-leaf-001](../../Evidence/realism-leaf-001/result.json) (measured, cloud CPU; the lamina
is a hypothesized model). Patches: [Shaders/Look/leaf-transmission.patch](../../Shaders/Look/leaf-transmission.patch)
(energy, Valley + Transport) and the optional
[leaf-transmission-angular.patch](../../Shaders/Look/leaf-transmission-angular.patch) (Material.metal, every thin
transmitter). Mac check: [70-leaf.sh](../../MacValidation/stages/realism/70-leaf.sh).

## Fixture

- **Reference** (`src/leaf.cpp`, ebref): a 0.25 mm lamina, smooth cuticle (dielectric n = 1.45) around a
  homogeneous mesophyll (scattering thickness 7, HG g = .7). RGB absorption solved by bisection so that the
  normal-incidence hemispherical transmittance matches a typical fresh green leaf integrated by hand to Rec.709
  primaries, T = .045 / .080 / .015 (hypothesized from published LOPEX/ANGERS-like ranges, not measured here);
  the scattering thickness was picked by a scan (4, 6, 7, 8, 16, 32) for the green R/T ratio. Lit by an 8 degree sun
  disc (ebref has no sun NEE through specular chains). Selftest: a clear lamina transmits (1-F)/(1+F) (0.9350 vs 0.9347).
- **Valley** (raster): `Valley.metal` broad leaf (id 4..4.9) lamina values with mean noise, `Material.metal surfaceDirect`
  diffuse transmission `through * |n.l| * seen * couple / pi`.
- **Transport** (path tracer, `Transport.metal`): direct `base * (.54,.38,.12) * |n.l| / pi`, transmission with
  probability .32 and weight `base * (.54,.38,.12) / .32`.

## Findings (measured against the model)

| hemispherical (R / G / B) | transmittance | reflectance |
|---|---|---|
| reference lamina | 0.043 / 0.078 / 0.014 | 0.063 / 0.093 / 0.034 (target 0.065 / 0.100 / 0.040) |
| Valley raster | 0.165 / 0.242 / 0.029 | 0.075 / 0.120 / 0.028 (base) |
| Transport path tracer | 0.040 / 0.046 / 0.003 | 0.051 / 0.082 / 0.019 |

1. **The two engine rules disagree by 5.3x in green** (4.085 / 5.296 / 8.569 per
   channel): a backlit leaf is ~3x brighter in the raster than the lamina model and ~0.6x in the path tracer. This needs no
   hypothesis: the same leaf has two transmittances depending on which pass lights it.
2. The raster transmission is yellower than chlorophyll absorption allows (R/G 0.68
   vs 0.56; B/G 0.12 vs 0.18).
3. Angular shape: the lamina's transmitted radiance at 80 degree exit is 0.38x the normal value
   (refraction and internal reflection at the cuticle); the raster rule keeps 0.85x, the path tracer 1.0.
4. Candidate: the reference T per channel in both passes, and (optional) a reciprocal separable angular factor
   g(mu_i) g(mu_o) / G with g = a + (1 - a) mu, a = 0.29, fitted at normal sun incidence only. Relative
   luminance RMSE over view angle at sun 0 / 45 / 70 degrees: candidate 0.13 / 0.23 / 0.29
   (45 and 70 held out; MC noise per bin is ~10-20%), Valley 1.86 / 2.19 / 3.25,
   Transport 0.50 / 0.42 / 0.32.

Physical reading of the image change: backlit broad leaves get ~3x dimmer and deeper green in the raster (less lime glow),
slightly brighter in GI, and darker at grazing views. Study C's brighter look may be an art choice; the raster/path-tracer
mismatch is a bug either way.

## Limits

Smooth cuticle (the engine's is rough; front-lit specular shapes are not compared; front-lit diffuse mean outside the
mirror direction: reference 0.0188, Valley 0.0571, which includes the engine's rough
specular lobe). One lamina, no veins, no curvature, no canopy multiple scattering. River.metal's optical-path leaf
rule (`base * (1.54, 1.12, .26)`, a third value) is not ported.

```sh
native/CloudResearch/Reference/build.sh              # builds leaf
python3 native/CloudResearch/Materials/leaf/analyze.py   # ~40 s on 2 cores
python3 -m unittest discover -s native/CloudResearch/Materials/leaf
```
