# Blender source for Phase 6.7

The [upstream repository](https://projects.blender.org/blender/blender.git) is checked out at `~/blender-git/blender`, outside EB Engine. The initial development revision is `6ec9a916cdbce68095023b3b1449345716eb2680` (5.4 alpha). The installed application is Blender 5.2.3 LTS. For comparisons to that release, inspect tag `v5.2.3` at `e13b728c6880d3084d9d57c30031ed5df8b39dee` with `git show v5.2.3:<path>`. Record the actual application build hash with benchmark results.

## Checkout verification

`make update` completed for macOS arm64. The library submodule is `3cc5e2a51c1f8d839b8fcdcd3ef3552950b37da5`. SHA-256 checks matched all 7,299 main checkout and 644 library LFS files. The clean checkout occupied 5.7 GiB including Git history and LFS storage. Git LFS 3.8.1 was installed through Homebrew and configured locally. No Blender build was run.

## First experiments

Paths below are relative to the Blender checkout. These are source observations and proposed tests. No Blender renderer has been integrated into EB Engine.

| Source | What to test in EB Engine | Failure to watch for |
| --- | --- | --- |
| `intern/cycles/device/metal/bvh.mm` | Compare refitting an acceleration structure for deforming meshes with rebuilding it. Use an eagle banking over water. | Missing feathers, stale reflections, changes in mesh topology |
| `intern/cycles/device/metal/queue.mm` | Compare bounded command submission and completion callbacks with the current waits. | Reading a frame or overwriting moving geometry before the GPU finishes |
| `source/blender/draw/engines/eevee/eevee_raytrace.cc` | Test tile classification and selective temporal and bilateral filtering on reflection regions. | Ghosting at talon contact and lost detail on ripples |
| `source/blender/draw/engines/eevee/eevee_volume.cc` | Restrict integration to relevant volume bounds and invalidate stale history. | Mist disappearing at the edge of the falls or smearing across cuts |

Use the same inputs and a feature toggle for each experiment. Measure GPU time, peak allocation, wall time, temporal artifacts and reference error. Charge any work that depends on the current film to the cold export.

## Use and distribution

The inspected Cycles Metal BVH source declares Apache-2.0. The inspected EEVEE ray tracing source declares GPL-2.0-or-later. Review each file and its dependencies before incorporating code. Record provenance, notices, changes and distribution implications in the dependency ledger. Keep Blender offline and use EEVEE as an algorithm reference for independent implementations. See [Blender licensing](https://www.blender.org/about/license/).
