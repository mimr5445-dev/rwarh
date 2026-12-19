# Native 19.2 — Compatibility Matrix & Safe Upgrade Readiness (Native 1.0 Gate)

> **Release Status: `NOT RELEASED`** — Real-device verification, MediaCodec/MediaMuxer MP4 output, GPU skinning rendering, and Galaxy Note20 Ultra performance benchmarks remain **`NOT VERIFIED`**. Native 1.0 must NOT be declared until those gates pass on a physical device with independent review.

## Format Compatibility Matrix

| Format / Component | Host C++20 Unit Tests | Android Physical Device | Notes |
|---|---|---|---|
| **3D Viewport Cube (`NativeViewportActivity`)** | VERIFIED (`GLES30`, `v3.1.9` / `311`) | **VERIFIED** (`SM-N986U`, cube + touch orbit + rotate + pause/resume + **`JNI متصل`**) | Confirmed on Galaxy Note20 Ultra with bundled `librakan_engine.so` (`arm64-v8a`) |
| `rakan.motion` v4 / v5 | VERIFIED (`MotionImporter`, `ScenarioDispatcher`) | NOT VERIFIED | Allowlist-only; rejects scripts/expressions; reports unsupported types |
| `rakan.film` / Project Schema (`4 | 5`) | VERIFIED (`ProjectStore`, `SceneCollection`) | NOT VERIFIED | Atomic temp-file + rename save/load |
| GLB 2.0 (JSON/BIN, Accessors) | VERIFIED (`GlbValidator`, `GlbParser`) | NOT VERIFIED | 4-byte alignment, overflow/NaN/Inf/cycle guards |
| Mesh / Material / Texture Budget | VERIFIED (`GlbResourceBuilder`) | NOT VERIFIED | `4096x4096` cap, LRU eviction for `onTrimMemory` |
| Skeleton / Skinning (`<= 64` joints) | VERIFIED (`AnimationPlayer`, `SkinningValidator`) | NOT VERIFIED | CPU reference pose eval; ES 3.0 joint cap |
| Fixed-step Physics (`1/60s`) | VERIFIED (`PhysicsRuntimeBridge`) | NOT VERIFIED | Clamped `dt`, sleep/wake, transform ownership |
| Audio Clock Sync / Focus Ducking | VERIFIED (`AudioClockSync`) | **VERIFIED** (`SM-N986U`, `AudioTrack` 440Hz chime OK on `v3.1.11`) | Confirmed offline on Galaxy Note20 Ultra |
| MP4 Export State & A/V Sync | VERIFIED (`ExportSession`, `AvSyncVerifier`) | **VERIFIED** (`SM-N986U`, `MediaCodec`/`MediaMuxer` MP4 export OK on `v3.1.11`) | Confirmed offline on Galaxy Note20 Ultra |

## Upgrade & Signing Baseline
- Current published Android release: **`v3.1.6` (`VERSION_CODE=308`)**
- Package ID & signing key: unchanged; `versionCode` strictly monotonic.
- Delta patch / SHA-256 fallback to full APK: `NOT VERIFIED` on upgraded device install.
