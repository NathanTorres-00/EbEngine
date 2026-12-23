# Research library

## Local sources and baseline

- [Original roadmap](../Phase-6.7.md) and [shared renderer decision](../adr/0004-shared-renderers.md). Preserve the eight matched cameras. Separate the cinematic cut and report unsupported features.
- [6.7.1](../../native/Phase671/README.md) records the earlier queue experiments. [6.7.2](../../native/Phase672/README.md) distinguishes assets proven in the inspector from those included in the film.
- [6.7.3](../../native/Phase673/README.md) and [review](../../native/Phase673/Results/Review.html) provide the historical control. [Transport](../../native/Phase673/Metal/Transport.metal) contains the existing simplified traced paths. [River](../../native/Phase673/Metal/River.metal) contains the resolve and display transforms.
- [Blender research](../Blender-research.md) identifies the 5.2.3 comparison tag and separate development checkout. Verify the actual build at execution. Inspect Cycles Metal queues, BVH, lights, sampling, motion, volumes and hair. Compare EEVEE tiles, shadows, temporal and volume strategies. Record notices and differences. Keep native code independent of Blender runtime.
- [Ocean solver](../../../Ocean/src/lab/solver.js), [particle and grid code](../../../Ocean/src/lab/fluid.wgsl), [coupling](../../../Ocean/src/lab/coupling.wgsl), [sheets](../../../Ocean/src/sheets.js) and [whitewater](../../../Ocean/src/whitewater.js) inform R12 and R25. Separate stepping from drawing, fix time and quality for replay, and replace ocean boundary assumptions with measured river discharge.

## Disney volume study

Use the [Walt Disney Animation Studios Cloud Data Set](https://disneyanimation.com/resources/clouds/), [package description](https://media.disneyanimation.com/uploads/production/data_set_asset/1/asset/Cloud_Readme.pdf) and [license](https://media.disneyanimation.com/uploads/production/data_set_asset/6/asset/License_Cloud.pdf). The archive is approximately 3 GB compressed. Record extraction and conversion cost before proceeding. Keep the copyright, attribution, CC BY-SA 3.0 terms, changes and redistribution review with the asset. This is volume data and reference imagery. It supplies no Hyperion implementation.

D1–D5 progress from one-sixteenth through eighth, quarter, half and full resolution. D6 compares adaptive sparse tiles. D7 compares an original procedural cloud. Match the supplied Mitsuba scene where possible, with Hyperion imagery as a separate visual target. Track density normalization, coordinate transform, bounds, camera, phase function, memory, render time and image error. Unsupported sizes remain documented. Do not treat one cloud as evidence for all sixteen cloud families.

## Acquisition record

Each source needs creator, original location, version, access date, usage and redistribution rights, local hash, retained original, physical scale, transform, conversion recipe, texture encoding, modifications and verification status. Prefer reusable free assets. Separate observation references from transferable geometry. Pause for unclear licensing, paid access or external uploads. Include a source-to-render path proving which asset was used.
