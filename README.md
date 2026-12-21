# EB Engine 2.0

Local Three.js WebGPU studio for landscapes, single-object lighting studies, stills, short camera moves and comparisons on Apple silicon.

## Start

Use Node 22.12+ and Chrome with hardware acceleration enabled. Run `npm ci`, then `npm run dev -- --host 127.0.0.1 --port 5176`. Open http://127.0.0.1:5176/. The studio needs WebGPU and a secure context such as localhost. Project files and renders stay on this computer. Run `npm test` for timing and benchmark tests and `npm run build` for the production bundle.

## 2.0 final · Motion and playback

[Watch Shutter Study](renders/Shutter-Study.mp4) · [Edit the project](examples/Shutter-Study.ebproject) · [Blur off](renders/Motion-Off.png) · [Blur on](renders/Motion-On.png) · [M1 Pro measurements](benchmarks/FINAL.md)

Open Shutter Study, choose **Camera → Open timeline**, turn on **Loop** and press **Space**. With Physical lens enabled, **Object motion** controls blur, strength and maximum streak length in scene pixels. **Sensor & shutter** controls the shared shutter angle, camera blur and preview samples. Try 90° for crisp motion or 270° for a longer sweep. The object settings apply to the film. Shutter angle follows lens keys.

The pass handles rigid transform tracks and their mesh children in Photoreal and empty scenes. It samples the track at the current time and again at the shutter interval, using a 24 fps preview reference and the requested frame rate for export. The half-resolution preview velocity field becomes full resolution during export. A depth check limits bleed onto nearer geometry. Screen-space sampling can miss fine edges or reveal small halos. Skinned deformation, instanced foliage, simulated water and unkeyed animation clips have no independent velocity. The empty scene supports the object pass, with camera blur and depth of field reserved for Photoreal.

**Camera → Playback → Stable quality** holds the adaptive scale at your configured floor during playback, uses 80% of GI steps and halves the wind mask dimension. Balanced renders a 1440 × 810 scene for 1920 × 1080 output during playback. Resolution, GI and mask locks override those settings individually. Disable Stable quality to restore continuous adaptation. Pausing restores the regular governor. Export uses full scale.

## Camera and animation

[Watch River Light](renders/River-Light.mp4) · [Open the project](examples/River-Light.ebproject) · [4K still](renders/River-Light-4K.png) · [Performance and verification](benchmarks/FILM.md)

Open `desktop/dist/EB Engine.app` or the [web editor](http://127.0.0.1:5176/valley.html). Click **Timeline → Valley short** on an empty timeline, then press **Space**. The four shots cover a crane move, a meadow focus pull, a low river shot and an orbit. Choose **Help → Film Guide** in the Mac app or search for **Film guide** with ⌘K. The six-step guide runs inside the editor.

![River Light in the timeline](renders/Film15-Camera.jpg)

### Make your own shot

1. Select **Camera → Cinema camera → Physical lens**. Choose 18, 24, 35, 50 or 85 mm, or enter a focal length. The field of view uses the sensor width with a 16:9 gate. Set the f-number and focus distance. Follow focus uses the selected target's origin. Enable Aim at subject separately to turn the camera.
2. Under **Sensor & shutter**, adjust roll, gate width, motion blur, shutter angle and preview samples. **Color timing** controls warmth, saturation, contrast and exposure compensation. The older film curve, highlight knee and exposure controls remain independent. Use Photoreal for the lens and color effects. The aperture controls defocus independently of exposure.
3. Open **Timeline** and add a shot. Scrub, compose a second view and press **◆ Key**. At a diamond, **Update** replaces that key. Change **Key · s** to move it. A clip's duration scales its keys proportionally. The curve describes the segment leaving the selected key. The small graph previews the curve. Choose an object in the track menu to record its local position, rotation and scale with camera keys.
4. Free uses keyed positions. Dolly moves along the camera heading, Crane adds height and Orbit turns around a point at the chosen radius. Set the rig's curve independently. Copy, reorder or delete shots using the lower row. Scroll horizontally for additional controls on narrow displays. Use ⌘Z and ⇧⌘Z to undo and redo. Save with ⌘S to keep the timeline and playhead in the project.
5. In **Export**, use **MP4 → Timeline** to render every shot at 24, 25, 30 or 60 FPS. The app advances by output frame, independently of interactive playback. The desktop app also offers numbered PNG sequences and an output queue. Stills support 3840 × 2160 with single, eight or sixteen temporal samples. Large jobs need additional RAM. MP4 output is buffered in memory until finalization.

Depth of field uses a thin-lens approximation with a capped screen-space radius. Motion blur follows camera motion reconstructed from depth and the previous camera transform. Keyframed rigid objects add an independent velocity field. The guides are overlays. The still renderer accumulates jittered raster samples, so moving water and shader effects may differ across separate renders.

## Phase V · EB Engine for macOS and EB Agent

Open **desktop/dist/EB Engine.app** directly. The Apple Silicon build contains the editor, renderer, assets, decoders and a Swift language model helper. No Vite process or hosted API is needed. The local bundle is ad-hoc signed for development. Distribution signing and notarization remain separate.

![Agent preview](renders/Native13-Agent.jpg)

1. **⌘J** opens EB Agent. Try “Early morning with mist over the river and keep 60 FPS.” Uncheck any unwanted changes. Preview, measure again, then apply or close to revert. One **⌘Z** undoes the accepted proposal. **⌘K** finds individual controls.
2. For precision, use a command like `set ev to 0.25` or a settings object like `{"bounce":1.35,"fogBank":0.55}`. The agent interprets natural language using the Mac's available Apple Foundation Models runtime. Browser mode and Macs without an available model use local keyword and numeric commands. The source appears in the panel. Language interpretation can miss intent. The agent can propose registered edits and a limited set of objects and camera operations. It cannot run arbitrary code or retrieve external assets.
3. Try “Make the box metallic” with a box selected. Try “Add a tree at sunset” or “Place the Pine model” after importing Pine. A model request falls back to the last imported model when no name matches. The proposed asset name is shown. “Camera path through the meadow” replaces the path with three keyframes including a focus shift. Preview frames the first key. Play the applied shot from Timeline.
4. **File** provides native Open, Save, Save As, Open Recent, recovery and a shared asset library. Choose a local project folder when saving. Portable project files contain assets and camera bookmarks. The desktop app checks for changes every five seconds and keeps one recovery snapshot plus a separate asset cache in `~/Library/Application Support/EB Engine`. Save a project before switching scenes. Recovery skips transient agent previews and active exports. The cache can grow across projects.
5. Drop a trusted packed Blender file or a VDB to convert it in a local subprocess with Blender installed. The desktop app caches converted volumes and the river flow field. Live wave and splash history starts fresh. **Scene → System Monitor** shows process and memory data. The profiler controls remain available independently.
6. In **Export → Render queue**, pick a format and size, add settings, repeat, then choose Run queue and a destination folder. Jobs use the current view and run in sequence while the app stays open. Queue entries are session-only. PNG batch export was tested. MP4 depends on local WebCodecs support.

To rebuild with the macOS 26 SDK and Swift toolchain, run `npm ci`, `npm ci --prefix desktop` and `npm run desktop:build` on Apple Silicon. The bundle is local build output excluded from Git. [M1 Pro report and reproduction](benchmarks/DESKTOP.md).

## Phase IV · EB Studio · Alpha 11

[Open the editor](http://127.0.0.1:5176/valley.html) · [M1 Pro measurements](benchmarks/STUDIO.md) · [Original Valley controls](http://127.0.0.1:5176/valley.html?lab)

![EB Studio](renders/Studio11-Valley.jpg)

- Select a category on the left for its essential controls. Expand details, pin favorite settings, or use **⌘K** to find an individual effect or action. The bottom dock opens assets, materials, timeline and performance tools on demand. Resize the sides and save the layout from the project menu. Tab hides the panels.
- Start with River Valley or choose **New empty scene** from the project menu. Add objects and lights with **+**. Use **W / E / R** to move, rotate and scale in Edit. Use **F** to frame and **H** to hide. Command-click objects in the list and use **⌘G** to group. **⌘D** duplicates. Undo and redo share history with rendering controls.
- **Paint** adds editable layers. Choose vegetation to scatter trees, flowers or grass. Raise, lower, flatten and smooth work on the Valley terrain mesh. Select a layer to change its settings or hide it. The Trees inspector can turn a distant forest card into an editable tree.
- Drop GLB, glTF, OBJ or FBX files together with their dependencies. Select an object before dropping loose textures for filename-based PBR assignment. Import HDR/EXR for environment lighting or EBV for clouds. Native VDB conversion uses the local development server and the OpenVDB setup below.
- Drop a trusted, packed Blender file up to 1 GiB on the local dev server. Blender exports a GLB snapshot from a temporary copy. Set EB_BLENDER to override the default macOS executable. Blender-specific nodes and simulations may differ. Automatic LOD applies to compatible static indexed meshes.
- **⌘S** downloads a portable .ebproject file including imported assets. Use the project menu to reopen it. Save before refreshing. Layout and pinned settings stay local to the browser. Alpha 13 includes camera bookmarks in project files. Large embedded assets require extra memory.

Sculpting changes the terrain surface. Existing procedural planting, baked lighting and water depth do not regenerate around a stroke. Empty projects keep the Valley resources loaded for switching scenes. The original single-object studio remains at the site root.

## River Valley

Open [River Valley](http://127.0.0.1:5176/valley.html) from Studio. Photoreal is the default. Anime preserves the softer 1.2 Photoreal treatment, and Cel keeps the original saturated Anime look. They share the river path, sky and camera. Photoreal has a different planting layout, denser terrain and more detailed ridges. Drag to look around, scroll to zoom and use Recenter to return to the opening frame.

### Phase III · Exploration in Alpha 09

[Camera studies and M1 Pro report](http://127.0.0.1:5176/renders/Explore09.html) · [Camera path movie](renders/Valley09.mp4) · [Benchmark notes](benchmarks/EXPLORE.md)

In Photoreal, press **Explore** to walk from the current camera. Drag to look around, use WASD to move, hold Shift to run and press Esc to stop. Recenter returns to the opening composition. To start on the bank, select Shoreline first. Camera presets remain available below the performance and agent panels.

- **Walk** follows the sampled ground, including terrain displacement. Wading slows travel and sends impulses into the wave solver. Walk through the meadow and turn around to watch the grass spring back. Terrain collision covers the ground. Trees, cliff faces and stones have no solid collision proxies.
- **Fly** uses WASD along the view and Q/E for altitude. Turn off Terrain collision to pass through the ground. Flight is bounded to the chosen horizontal span and a 250 m ceiling. Change Valley span under World interaction to unlock 500, 750 or 1000 m. The larger areas extend farther behind the opening view to keep the distant mountains as scenery.
- **Orbit** picks a point ahead at the selected radius. A/D circle the point, W/S change elevation and scrolling adjusts radius. Enable Track orbit target to follow this point in a cinematic path.
- **Camera bookmarks** stores named views locally for this browser and origin. Save at least two views, then choose Play path. Playback approaches the first bookmark from the current view, then visits each in saved order. With fewer than two bookmarks the built-in tour plays. Adjust camera easing, segment duration, focus and looping under Movement & camera. Export → MP4 → Camera path fits the bookmarked sequence or built-in tour to the chosen movie duration, starting at the first keyframe. A path stores lens settings and camera pose. Scene settings and interaction history stay separate.

All 28 new parameters are available in the inspector and local command registry. The 250 m starting region contains the authored river. The strongest detail remains close to the original camera views. The fixed water simulation covers the original 64 × 96 m channel area. The wider terrain uses crossed tree cards and a 5 × 5 pool of 8 m grass cells. Plants react through a local wrapping footprint texture. Recovery is temporary and separate from saved views. Only the ground cover streams. Terrain and forest geometry stay resident.

### Phase II · River Valley in Alpha 08

[Compare Alpha 04 and 08](http://127.0.0.1:5176/renders/PhaseII.html) · [Watch the valley pan](renders/ValleyPhaseII.mp4) · [Read the M1 Pro measurements](benchmarks/PHASE-II.md)

In Photoreal, open any of the four groups below the camera controls. Command-K searches the same settings. Each of the 43 additions has its own slider and can be included in an undoable proposal. Try these views first.

- **Grove · Light transport**. Vary Vertical probes, Secondary bounce and Sky fill to see what reaches the lower canopy. Leak rejection attenuates samples across height discontinuities. Edge-aware GI, Trace radius and Backface light shape nearby color transfer. Surface thickness affects both diffuse and glossy screen traces. Water screen rays need Temporal frames above one.
- **Grove · Vegetation & surfaces**. Compare Canopy absorption with Leaf normal detail and Shadow softness. Switch Roots and Leaf litter & twigs off individually. In Meadow try Dry grass patches and Blade translucency.
- **Shoreline · River dynamics**. Shift-click on the near water or press Drop a stone to disturb the current. Try Show currents in Riverbed. Wave solver controls wave history, silt, foam and impacts. Submerged looks up through the surface. Drag to rotate, including up to 70° above the horizon.
- **Valley · Daylight & landscape**. Set Solar hour to 7, Overcast to 0.15 and Valley mist to 0.9 for the [dawn study](renders/PhaseII-Dawn.jpg). Restore 10.5, 0.05 and 0.35 for morning. Try Slope erosion, Rock strata and Snow line coverage from Bluff.

The light probes trace a height field with ground and canopy coverage. Three layers follow the terrain. The renderer reuses a bounded fraction of prior irradiance and combines it with screen-space tracing. Water reflections fall back to the planar camera when glossy rays miss. Some forest shadows and cloud lighting data remain baked. Solar hour is an artistic daylight arc. The wave solver advects a height field at 30 Hz over a fixed bed and current map. Its detailed domain covers 64 × 96 world units. Impacts are interactive and the droplets are omitted from offline export. The underwater view approximates the sky window and absorption. Expect differences from path tracing and a full fluid simulation.

The local Blender folder provided EEVEE manual references on ray tracing and probe volumes and Cycles source references on microfacet shading and volume integration. The neighboring Ocean experiment informed the wake history design. The studio runs independently of those folders.

### Performance architecture in 2.0 Alpha 04

[Compare captured views and measurements](http://127.0.0.1:5176/renders/Performance04.html) · [Watch the 1080p pan](renders/Valley20-Pan.mp4) · [Recorded results](benchmarks/RESULTS.md) · [Reproduce benchmarks](benchmarks/README.md)

Open **Performance** above the camera selector. Balanced defaults to 75–85% internal scene resolution, CPU grass visibility and clustered rocks. It leaves the canvas at the selected output size. Native renders the scene at 100% with 4× MSAA. The 1.9 settings option approximates the old switches in the new renderer. Check out the local Git tag `valley-1.9` separately for the original implementation.

- Adaptive & temporal exposes the resolution floor and ceiling, GPU budget, camera reprojection, rejection strength, refinement and individual quality locks. The governor samples 45-frame windows, waits between reductions and requires sustained spare capacity to restore quality. The existing Temporal frames control sets accumulation length. One disables accumulation and depth-based culling. Camera motion uses reprojection from depth. Animated leaves and water use color and depth rejection, without per-object velocity buffers. Thin moving details can still soften or leave trails.
- Geometry & shadows exposes screen-space density, tile range, grass detail, rock and terrain batching, wind mask size, reflection scale and a grass distance visualization. GPU grass culling submits indirect counts. The optional depth test uses a conservative 96 × 54 maximum-depth grid on stationary frames. It bypasses cuts and camera motion. Distant trees retain the existing billboard atlas. The shared scene graph schedules visibility, lighting, reflection and beauty in order.
- Per-pass profiler plots frame intervals and records overlapping GPU intervals, CPU submission time, estimated grass counts, draws, triangles, pipeline submissions and tracked memory. Save JSON downloads the latest 300 samples. For comparable shots use Measure. The graph's horizontal marker is 16.67 ms.
- Agent lab exposes local structured proposals and grouped undo. Press Command-K to search. The original structured editor remains available alongside the Phase V agent.

### Trees and screen-space lighting in 1.9

[Compare eight matched views](http://127.0.0.1:5176/renders/Valley19-Compare.html) or play the [valley](renders/Valley19-Photoreal.mp4) and [canopy](renders/Valley19-Crown.mp4) pans. Use the [M1 Pro measurements](measurements/valley-1.9.json) to compare the first and tuned 1080p runs. Both use High clouds. The exports use Fine. All four off disables the four new groups within 1.9 and keeps the revised lens and terrain topology.

- **Scan trees** replaces two nearby broadleaf trees with optimized Poly Haven models. Island Tree 02 includes scanned wood. Tree Small 02 is a modeled tree. Both use bent textured clusters sampled from the source crowns. Leaf textures blends the diffuse map while retaining the cutout silhouette. The previous branching and bark controls still apply to procedural trees.
- **Screen-space GI** adds nearby diffuse color bleed to the existing world-space indirect light. Zero skips the screen-space pass. GI steps sets the per-side sample count. GI history controls temporal blending with camera reprojection and depth rejection. One disables history. Show GI only displays an amplified diagnostic. Offscreen surfaces cannot contribute through this pass, and fast foliage motion can leave residual noise. The renderer traces at a quarter of each output dimension. The Photoreal lens now samples only the out-of-focus foreground.
- **Exposed cliffs** adds instanced fractured rock faces near the bend. **Microdisplacement** subdivides near-bank terrain and moves interior vertices with a fine stone height sample. The coarser root sampler stays unchanged.
- **Wind shadows** projects moving leaf geometry into a 768-pixel square sun mask at up to 30 updates per second during steady playback. The mask supplements the static forest shadows on the terrain and understory. It does not include individual grass blades.

The new CC0 assets are [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Island Tree 02](https://polyhaven.com/a/island_tree_02) and [Rock Boulder Cracked](https://polyhaven.com/a/rock_boulder_cracked). For an asset rebuild, place the 1K glTF files, matching binary buffers, diffuse and OpenGL normal JPEGs and both leaf alpha JPEGs in one directory. Run `node bake-field.mjs <directory>` from the project root. Runtime files are bundled in `public/field`.

### Relief and meadow controls in 1.8

[Compare six matched pairs](http://127.0.0.1:5176/renders/Valley18-Compare.html) or play the [meadow](renders/Valley18-Meadow.mp4) and [wide valley](renders/Valley18-Photoreal.mp4) pans. Set any of the top four Photoreal sliders to zero to remove its contribution. The all-off frame retains the refined cobble topology and smooth normals. The [M1 Pro results](measurements/valley-1.8.json) include a fresh 1.7 baseline and a new Meadow floor camera. Benchmarks use High clouds at 1080p. Exports use Fine.

- **Mesh displacement** moves actual terrain vertices and blends their normals using prefiltered Poly Haven Grass Path 2 and Rock 01 displacement maps, with extra procedural relief on distant ridges. River stones use indexed meshes with a denser version nearby. Changing the slider updates the shared stone geometry. The submerged channel stays fixed for refraction. Grass and plant roots follow interpolated terrain heights. The static contact mask, tree bases and GI probes still approximate the original terrain.
- **Dense grass** controls a second layer of instanced, tapered blades. The CPU seeds root position and shape once, groups the roots into six-unit patches and adjusts instance counts by distance. The GPU orients and bends the ribbons with a traveling wind field. The renderer skips out-of-view patches and omits these blades from the reflection pass. Zero retains the original tussocks.
- **Air scattering** approximates single scattering along the camera ray using wavelength-dependent Rayleigh extinction, a forward Mie phase function and exponential density profiles. This adds aerial perspective independently of cloud shafts and the previous haze setting.
- **Leaf scattering** approximates thin-leaf subsurface transport in 3D tree crowns. Thickness varies between leaf midribs and edges, with colored attenuation and stronger backlighting toward the sun. The previous Leaf transmission control remains available separately.

### Materials and canopy in 1.7

[Compare the rendered pairs](http://127.0.0.1:5176/renders/Valley17-Compare.html) or play the [Valley](renders/Valley17-Photoreal.mp4) and [Tree canopy](renders/Valley17-Crown.mp4) pans. The comparison uses Fine clouds. The [M1 Pro measurements](measurements/valley-1.7.json) use High clouds at scale 1. Each camera gets 900 ms of warmup before each five-second sample. Changing a geometry toggle for the first time builds and caches its alternate layout, so the benchmark describes steady playback.

- **Scanned ground** mixes Grass Path 2 and Rock 01 with procedural soil and stone. The masks follow slope, water level and distance. **Scanned bark** blends Bark Willow 02 into the existing bark shader. All three sets use local 1K sRGB diffuse, linear OpenGL normals and packed occlusion and roughness maps. The surface relief is shaded, with no tessellation. Ground requires PBR terrain. Bark requires both Bark relief and 3D foliage.
- **Natural branching** switches nearby broadleaf trees between the original branching and a curved leader with staggered forks, tapered limbs, flared roots and smaller folded leaves. Tree canopy frames the silhouette. Grove gets close to the bark. Conifers retain their existing structure. The existing indirect light and wide tree shadows still use simplified crown envelopes.
- **Habitat placement** filters the four plant populations using local slope, river distance, canopy coverage and patches of noise. Cattails avoid large stones. The Understory sliders still control each population separately.
- **Ground shadows** controls a 2048 × 2048 static mask of near-field grass, stones and tree bases projected along the fixed sun direction. Cloud light modulates the mask. The mask stays fixed in wind. Contact shading still controls screen-space ambient occlusion separately.

The bundled [Grass Path 2](https://polyhaven.com/a/grass_path_2), [Rock 01](https://polyhaven.com/a/rock_01) and [Bark Willow 02](https://polyhaven.com/a/bark_willow_02) textures are from [Poly Haven under CC0](https://polyhaven.com/license).

### Material controls in 1.6

[Drag the 1080p comparison](http://127.0.0.1:5176/renders/Valley16-Compare.html) or watch the [valley pan](renders/Valley16-Photoreal.mp4) and [river close-up](renders/Valley16-River.mp4). Each pair uses the same 1.6 camera and Fine clouds. All four off keeps the revised geometry, channel, gravel bed and current. The [M1 Pro benchmark](measurements/valley-1.6.json) uses High clouds at 1920 × 1080 and includes the 1.5 valley baseline.

Choose a Photoreal camera above Materials. Each preset sets framing and focus blur. Recenter returns to Valley. Set an effect to zero to see its contribution. Blending out a material still incurs shader work, so use Measure for actual frame times.

- **Shoreline** shows GGX reflections on stone and soil. PBR terrain blends surface shading with the previous lighting. Roughness scales the microsurface spread. Wet banks darkens and smooths surfaces near the waterline.
- **Grove** shows furrows, moss and lichen wrapped along 3D branches. Bark relief requires 3D foliage.
- **Wildflowers** shows lupines and oxeye daisies. Ferns cluster near trees and cattails follow the water. Plant density scales all four Understory sliders. The fine understory is omitted from planar reflections except for cattails.
- **Riverbed** shows sunlight concentrating through animated ripples. Water caustics controls intensity. Three neighboring refracted rays estimate the illuminated area on a locally flat bed. The effect varies with depth, sunlight and wind and fades in the distance. This approximation does not trace multiple bounces or resolve every occluding stone.

### Realism controls in 1.5

[Compare the same 1080p frame](http://127.0.0.1:5176/renders/Valley15-Compare.html) with individual effects disabled. The left side can also disable all four. The right side uses the Photoreal defaults. The comparison uses the Fine cloud setting. The [performance measurements](measurements/valley-1.5.json) use High.

- **Indirect light** controls a single diffuse bounce. **Rays per probe** selects 4 to 32 rays, with 16 by default. A 192 × 192 grid covers 128 × 128 world units. The GPU traces against a height map of the terrain and canopy and checks direct sunlight at each hit. Color comes from approximate soil, grass, water and leaf reflectance. Surfaces reuse this lighting for about 0.36 seconds, including during camera motion. The distant ridges are outside the grid. Set indirect light to zero to disable the contribution and subsequent updates.
- **3D foliage** replaces up to 40 nearby tree cards with tapered branches and folded leaf meshes. **Leaf transmission** adjusts backlighting. Crown depth is estimated along the sun direction. Distant foliage and ground shadows still use projections. The bounce calculation uses the same canopy envelope for both foliage modes.
- **Temporal frames** controls the effective history length. One switches the pass off. The renderer averages jittered linear frames with a rolling weight, suppresses large local changes and starts fresh after camera, viewport, setting and export changes. This smooths fine edges during a hold. There is no motion-vector reprojection during pans.
- **Filmic curve** blends a custom contrast and highlight curve into the linear result. **Exposure** operates in stops before grading, and **Highlight knee** sets the onset of compression. The cloud cache and intermediate history use half-float targets. Set film and exposure to zero for an ungraded reference. This is a custom curve, independent of Blender's color transforms.

### Lighting and ray tracing

The 1.2 sky cached a view of the cloud density. In 1.3, the meadow and river had procedural cloud shadows unrelated to that density. Version 1.4 projects an overhead layer made from the active VDB onto the landscape and uses that same projection to illuminate the air. The overhead layer is arranged independently from the 13 cloud placements on the horizon. It approximates the weather over the valley.

- **Volumetric light** adjusts aerosol density. Zero skips the air pass. The shader reconstructs a world ray using the active camera, integrates scattered sunlight and extinction up to the scene depth or 210 world units, and composites the result at full size. The scattering buffer uses 40% of the viewport width and height.
- **Volume samples** sets the number of steps from 16 to 80. The default is 40. A cached light map keeps the cost to one lookup per step. Thin branches and sharp silhouettes can show soft fringes.
- **Cloud projection** blends surface lighting from the 1.3 procedural pattern at zero to the VDB projection at one. Leave it at one to match the shafts. Changes to the cloud volume, scale or density also affect the new light field.
- **Traced refraction** blends the previous vertical depth estimate with a software ray traced through the wind-disturbed water into a 512 × 768 height field. A maximum of 14 steps and interpolation of the first crossing determine the underwater path length. Zero skips the intersection loop. Objects outside that map and individual pebbles are excluded from the intersection test. Reflections still use a mirrored camera. The fine grass layer is omitted in that pass.

 Sunlight changes the direct contribution under moving cloud cover. Tree shadows controls the strength of a projected canopy map. Contact shading adds screen-space ambient occlusion and zero bypasses the pass. Terrain detail varies small-scale rock and grass breakup. River reflections controls how much reflected light mixes with the depth-dependent riverbed color. Near focus blur works in both Anime and Photoreal. Zero bypasses depth of field.

Measure collects two five-second samples after a short warmup for each, first stationary and then panning. The camera returns to its starting heading. Keep the tab visible. The readout reports frame cadence and the 95th percentile of frame intervals and available GPU render timestamps. The console records the summary under EB Valley. GPU time excludes browser presentation, initial conversion and sky regeneration. Use the same resolution when comparing runs.

See the [1.4 M1 Pro measurements](measurements/valley-1.4.json) for normal playback and separate throughput tests. The optional `?syncGPU` query limits the number of submitted frames to two using GPU completion fences. When testing uncapped Chrome this bounds the difference between submissions and completions. The normal viewer uses the browser frame scheduler.

The renderer approximates skylight, direct sunlight, contact shadows and water absorption with shaders and cached data. Distant conifers and alders use procedurally drawn cutouts. The tree shadows use a fixed light direction. There is no path-traced global illumination or fluid simulation.

Export a PNG or silent MP4 with Still breeze or Pan. Valley settings and dropped clouds are session-only. Studio project saves apply to the model studio.

### Cloud workflow

The sky shader evaluates directional atmospheric color and traces 13 placements of the same 3D density grid. A directional render target caches the result until a cloud or style setting changes. The sky drifts as a whole. There is no cloud simulation or free flight through the volume. The river reflects the scene from a mirrored camera. Its reflection updates on camera changes and at reduced frequency when stationary.

Load VDB or drop a trusted Y-up OpenVDB file with a float grid named `density` on the viewport. Original restores the included cloud. The local development server accepts files up to 4 GiB and converts one at a time. It uses Blender 5.2's Python on macOS by default. Set `EB_VDB_PYTHON` to another Python executable with openvdb and numpy if needed. The converter assumes cubic voxels and uses index space. The static build supports the included cache and .ebv drops. To make a reusable cache, run the following with the Blender interpreter.

```sh
/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 nature/convert.py input.vdb cloud.ebv
```

The full Disney grid took 20.73 seconds to pack locally into a 350 × 193 × 284 RG8 texture with density and approximate directional transmission (36.6 MiB). This is a lossy preview. The live GPU counter excludes initial conversion and sky regeneration. The [1.3 M1 Pro measurements](measurements/valley-1.3.json) captured 60 FPS at 1920 × 1080 for fixed and moving Photoreal shots after warmup in headless Chrome. Larger viewports, moving the camera, changing cloud settings and recording can cost more.

[Walt Disney Animation Studios Cloud Data Set](https://disneyanimation.com/resources/clouds/) © 2017 Disney Enterprises, Inc. The derived cloud volume and cloud renderings are shared under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See [credits and modifications](public/volumes/NOTICE.txt).

## Make a shot

1. Start with the copper sculpture or open the included [Tidal project](examples/Tidal.eb.json). Drop a binary GLB with embedded textures on the viewport to replace the sculpture. Each model is centered and scaled to 2.65 units along its largest axis. Use static uncompressed or Meshopt GLB files. External dependencies, Draco, KTX2 and animation playback are outside this release.
2. Drag to orbit, right-drag to pan and scroll to zoom. Pick Gallery, Close-up, Skyline or Colonnade for starting angles. Focus follows the orbit target.
3. Studio controls rotate the model and adjust sun, studio fill, exposure, bounce, bloom and contact shading. Material controls apply to the demo sculpture. Imported materials are retained. Reset restores settings around the current subject. Studio → Demo restores the original sculpture.
4. Render switches select optional branches. Draft uses reduced resolution, Balanced uses cached bounce and Film also enables depth of field. The presets are starting points. Studio intensity, bounce, bloom, exposure and occlusion require their matching passes to be active. Base view temporarily disables the optional stack.
5. Save project downloads an .eb.json containing the original GLB, camera, render scale, studio parameters and active switches. Open it to restore the shot. The screen aspect ratio determines the live framing. Projects embed models as base64 so very large files require extra memory.
6. Export a PNG or H.264 MP4. Choose viewport, landscape or portrait. The export reframes for the requested aspect ratio. Arc and Push in move the camera. Turntable spins the subject. Keep this tab active until the file downloads. Chrome WebCodecs support is required for MP4. The silent clips contain 24 frames per second and last 4, 8 or 12 seconds. Watch for architectural obstructions with custom camera positions. Esc cancels an export.

## Illustration

The Style tab opens with Afterglow. Click **Split** and move the divider with the slider to see how the same lighting reads before and after illustration. The skyline remains in both halves. **Base view** bypasses the entire optional render stack. PNG and MP4 exports omit the divider and use the full effect.

- **Color** changes the ink, shadow, light and paper swatches, the mixing strength, contrast, color retention, tone bands and atmosphere. The graphic sun follows a fixed direction in the sky and does not move the physical key light.
- **Ink** controls outer silhouettes, inner creases, colored edge accents and the sunlit rim. Width is relative to the frame height.
- **Surface** projects dots, hatching and brush texture onto the scene. The projection compensates for subject rotation. The distance filter fades small patterns before they become too fine. Thin forms and transparent materials can produce edge artifacts.
- **Print** separates color edges and adds paper grain in screen space.
- **Action** adds a directional silhouette echo and animated speed lines. Echo uses offsets of the current silhouette. Speed lines run at the selected rate independently of object velocity. Animation uses export frame time for repeatable video.

Double-click a slider to reset it. Reset style restores Afterglow without changing the shot. Save project includes the palette, values and effect switches. Projects from 1.0 open with illustration disabled. Choose **Illustration** under Benchmark for the combined effect. Individual controls edit weights in one shader and share an auxiliary normal and subject buffer that remains allocated when the effect is bypassed.

Try [Afterglow](examples/Afterglow.eb.json) and [Blue hour](examples/Blue-hour.eb.json) with Open. The warm example uses the gallery. Blue hour shows the skyline, speed lines and a printed echo. The rendering techniques are original implementations informed by the appearance of Swingverse. The gallery, models and skyline are original.

## Light and cost

A compute shader traces 96 directions at each of 16,000 probes against a simplified gallery. It tests direct visibility of the sun at each hit to approximate one Lambertian bounce. The volume is calculated at launch and sampled in the composite with an approximate surface tint. Moving the sun intensity scales this field. The probe data is omnidirectional. Imported models receive the bounce but do not affect the bake. Thin walls can leak light. The time shown includes compilation and readback.

Screen-space GI samples the current color and depth at one-third resolution with a depth-weighted reconstruction. It misses offscreen sources and can produce grain. Both effects can run together for creative use, which can double-count some indirect light. Compare them separately first. Sun shadow maps update on scene changes, including turntable frames. The studio environment is a generated HDR panorama.

## Benchmark

Choose a camera and scale. 1× renders one pixel per CSS pixel independent of Retina scaling. Check the dimensions below the graph. Keep the window visible at a fixed size. A comparison freezes camera input and changes one feature at a time. With all passes selected, expect 40 trials. Closing, hiding the tab or resizing it stops the run. A completed run restores the pass combination.

Each comparison runs off, on, on, off. The first 20 frame intervals of each trial warm up the renderer. The next 30 intervals measure frame time. The report averages two medians per state. Results in milliseconds are conditional on the rest of the stack. They cannot be added to predict overall performance. Shader compilation and initial baking are excluded from normal steady-state comparisons.

- Frame time includes CPU, display pacing and browser scheduling. A stable 60 FPS can hide real GPU differences. Live FPS uses mean frame time. The chart holds up to 240 frames and clips at 33.34 ms.
- GPU time uses the union of timestamped render-pass intervals to avoid double counting overlaps. It excludes gaps, compute baking and presentation. This is an estimate, not a utilization percentage. Six asynchronous readback slots avoid blocking rendering. Invalid or late results are discarded at state boundaries. At least ten valid samples per trial are needed for a GPU median. On browsers without timestamps, Off and On show frame time.
- Asterisks flag unstable or small results. Both paired differences must agree and exceed a heuristic floor of 0.1 ms or half the median trial interquartile range, whichever is larger. This is not a confidence interval. Repeat small differences with the same power mode and resolution.
- Export samples downloads the individual trials, summaries, sample counts, median, p95, camera, controls and resolution. The Three.js backend timing hook is version-specific. Retest timer.js when upgrading.

## Files

- gallery.js creates the architecture, procedural textures, environment lighting and demo sculpture.
- bake.js runs the static WebGPU light solver.
- main.js builds the Three.js shading graph, frame loop and benchmark.
- studio.js handles models and project settings. output.js handles stills and frame-by-frame encoding.
- benchmark.js and timer.js handle statistics and GPU timing.

The videos in renders/ are examples. Copper combines three native exports with an original synthesized soundtrack added in editing. The walkthrough uses live screen capture and explanatory captions. Audio editing and captioning are external to the studio.
