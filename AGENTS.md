# Working on EB Engine in the cloud

Start at the repository root. Check `git status -sb` and `git log -1 --oneline`.
Use the task branch provided by the environment or create a separate branch
from the requested baseline. Preserve other contributors' edits. Keep commits
local unless the user requests publication.

## Choose the right target

- **2.0 studio** — Start with [README.md](README.md). The browser editor lives
  in `editor/`, with rendering code in `engine/` and `nature/`. The Electron
  wrapper in `desktop/` has its own dependencies.
- **3.0 native renderer** — Read [the design](docs/EB-Engine-3.0.md),
  [architecture decisions](docs/adr/) and [Phase 6.7](docs/Phase-6.7.md).
  For River Valley, check [ownership](docs/Phase-6.7.4-review/Agent-Ownership.md)
  before editing. Keep `native/Phase673/` frozen. See
  [film integration](native/Phase6731/README.md) and
  [Study C acceptance criteria](native/Phase674/ACCEPTANCE.md).
  Keep experimental work isolated from the production film.
- Treat `blenderSourceCode[Cycles&Eevee]/` as third-party reference material.
  Quote that path in shell commands. Preserve licenses and attribution.

## Fresh cloud checkout

Use Node.js 22.12 or newer with npm. During setup, allow npm registry access
or provide a populated npm cache. Run these commands from the root.

```sh
node --version
npm ci
npm test
npm run build
```

The root suite uses Node's test runner. For a focused example run
`node --test motion.test.js`. The web build writes to `dist/`. Neither
check requires Electron, a GPU or application credentials.

For interactive work run `npm run dev -- --host 127.0.0.1 --port 5176`.
Open http://127.0.0.1:5176/valley.html in a browser on that machine.
Check for a WebGPU adapter in a secure context before judging the render.
Keep the editor bridge and OpenVDB conversion restricted to localhost.

## Native work on Linux

Good independent tasks include testing sampling math on small synthetic
fixtures, checking metric calculations against committed evidence and
reviewing shader changes against the acceptance criteria. Add a deterministic
test for the behavior you change. For a syntax check without imports or GPU
dispatch, substitute the Python files you edited in this example.

```sh
python3 -m py_compile native/Phase674/Speed/resident.py
```

Inspect scripts for working directory, dependencies and output paths before
running them. Some execute on import or require earlier checkpoints.
Ignored build products, local Results directories and the separate Blender
checkout may be absent. Use fresh output paths. Preserve existing renders,
evidence and caches. Coordinate large jobs and check free space first.

Metal execution and M1 Pro performance validation require a suitable Mac.
For the initial lab see [native setup](native/README.md). For later phases
use the specific phase instructions. A web build or Python syntax check
cannot establish visual parity, GPU speed or film acceptance.

## Handoff

Run relevant tests and `git diff --check`. Report changed paths, exact
commands, results and any missing fixtures or hardware. For Mac-only work,
give the next operator the working directory, command, inputs and expected
comparison. Distinguish new measurements from historical evidence and
leave unverified gates open.
