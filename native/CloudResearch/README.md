# EB Engine 3.0 Cloud Research

Independent rendering research, optimization prototypes, a research lab and a
creative workspace prototype, produced in a Linux cloud environment (x86_64,
4 cores, 15 GiB RAM, no GPU, no Metal) against the brief in
[CLOUD_AGENT_PROMPT.md](../../CLOUD_AGENT_PROMPT.md).

Nothing here replaces Release E, Study C or any production renderer.
`native/Phase673/` is untouched. Existing evidence, renders and measurements
are preserved; this directory only adds files.

Start with [PROGRESS.md](PROGRESS.md) (living status) and, once written,
[REPORT.md](REPORT.md) (final engineering report).

## Result labels

Every number in this directory carries one of these labels:

| Label | Meaning |
|---|---|
| `historical` | Measured earlier on the M1 Pro and committed in this repository. Quoted, not re-measured. |
| `measured` | Measured in the Linux cloud environment by this work. Reproducible with the listed command. |
| `estimated` | Mathematical estimate from a model or operation counts. |
| `projected` | A forecast of M1 Pro behaviour derived from historical and estimated data. |
| `hypothesized` | An untested idea. |
| `requires-apple-silicon` | Cannot be confirmed without running on the Mac. See MacValidation/. |

Some write-ups also say `historical-derived` for arithmetic done directly on historical
numbers (sums, shares, ratios); in Evidence records such results carry `estimated`.

A cloud CPU timing is never presented as an M1 Pro GPU timing.

## Layout and ownership

| Directory | Owner | Contents |
|---|---|---|
| Architecture/ | Perf agent | Audit, performance model, ranked roadmap, diagrams |
| Benchmarks/ | Perf agent | Reproducible CPU benchmarks of algorithms |
| Geometry/, Sampling/, Reconstruction/ | Perf agent | Portable C++ prototypes and tests |
| Shaders/ | Perf agent (perf), Realism agent (look) | Metal shader candidates, never wired into production |
| MacValidation/ | Perf agent (entry point), others add stages | Package to run on the M1 Pro |
| Research/ | Realism agent | Literature, Blender study notes, licensing notes |
| Reference/ | Realism agent | Portable CPU reference renderer |
| Lighting/, Materials/, Simulation/ | Realism agent | Water, waterfall, lupine, atmosphere, material experiments |
| Lab/, Dashboard/, Tests/ | Lab/workspace agent | Comparison tools, baseline manager, dashboard, shared test runner |
| Workspace/ | Lab/workspace agent | Browser prototype of the EB Engine 3.0 creative workspace |
| Evidence/ | Everyone | One folder per experiment with result.json (see EVIDENCE.md) |
| Experiments/ | Everyone | Scratch experiment configs, one subfolder per owner |
