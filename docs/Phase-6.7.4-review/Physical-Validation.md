# Physical validation

## 24 permanent fixtures

| Fixture pair | Quantity to measure | Failure to catch |
|---|---|---|
| Cornell box and diffuse sphere | Radiance by patch, indirect color bleed, cosine response | Missing bounce or doubled emitter |
| White furnace and rough metal | Integrated RGB energy over roughness and incident angle | Energy creation and grazing instability |
| Chrome sphere and glass sphere | Reflection direction, Fresnel probability and refracted angle | Flipped normal or incorrect IOR |
| Nested glass and rough dielectric | Medium sequence, transmission weighting and PDF | Stuck medium, sampling mismatch |
| Thin leaf and wet rock | Two-sided transmission, layer accounting and wet/dry response | Added energy or lost base layer |
| Cloth/fuzz and feather | Response by direction and grazing angle | Incorrect tangent or missing transmission |
| Hair and tissue | Backlighting, scattering profile and thickness | Light leakage or discontinuity |
| Clear water and underwater tank | Attenuation by distance, total internal reflection and waterline | Wrong optical depth or boundary |
| Caustic pool and homogeneous fog | Light pattern stability and analytic transmittance | Unstable concentration or biased extinction |
| Heterogeneous cloud and sunlit landscape | Shadow density, convergence and atmospheric perspective | Tracking bound error or disconnected sky |
| Moving geometry and physical lens | Swept edge extent, registered focus and occlusion | Temporal ghosts and defocus halo |
| Spectral chart and HDR scene | Color difference, neutral ramp, retained highlights | Gamut or transfer errors |

## Reference protocol

Start with a fixed crop, independent seeds and powers of two from 1 to 4096 spp. Continue reference refinement when meaningful. Record time, peak memory, mean, variance, standard error and percentiles of linear residuals. Compare successive doublings against an independent high-sample estimate. Double depth separately to reveal truncation. Retain unresolved pixels and path limits. Never compare an image to itself as an independent reference.

Before testing, record the analytic expectation, valid range, numerical precision and effect-specific tolerance. For production energy tests fail unexplained creation above 1% after uncertainty. If uncertainty straddles the threshold, refine or report inconclusive. Strict references require consistency with physical expectation within reported numerical and sampling uncertainty. Do not apply a universal PSNR pass mark to different scenes.

For Blender match transforms, lights, material conventions, exposure and linear primaries. Save raw reference, EB raw, absolute difference, signed error, heatmap, crop, matching assumptions and unsupported features. Agreement with another renderer supplements analytic validation.

## Temporal protocol

Use all Q446 cases. Include a frozen frame, exact translation, moving occluder, injected flicker and intentional one-frame trail as positive and negative controls. Join predicted and ground-truth frames on timestamp. For the 24-frame fixture list the ten intended interior comparisons before scoring. Record infinity separately and fail missing indices. Pair motion-compensated residuals with fresh reference error, edge detail, disocclusion recovery and normal-speed inspection. A smooth image can score well while losing information.

## Required channels

Capture beauty, object and material IDs, albedo, geometric and shading normals, depth, motion, direct and indirect diffuse, specular, transmission, emission, volume, caustic, shadow, sample count, path length, variance and rejection reason as appropriate. Save heavy layers on selected frames and crops. Preserve diagnostics for non-finite values, zero PDFs, path termination, invalid medium transitions and out-of-bound access.
