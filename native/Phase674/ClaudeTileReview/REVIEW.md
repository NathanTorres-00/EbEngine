# Study C tile foliage: source review

27 December 2026. Source and JSON only. No Metal compile, build, render, image comparison or video decode was run, and no existing file was edited. This is not R29 release approval.

## Verdict

The exact cause of the 22/255 peak is **not confirmed**. Source review rules out the systematic causes: wrong mip level, wrong depth, wrong framebuffer read, missing inputs. The JSON shows a very small number of large outliers.

The leading hypothesis is that a yes/no shading decision lands differently for one film sample, because the deferred path is compiled separately. Two such decisions exist in the deferred foliage code. `decisions.patch` moves each one back to the original raster fragment, separately switchable. It is an untested candidate.

## Confirmed

### The measurements describe rare outliers

Total squared error is reconstructed from PSNR over 3840 x 2160 x 3 channels.

| View | Samples | SwiftCA peak | Tile peak | SwiftCA squared error | Tile squared error |
|---|---:|---:|---:|---:|---:|
| Valley | 8 | 1 | 6 | 5 | 616 |
| Canopy | 8 | 1 | 11 | 124 | 2,161 |
| Forest | 10 | 2 | 6 | 11,251 | 16,132 |
| Lupine | 44 | 3 | 1 | 62,862 | 16,136 |
| River | 10 | 1 | 5 | 2,281 | 9,651 |
| Falls | 10 | 1 | 2 | 253 | 1,720 |
| Flight | 12 | 1 | 10 | 20 | 2,466 |
| Sunset | 9 | 1 | 22 | 75 | 2,067 |
| Trout | 10 | 1 | 1 | 59 | 68 |

- In Sunset, 22² = 484, so at most **four channel values** in the whole frame can differ by 22. That could be one or two pixels.
- SwiftCA's 3/255 maximum is in Lupine. Its Sunset peak is 1/255. Tile is better than SwiftCA in Lupine and worse in seven views. Trout ties.
- Sunset averages nine samples, so one bad sample has weight 1/9. Lupine has 44. This fits a one-sample event but does not prove it.

### Which code ran

- TileTest1 is StayPilotA's shader plus the tile edits. Of the eight shader files, only `Valley.metal` differs. Tile base: SwiftCA, not SwiftCC.
- `EB_FEATURES` is 8388549. Bit 32 is off, so the barycentric reconstruction in `valleyOpaque` is **not compiled**. Both paths start from the same interpolated `Raster` fields.
- Settings are scene 12, weather 0, one raster sample per pass, graph 4. The Sunset route is 17, so `route >= 10` enables deferral. The mirror pass is never deferred.
- `scene.o` has the same hash for OpticsStudy, StayCA and StayCTile1, so CPU-generated geometry is not the difference. The executables do differ. SwiftCA used the original one.

| Material ID | Path in the tile build |
|---|---|
| 0.25 terrain, 1 and 1.27 rock, 2 bark | Shaded in `classify`, group 1 |
| 3 stems, 4 to 4.8 fronds, 5 needles, 6 to 6.9 grass, 7 broad leaves, 8 to 8.4 petals, 10 dew, 11 litter | Stored, then shaded in `foliage`, group 2 |
| Animated geometry | Forward shaded in `movingTile` with `valleyShade` |

At the Sunset camera the likely deferred materials are needles, grass and broad leaves. Pixel locations are needed to say which one holds the peak.

### Checks requested

| Check | Finding |
|---|---|
| Inputs | Same declared values. World, normal, tint and ID are stored as 32-bit floats. The shader reads only `clip.xy`, which is the same pixel centre. The changed `clip.z` and `clip.w` are never read. |
| Interpolation | Same `scene` vertex function and `Raster`. No centroid, sample or flat change. |
| Derivatives | Implicit mip selection occurs only in `scanAt`, used by IDs below 2.5. Those stay in the raster pass. The deferred branches have no `dfdx`, `dfdy` or `fwidth`. Their shadow, flow and flux textures are created without mip levels. |
| Depth | `classify` keeps the `.less` test and depth writes. The full-screen draw always passes and writes no depth. Animated geometry then restores the original test against preserved depth. |
| Framebuffer fetch | Attachment indices and formats match the struct. Background clears to ID 0 and returns its cleared colour. Terrain round-trips through `half4` unchanged. The data uses 40 bytes per pixel. |
| Later passes | `movingTile` leaves planes 1 and 2 unwritten, but nothing reads them afterwards. |

### Numerical equality is not guaranteed

`Renderer.swift:309-311` compiles with `options:nil`, which leaves Metal fast math on. Identical source can therefore round differently in `valleyOpaque`, `classify` and `foliage`. The vertex position also lacks `[[invariant]]`.

These deferred decisions can turn a last-bit difference into a visible jump:

1. **Facing sign**, `Valley.metal:184`: `if(dot(N,V)<0)N=-N`. Near zero, one bit reverses the normal. That swaps front lighting for transmission. It applies to every deferred ID.
2. **Needle hash cell**, line 351: `floor(p*mix(40,120,detail))` chooses a random normal offset. Its strength fades out with distance.
3. **Leaf hash cell**, line 373: `floor(p*28)` does the same for ID 7 with **no** distance fade.

The code has these sensitivities. That one of them caused this peak is not established.

## Hypotheses, in order

1. **Facing sign.** Exact near-zero cases are rare, matching the error distribution, and a low sun gives strong front/back contrast. Low to moderate confidence.
2. **Leaf or needle hash cell.** Large enough in principle. If the products were rounded differently everywhere, I would expect more outliers than the total error suggests.
3. **Terrain compiled differently in `classify`.** `scanAt` also picks a texture axis with `floor(p*230)`. The candidate patch does not address this.
4. **Coverage or vertex rounding** between the `opaque` and `classify` pipelines. A changed edge sample could also reach this size. The patch does not address this.
5. **Resident executable or run-to-run variation.** There is no StayCA still set or repeated TileTest1 to exclude it.

The value noise in these branches also uses `hash3`, which is sensitive to rounding at large cell indices. A small CPU model comparing fused and separate multiplication gave a median hash change of 0.19 at indices near 20,000. Widespread divergence there would affect many pixels, so it is a weak explanation for this peak. It may contribute to the low-level error.

## Candidate fix

`decisions.patch` changes only `tile.py` and `foliage.metal`. Select the variant with `TILE_TEST` when running `resident.py`.

| Value | Behaviour |
|---:|---|
| 0 | Default. Active shader source matches TileTest1 |
| 1 | `classify` stores the already-flipped normal. `foliage` skips the second test |
| 2 | `classify` evaluates the leaf or needle hash and stores it in the unused colour slot |
| 3 | Both |
| 4 | Control: all static shading stays in `classify`, with the same attachments and draws |

Variant 1 is the smallest fix: one sign decision. No variant adds tile memory, or changes resolution, sample counts, geometry, lighting equations, lens or history. Variant 2 stores the hash at half precision, which shifts a normal offset by at most about 0.00023 per axis before normalization.

`classify` is itself a new compilation, so even these variants cannot promise bit equality with the original. They add some work per raster fragment, so the speed gain must be measured again.

Text checks passed: the patch applies cleanly, all five variants generate, and value 0 matches TileTest1 after comments and `TILE_TEST` conditionals are resolved. **Metal compilation is unverified.**

## Test that could disprove this

Run after the timed exports finish. Stop as soon as a step rejects the diagnosis.

1. **Locate the pixels.** This uses the existing PNGs and no GPU. From `native/Phase6731`:

   ```sh
   python3 -B ../Phase674/ClaudeTileReview/locate.py Results/SpeedBase/shot-7.png Results/TileTest1/shot-7.png ../Phase674/ClaudeTileReview/sunset.png
   ```

   If the peak is on terrain, rock, bark, sky or an animated object, both patched decisions are the wrong explanation. Repeat for Canopy (1) and Flight (6).
2. **Check the baseline.** Render StayCA stills and repeat TileTest1. The outlier must repeat, and StayCA must stay at SwiftCA's level.
3. **Run variant 4 on Sunset.** If about 22/255 remains, deferral is not the cause. Investigate the pipeline, vertex or `classify` compilation.
4. **Run variants 1 and 2 separately on Sunset.** The diagnosis predicts that one removes the outlier. If variant 4 is clean but variants 1, 2 and 3 all keep it, these decisions are not the cause. Do not tune constants to hide it.
5. **Run all nine views with the smallest variant that works.** Require each peak to be no higher than SwiftCA's for that view: `1, 1, 2, 3, 1, 1, 1, 1, 1`. Compare squared error too, then repeat motion and timing checks.

A global limit of 3/255 would be looser and could hide a Sunset regression from 1 to 3.

To build a variant, first apply the patch in an isolated checkout. Use a fresh app name each time:

```sh
TILE_TEST=1 python3 -B ../Phase674/Speed/resident.py StayCTileSign SwiftCA tile
```

## Files

- `decisions.patch`: proposed diff, not applied
- `candidate/`: complete patched copies
- `locate.py`: finds and crops outliers. Tested on a small synthetic image only
