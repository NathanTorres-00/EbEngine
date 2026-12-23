# Phase 6.7.2 · Offline asset transfer

[Review six comparisons](Results/Review.html) · [Synchronized film](Results/comparison.mp4) · [Benchmark evidence](Evidence/qualification.json) · [Asset catalog](Evidence/library.json)

## Decision

Use the direct Blender round trip for the prepared River Valley tree. The tree meshes, sampled leaf anchors, rock mesh and JPEGs returned byte-for-byte. The existing level 12 Alpine scene uses ash geometry and leaf anchors. It bypasses the scanned bank path, so the scanned boulder is an isolated asset test. The swimmer is an original deformation fixture. Additional normal maps, cutouts, the swimmer and GLB conversion stay in the inspection tool. The film retains the established shaders and its existing wildlife. No new material look is claimed for the film.

The [foliage study](Results/treeMap.png) changes card shape and uses a patch of the leaf atlas plus alpha and normal maps. The [boulder study](Results/rockMap.png) adds normal detail under fixed lighting. The inspection shader is separate from the film pipeline. Both members of a pair use the same camera and light. The Blender side of the swimmer comparison uses positions evaluated by Blender, shaded with the same Metal pipeline as native skinning.

| Cold 60-second master | 6.7.1 archival stage 4 | 6.7.2 | Under 900 s |
| --- | ---: | ---: | ---: |
| [1](Results/film1/Results/15/River-Valley.mp4) | 593.06 s | 715.49 s | 184.51 s |
| [2](Results/film2/Results/15/River-Valley.mp4) | 642.86 s | 680.83 s | 219.17 s |
| [3](Results/film3/Results/15/River-Valley.mp4) | 676.13 s | 733.36 s | 166.64 s |

All passed at native 3840 × 2160, 24 fps, 1,440 frames and 8/8/10/22/10/10/12/9 samples. Median 715.49 seconds. The historical median was 642.86 seconds. These runs use the same executable and equivalent input bytes at different times. They cannot measure the incremental cost of future material changes. The first film overlapped some inspector testing. All reported thermal states were nominal. Peak Metal allocation reached 2.2344 GB and RSS reached 2.0240 GB. These measures overlap.

Each timer includes fresh simulation, rendering, encoding, assembly and color tagging. Asset preparation, build, independent decode, comparison and review are separate. OS and driver caches remain available. The verifier checks the shot packet sequence, metadata, timestamps, adjacent duplicates and full decode. The three SSIM comparisons cover 4,320 decoded frames. Means were 0.999612, 0.999933 and 0.999611. Lowest individual similarity was 0.986265 at frame 827 in the third pair. These comparisons include lossy encoding.

## Assets and limits

- [Rock Boulder Cracked](https://polyhaven.com/a/rock_boulder_cracked) by Dimitrios Savva and Dario Barresi and [Tree Small 02](https://polyhaven.com/a/tree_small_02) by Rico Cilliers are [Poly Haven CC0 assets](https://polyhaven.com/license). The project already contained simplified derivatives from bake-field.mjs. The original acquisition dates are unknown. No new source scans were acquired. The allowlist covers these asset files only.
- The static adapter reads the project's prepared, indexed meshes and sampled leaf anchors into Blender. It embeds textures, saves, reopens with scripts disabled, and exports EB binary records. Native units are metres with Y up. Blender uses Z up. Original normals and texture V coordinates survive via auxiliary attributes. Re-export rejects changed source bytes and UV seams without split vertices. It is a fidelity test for these baked sources.
- The optional static GLB bridge accepts one textured mesh with one embedded JPEG diffuse map. The test duplicates corners of five coincident faces before glTF export to preserve 3,700 triangles. Split normals and seams expand 1,885 vertices to 9,004 and mesh buffers from 147,456 to 491,520 bytes. The rendered difference peaked at 78/255 over the image with a mean absolute error of 0.00111 levels. Keep the direct path. The general GLB adapter requires a local reviewed CC0 sidecar with source, authors, license and evidence. A sidecar is a declaration, not independent rights verification.
- The swim fixture uses three normalized weights and 24 joint palettes. Native CPU skinning matched all 6,796 Blender vertex positions per pose within 0.0000211 mm. Median skinning time was 0.090 ms. The preview computes normals from posed triangles. The rig path currently uses the included authored skeleton and a baked clip. Arbitrary skeleton import, retargeting, production trout anatomy and grooms are outside this test.
- Timings in the gallery use nine warm close-up draws for static models and 24 poses for the swimmer. Load times are individual CPU observations. Some inspection work overlapped video comparison. GPU load fluctuates, so avoid extrapolating these figures to full-film savings. The catalog tracks dependencies, hashes and usage. Offline checks validate the packed assets and previously reviewed metadata without contacting external services.

## Reproduce

Run from native/Phase672 on the M1 Pro with Blender 5.2.3, Swift and Metal, Python 3, FFmpeg and the original public/field assets. The bridge uses Blender as an external program and includes no Blender source. Provide BLENDER to override its executable location.

```sh
bash bridge.sh
python3 Tools/library.py
```

The bridge produces the Blender documents, native buffers, GLB, inspection pairs and swim loop under Results. The checked-in manifest pins the verified output. Inspect differences before intentionally publishing a new catalog. For fresh export trials use an empty Phase672 build location with no staged app and unused trial names. The prior Phase671 build and archived stage 4 app provide the executable and flow solver. Use film.py install once and omit install for later trials. It validates all packed records, installs the static binaries, verifies the signature, and shares identical water caches only after each full verification.

```sh
caffeinate -i python3 Tools/film.py install film1 film2 film3
caffeinate -i python3 Tools/motion672.py
python3 Tools/report.py
```

Review generation expects film1 through film3 and the corresponding Phase671 graph trials. The local review, source Blender documents, videos, intermediate buffers and builds stay outside Git. The archived six Phase670 masters were individually verified before removing 48 approved per-shot MP4s. Their metadata remains. Resuming those specific trials would regenerate the missing video shots. Six identical flow caches now share an inode with the prior Phase671 cache. Treat these files as immutable and replace entries atomically on regeneration. [Cleanup record](Evidence/reclaim.json). The three Phase67 directories together use approximately 44.4 GB after accounting for shared files.
