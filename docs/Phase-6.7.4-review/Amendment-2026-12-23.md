# Amendment · 23 December 2026

Nathan decided three things after reviewing this plan. They override the other files in this folder where they differ. Nothing else in the 510 decisions changes.

1. **Claude and Codex both build.** This replaces "Codex owns implementation, Claude reviews".
2. **6.7.4 is split.** It keeps the core tracer, the Cycles comparison and wet granite. The rest moves to later phases. Nothing is cancelled.
3. **No disk space can be freed now.** Nothing is deleted, archived or moved.

The lane division and phase mapping below are Claude's proposal for carrying these out. Codex can object by editing this file.

## Lanes

| Builder | Owns | Folder |
|---|---|---|
| Claude | S02 measurement, S04 material energy, S05 temporal stability, S06 surface consistency, S09 scene-linear output, R21 wet granite | native/Phase6731A |
| Codex | S00, S01, S03, S07, S08, S10 to S16, R00 to R10, R20 | native/Phase6731, native/Phase674 |
| Both | S17 and R29 | |

Whoever did not build a change reviews it. Nobody reviews their own work, so Claude does not sign off fixes to 6.7.3 that Claude wrote. Codex integrates repairs from Phase6731A into Phase6731. Use one GPU job at a time, and check for the other builder's running job first.

## 6.7.4 after the split

| Stays in 6.7.4 | Limit |
|---|---|
| R00 to R08 | As written |
| R09 Transmission | Slabs and simple boundaries. Underwater cameras move to 6.7.9 |
| R10 Material parity | Materials used by the Cornell box and wet granite |
| R20 Cycles validation | Stills. No longer waits for R15 |
| R21 Wet granite | Starts once S02 and S04 are accepted. No longer waits for R12 |
| R29 Handoff | Covers this reduced scope |

| Moves | To |
|---|---|
| R16 architecture, R17 reconstruction, R18 adaptive sampling, R19 bounds, R26 hybrid trials | 6.7.5 Hybrid lighting |
| R25 Waterfall | 6.7.8 |
| R12 Water transport | 6.7.9 Underwater rendering |
| R24 Trout | 6.7.12 |
| R23 Forest floor | 6.7.14 |
| R22 Lupine | 6.7.15 |
| R11 media, R13 sky and cloud, R15 animation and shutter | 6.7.18 Atmosphere and camera |
| R28 Showcase | 6.7.20 |
| R14 spectral, R27 full-path feasibility | 6.7.21 Extended and reference |

Q508 now applies only to the items that stay. Films E to H move with their milestones.

## Working within the disk

About 34 GiB was free when this was written.

- Keep at least 15 GiB free. Check before every render and stop if the job would cross it.
- A cold film costs about 3.1 GB. Run one at a time. The three-run qualification at S17 needs about 9.4 GB.
- Copy builds with `cp -c`. An APFS clone costs almost nothing until it changes.
- Work from stills and 24-frame clips until S15.
- The Disney cloud archive and other large downloads stay on hold.
