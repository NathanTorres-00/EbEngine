# Creative application study

Notes from working knowledge of each application (no new hands-on sessions were possible in
this Linux environment; nothing here is a measurement). Each entry records what EB Engine 3.0
should adopt and what it should avoid. The synthesis at the end feeds the design system and the
prototype.

## Blender

- **Strengths.** One data model behind every workspace tab (Layout, Modeling, Shading, Animation,
  Compositing, Scripting): switching a tab only rearranges editors; selection, the active object,
  the frame and undo stay shared. Every operator is a registered command with a Python name,
  searchable (F3), bindable and reachable from scripts; the Info log echoes the Python for every
  action. Precise numeric entry during a modal transform (G, X, 2.5, Enter). Area splitting gives
  unlimited layouts; N panel and properties editor separate per-object and per-scene settings.
- **Weaknesses.** Area splitting by corner-drag is undiscoverable; editors look alike so context
  is easy to lose; the properties editor's vertical tab strip of 14 icons hides where a setting
  lives; viewport overlays crowd the header; node editors grow unreadable without frames.
- **Adopt.** Shared project across workspaces; registered commands with stable ids, palette and
  script access; numeric transform entry; workspace = saved layout over the same data.
- **Avoid.** Hidden gestures as the only way to change a layout; identical-looking panels.

## Unreal Engine (Sequencer, Level Editor, Movie Render Queue)

- **Strengths.** Outliner plus Details panel with search and category filters scale to huge
  levels. Sequencer treats cameras as actors with tracks; Cine Camera exposes filmback, focal
  length, aperture, focus distance and tracking focus with physically named units. Camera Cuts
  track separates shot order from camera ownership. Movie Render Queue separates preview from
  final settings and supports presets and console variables per job.
- **Weaknesses.** Dense tabs and modal windows; many overlapping editors (Sequencer, Take
  Recorder, Level Sequence) for related tasks; details panels mix engine internals with artist
  controls; long compile/shader stalls are surfaced as spinners without estimates.
- **Adopt.** Cine camera vocabulary, Camera Cuts as a separate track, preview vs final render
  settings, job presets, searchable details.
- **Avoid.** Spinners with no estimate; engine flags in artist-facing panels.

## Cinema 4D

- **Strengths.** Clear object manager with tags as visible per-object components; attribute
  manager shows exactly the selected object's components; MoGraph cloners/effectors make
  procedural scatter approachable; consistent, legible icons.
- **Weaknesses.** Many floating managers; layout persistence is fragile across versions.
- **Adopt.** Components visible as rows on an object (material, camera, simulation tags);
  approachable procedural scatter presets.

## Houdini

- **Strengths.** Everything is a node with explicit dependencies; the network shows what cooks
  and why; parameters can reference other parameters; caches (File Cache SOP) are first-class
  with explicit invalidation; the Geometry Spreadsheet exposes the data itself.
- **Weaknesses.** Steep entry; the procedural model is exposed even for simple edits; panes
  proliferate.
- **Adopt.** Dependency graph visible on demand (World and Simulate dependency inspector), caches
  with explicit state (valid / stale / building), data inspection for technical users.
- **Avoid.** Forcing node thinking on direct-manipulation tasks.

## DaVinci Resolve

- **Strengths.** Pages (Media, Cut, Edit, Fusion, Color, Fairlight, Deliver) are the clearest
  example of workspace-by-task over one timeline. Color page scopes, node-based grades,
  before/after wipe and stills gallery. Deliver page: render queue with presets, per-job
  progress, time remaining.
- **Weaknesses.** Pages sometimes duplicate controls with different behaviour; the fixed page
  layouts are not customizable enough for large displays.
- **Adopt.** Bottom page switcher model (we put it in the title bar), the Deliver queue, scopes
  and wipe in Composite/Render, timecode everywhere.

## Final Cut Pro

- **Strengths.** Native macOS feel: restrained chrome, dark graphite, precise typography,
  inspector at right, browser at left, magnetic timeline, skimming, roles coloured by function.
  Excellent keyboard model (J/K/L, I/O, blade). Background rendering and transcoding with status
  in a small activity indicator.
- **Weaknesses.** Opinionated timeline can fight users; limited panel customization.
- **Adopt.** Visual restraint, role colours for track types, J/K/L transport, I/O marks,
  background activity indicator rather than modal progress.

## Apple Motion and Logic Pro

- **Motion.** Behaviors as reusable presets that can be dropped on objects; HUD for the
  selected object's few key parameters near the work. **Adopt** reusable motion presets
  (Animate), a compact HUD for the selection in the viewport.
- **Logic.** Smart Controls show a small, curated subset; full parameters one click deeper;
  track headers with consistent mute/solo/record. **Adopt** curated vs full parameter levels
  (our "Essential / All" inspector toggle).

## Adobe After Effects

- **Strengths.** Layer property twirl-downs with stopwatch keyframing on any property; graph
  editor; precompositions as nested sequences; expressions.
- **Weaknesses.** Deep twirl-down trees; render queue historically separate (Media Encoder);
  heavy modal dialogs.
- **Adopt.** Key any numeric property from the inspector (diamond button), nested sequences.

## Figma

- **Strengths.** Speed of direct manipulation; numeric fields that accept math and scrub by
  dragging the label; multiplayer-safe data model with stable ids; command palette (⌘/); dense
  but calm UI with one accent colour; layers panel and properties panel conventions.
- **Weaknesses.** 2D only; little guidance for time-based work.
- **Adopt.** Scrubbable labels on numeric fields, math in fields, a single accent colour,
  stable object ids, quick actions palette.

## Others

- **Nuke**: node compositing with viewer wipe (A/B) and channel inspection — basis for the
  Composite before/after and the Render comparison.
- **Substance Designer/Painter**: live material preview ball beside node graph; texture channel
  inspection. **Adopt** live preview swatch and channel view in Material.
- **Unity**: Inspector with components and Prefab overrides; play mode tint warning. **Adopt**
  a clear tint when the viewport shows a simulated/non-final mode.
- **Gaffer / Katana**: render-pass and look-dev separation — relevant for Hybrid vs Path modes
  sharing one scene.

## Synthesis for EB Engine 3.0

1. **One project, many workspaces.** A workspace is a layout plus a contextual toolset over the
   same scene, selection, clock and history (Blender, Resolve).
2. **Commands are the product surface.** Every edit is a registered command with an id, label,
   shortcut and scriptable payload; the palette, menus, shortcuts, agents and the Develop console
   all call the same registry (Blender operators, Figma quick actions).
3. **Viewport first.** Chrome stays thin: 28 px title bar, 24 px control rows, panels that
   collapse to edges, a full-screen viewport toggle (Final Cut restraint).
4. **Precise numbers next to direct manipulation.** Scrubbable numeric fields with math,
   numeric gizmo entry, units shown (mm, f/, m, °, EV, K) (Figma, Blender, Unreal).
5. **Physical cinema vocabulary.** Filmback, focal length, aperture, focus distance, shutter
   angle; shot list and a separate camera-cut track; timecode at 24 fps (Unreal, Resolve).
6. **Honest state.** Caches, estimates and engine integrations show their status and label
   (valid / stale / simulated / estimated from historical data) instead of spinners (Houdini,
   Final Cut background tasks).
7. **Curated then complete.** Inspector shows essentials first with "All" one click away and a
   search field (Logic Smart Controls, Unreal Details).
