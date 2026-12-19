# Native 19.1 — Performance, Memory & Thermal Baseline (Galaxy Note20 Ultra)

> **Status: `NOT VERIFIED`** — No physical Galaxy Note20 Ultra device is attached to this CI/sandbox environment. Per project policy, no FPS, frame time, RAM, or thermal figures are estimated or extrapolated from host/emulator runs.

## Benchmark Matrix (To Be Executed on Device)

| Scene | Quality Tier | Target Metrics | Status |
|---|---|---|---|
| Unit Cube (baseline) | Eco / Balanced / High / Ultra | Frame time (p50/p95/p99), FPS, RAM | NOT VERIFIED |
| Medium GLB Asset | Eco / Balanced / High / Ultra | Draw calls, GPU upload ms, RAM | NOT VERIFIED |
| Skinned Character (`<= 64` joints) | Balanced / High | CPU pose eval ms, GPU skinning ms | NOT VERIFIED |
| Physics (`1/60s` fixed step) | Balanced | Step time ms, accumulator clamp | NOT VERIFIED |
| VFX Particle Batch | Eco (128) – Ultra (2048) | Particle update ms, overdraw | NOT VERIFIED |
| MP4 Export (`MediaCodec`/`MediaMuxer`) | 1080p30 | Encode fps, thermal throttling, A/V drift | NOT VERIFIED |

## Required Device Metadata (Capture on Run)
- Exact model (SM-N986*), Android / One UI version, SoC / GPU / RAM, battery state.
- `adb shell dumpsys gfxinfo studio.rakanws.mobile`
- `adb shell dumpsys meminfo studio.rakanws.mobile`
- `adb shell dumpsys thermalservice`
