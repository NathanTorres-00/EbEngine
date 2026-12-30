# Rules every worker follows

- Repo: EB Engine. You work in your own git worktree created from branch
  claude/project-thread-22wwpo. Commit your milestones in your worktree with clear
  messages ending in the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  Do NOT push, do NOT merge, do NOT touch main, do NOT open PRs. The lead merges.
- Do not call any tool whose name starts with mcp__hearthbot__.
- Write only inside the directories you own (listed in your brief) plus
  `native/CloudResearch/Evidence/<your-prefix>-*/` and
  `native/CloudResearch/Experiments/<your-role>/`. Never edit files outside
  native/CloudResearch/. Never edit native/Phase673/. Never delete or rewrite existing data.
  Lead-owned files you must not edit: native/CloudResearch/{README,PROGRESS,EVIDENCE,ADVISOR-*}.md,
  root package.json and package-lock.json.
- Read native/CloudResearch/README.md, EVIDENCE.md and ADVISOR-1.md first.
- Label every number: historical / measured (cloud) / estimated / projected /
  hypothesized / requires-apple-silicon. Never present a Linux CPU timing as an M1 Pro
  GPU timing. Never fabricate measurements, images or screenshots. Keep failed results.
- Environment: Linux x86_64, 4 cores shared by three workers, 15 GiB RAM, no GPU, no Metal.
  Pin benchmarks with `taskset -c <core>` and report medians of >= 5 runs with min/max.
  Keep any single CPU job under ~10 minutes; renders at fixture size (e.g. 512x288).
- No large binaries in Git: committed images are small previews (< ~400 KB each, total
  per worker < ~15 MB). Full outputs go to ignored `out/` folders.
- Every experiment writes Evidence/<id>/result.json following EVIDENCE.md.
- Every piece of code you add has a deterministic test runnable on Linux.
- Time-box: if one approach fails twice the same way, write down why in your notes and
  move to the next item instead of repeating it.
- Before you finish, write `native/CloudResearch/Experiments/<your-role>/HANDOFF.md`:
  what you did, what is measured vs projected, what failed and why, exact commands,
  and what the next agent should do. Then commit. Your final message to the lead is a
  short summary (<= 400 words) with the commit list and anything the lead must know.
