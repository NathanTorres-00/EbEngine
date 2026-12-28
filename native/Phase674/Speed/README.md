# Study C performance trials

[Local dashboard](../../Phase6731/Results/SpeedReview/index.html) · [Measured results](measurements.json) · [Original Study C](../ACCEPTANCE.md)

Release E remains production. These are isolated derivatives of the frozen Study C film. Keep its apps and the earlier evidence unchanged. Run commands below in native/Phase6731. The measurements and source are in Git. App bundles, checkpoints and movies stay on this Mac.

## December 27

The original export took 1,206.73 s. The completed cold trial filmStayA1 took **978.62 s**, 228.11 s faster and 78.62 s over budget. It needs another 8.04% reduction in total elapsed time for 15 minutes and 38.69% for 10 minutes. Both numbers are targets. Production qualification remains open.

| Milestone | Measurement | Decision |
|---|---:|---|
| Original | 12.777 s across nine instrumented views | Frozen FieldC Metal sources and executable |
| SwiftCA | 12.040 s | Skip zero contributions, share direct lighting, retain sample budgets |
| SwiftCB | 12.586 s | Set aside tighter camera culling |
| SwiftCC | 10.444 s | Beauty-only shader branches. Excluded from the full run after the slower pilot |
| StayPilotA | 51.19 s for 48 central frames | First choice for a full export |
| StayPilotC | 54.69 s for 48 central frames | Background GPU load was higher |
| filmStayA1 | 16 min 18.62 s | Verified all 1,440 frames and shot 4 recovery |
| filmStayA2 | Interrupted | Clamshell sleep from 15:25:11, then repeated sleep. Stopped in shot four. Three checkpoints retained. No qualification |

The pilot measurements include launching the app and eight separate encoders. They use the existing water cache. The cold film recomputes water, builds the geometry and acceleration structure once and retains them across shots. It resets the temporal guide textures on every cut. Each shot has its own encoder and recoverable checkpoint. All 1,432 eligible frames used animation prepared during the prior GPU submission. Joining and color tagging count toward delivery. Decode and verification follow delivery. Hash-identical water data in both new trial folders were shared after the runs using the engine's APFS clone helper.

The nine PNG pairs for A differed by at most 3/255 per channel. The full decoded movies measured 52.60 dB aggregate PSNR and 0.997628 mean SSIM. The lowest SSIM was 0.976151 at frame 479. The small pair view shows similar foliage and light at this frame. The measurements include independent video compression. A numerical match cannot guarantee identical quality. Background load varied and macOS reported battery power at the start and end of filmStayA1. It is unsafe to attribute the entire difference to code.

## Reproduce

Use fresh alphanumeric tags. The first four commands reproduce the instrumented comparison. The remaining commands build the isolated worker, test eight short intervals and deliver a cold film with a 15 GiB reserve.

```sh
python3 -B ../Phase674/Speed/trial.py FreshBase OpticsStudy 0,1,2,3,4,5,6,7,8 1
python3 -B ../Phase674/Speed/build.py SwiftCFresh trim
python3 -B ../Phase674/Speed/trial.py SwiftCFresh SwiftCFresh 0,1,2,3,4,5,6,7,8 1
python3 -B Tools/compare.py FreshBase SwiftCFresh 2 3 4 5 8
python3 -B ../Phase674/Speed/resident.py StayCFresh SwiftCFresh
python3 -Bu ../Phase674/Speed/sequence.py FreshPilot StayCFresh 6
caffeinate -i python3 -Bu ../Phase674/Speed/deliver.py filmStayFresh FreshPilot
```

To repeat the selected full timing on the existing build, use `caffeinate -i python3 -Bu ../Phase674/Speed/deliver.py filmStayA3 StayPilotA` with the lid open, power connected and other GPU work paused. The screen can idle normally. A lid closure suspends the Mac even under caffeinate. Confirm the power log and an uninterrupted interval separately. load.py reports machine-wide GPU utilization. busy.py prints app-level Metal time deltas for diagnosis. Neither controls other apps.

The combined report is produced by `python3 -B ../Phase674/Speed/report.py filmStayA1` using the fixed study labels. Additional verified films can be appended to that command. It writes local review files and measurements.json. Use a separate checkout to preserve the original reports.
