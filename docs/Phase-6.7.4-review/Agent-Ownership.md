# Ownership and independent review

Nathan assigned S05, S06 and S09 to Codex after the [23 December split](Amendment-2026-12-23.md). Codex builds and integrates them in native/Phase6731. Claude retains S02, S04 and R21, and independently reviews the new Codex work. Codex independently checks Claude’s changes. Both share S17 and R29. Keep native/Phase673 frozen.

## Review handoff

See [current findings and commands](../../native/Phase6731/README.md) and [the reference pilot](../../native/Phase674/README.md). Check first-frame resets, rejection and fresh-frame errors, bank projection in motion, unclipped output, sample budgets, source pinning and measured end-to-end timings. Preserve unresolved findings and list any visual disagreements.

Return reproducible commands, fixture hashes, measured results, failed cases, worst-frame pairs, limitations and a machine-readable report. Independently challenge the final speed claim by checking geometry, samples, camera timing, shader flags, fresh simulation, codec, resource use and full decode. Include disagreements with the implementation report.

Keep all writes in your assigned directory. Coordinate GPU time and storage with Codex before large work. Leave existing renders, caches, sources and branches untouched. Do not push, publish, download large assets or delete data. Report any missing access or dependency.

## Integration protocol

1. Codex freezes the input manifest and expected interface. Reviewer checks the inputs independently before reading the implementation verdict.
2. One GPU lane serves official tests. No simultaneous Blender or large GPU job. CPU work may overlap development, then pauses for qualification.
3. Exchange read-only reports keyed by candidate hash. If findings disagree, preserve both, reduce to a reproducible case and rerun the affected tests after correction.
4. If Claude is unavailable, use a separate reviewer with the same fixtures and independent implementation. Continue independent engineering. Keep review pending until someone independent checks the evidence.

Use explicit file selection for local checkpoints. Include reviewed code, tests, small manifests and documentation only. Do not sweep unrelated untracked files into a commit. External delivery, destructive cleanup, paid resources and material artistic compromises require separate authorization.
