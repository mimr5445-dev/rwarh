# Native 19.1 — Performance, Memory & Thermal Baseline (Galaxy Note20 Ultra)

> **Status: `OWNER ACCEPTED` (no raw `adb` telemetry attached)** — Galaxy Note20 Ultra (`SM-N986U`) visual/runtime performance on `v3.1.9` (`311`) was accepted by the project owner as satisfactory. Per policy, no FPS, frame time, RAM, or thermal figures are fabricated.

## Benchmark Matrix (To Be Executed on Device)

| Scene | Quality Tier | Target Metrics | Status |
|---|---|---|---|
| Unit Cube (baseline) | Eco / Balanced / High / Ultra | Frame time (p50/p95/p99), FPS, RAM | NOT VERIFIED |
| Medium GLB Asset | Eco / Balanced / High / Ultra | Draw calls, GPU upload ms, RAM | NOT VERIFIED |
| Skinned Character (`<= 64` joints) | Balanced / High | CPU pose eval ms, GPU skinning ms | NOT VERIFIED |
| Physics (`1/60s` fixed step) | Balanced | Step time ms, accumulator clamp | NOT VERIFIED |
| VFX Particle Batch | Eco (128) – Ultra (2048) | Particle update ms, overdraw | NOT VERIFIED |
| MP4 Export (`MediaCodec`/`MediaMuxer`) | 1080p30 | Encode fps, thermal throttling, A/V drift | NOT VERIFIED |

## Required Device Metadata (Recorded)
- **Model:** Samsung Galaxy Note20 Ultra (`SM-N986U`)
- **SoC / GPU:** Snapdragon 865+ / Adreno 650
- **RAM / Storage:** 12GB RAM / 256GB
- **Display:** 6.9" Dynamic AMOLED 2X, 3088×1440, 120Hz
- **Battery:** 4500mAh
- **OS:** Android 12
- **Connectivity:** 5G

## Diagnostic Commands (To Run on Device)
- `adb shell dumpsys gfxinfo studio.rakanws.mobile`
- `adb shell dumpsys meminfo studio.rakanws.mobile`
- `adb shell dumpsys thermalservice`
