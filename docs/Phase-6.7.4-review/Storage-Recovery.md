# Storage and recovery

## First inventory

Read-only snapshot of native/Phase67* in decimal GB using a single du invocation. Totals count shared hard-linked data once. Available disk space fluctuated between 32 and 33 GiB. Verify it again before any run.

| Tree | Counted GB | Master paths | Shot checkpoint paths |
|---|---|---|---|
| Phase67 | 11.58 | 6 | 0 |
| Phase671 | 24.81 | 10 | 80 |
| Phase672 | 7.76 | 3 | 24 |
| Phase673 | 13.96 | 4 | 32 |
| Combined | 58.11 | 23 | 136 |

The agreed working target is 50 GB. A return to 50 requires about 8.11 GB in counted savings. Aim for 40 GB active before starting larger trials. Three additional 6.7.3-sized runs with independent flow, checkpoints and masters could need roughly 9.4 GB before diagnostics. Estimate each batch with measured asset size, temporary files, held controls and interruptions. Do not assume three pairs fit in that space.

[File list for review](Storage-inventory.csv) covers the named masters, shot checkpoints, flow files and other files of at least 100 MB. It is a preliminary path inventory. Logical sizes include aliases. Shared path groups do not prove recoverable disk space. No removals are authorized by this plan.

## Recovery sequence

1. Preserve originals, code, licensing records, all masters, benchmark summaries, matched evidence and known-good restoration inputs. Review links outside the phase folders.
2. Audit the 80 Phase671 checkpoint paths first. The paths total approximately 9.76 GB logically, including shared files. Verify each master's hash, decode, exact frame intervals, source configuration and recovery test before considering retirement. Retiring checkpoints can remove shot-level resume. Existing Phase67 shots are already gone.
3. Compare flow by cryptographic content hash, simulation settings, format and rebuild recipe. Verify aliases, mutability and independent recovery. A duplicate path alone provides no savings. Keep cold regeneration independent of deduplication.
4. Present exact proposed paths, unique allocated bytes, consequences and recovery options for approval. Re-measure after any separately approved change. Where an external library is available, verify a copied archive and restore a sample before proposing source retirement.
5. Reserve space for active jobs and partial writes. Keep the Disney archive, new large assets and full benchmarks pending until storage fits or the user approves expansion. Continue small fixtures and planning independently.

## Target allocation

Allow 3 GB for active builds, 8 for optimized assets, 5 for shared simulation, 5 for benchmark evidence, 6 for current masters, 5 for references, 8 for temporary work and 10 contingency. Historical content needs a reviewed archive plan. Record logical size, allocated size and actual free space separately.
