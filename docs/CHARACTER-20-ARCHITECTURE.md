# Character Engine 20 — Hybrid Realistic Architecture (`MIM-217`)

## Purpose
Establishes the core architecture and C++20 contracts for Hybrid Realistic characters without creating parallel systems. All rendering, skinning, audio, persistence, and export reuse existing `engine/` subsystems.

## Approved Paths & Contracts
- **`engine/character/character_contracts.h`**
  - `kCharacterSchemaVersion = 1`
  - `LifecycleState` (`Unloaded`, `Loading`, `Ready`, `Updating`, `Error`)
  - `AssetRef` (content-addressed deduplication key)
  - `CharacterDefinition` (schema/version validation, base mesh + rig + morph targets + materials + default overrides)
  - `CharacterInstance` (runtime state + per-instance overrides)
  - `SharedAssetLibrary` (content-addressed asset deduplication)
- **`engine/tests/character_contracts_test.cpp`** — host C++20 unit tests (`CHARACTER_CONTRACTS_TESTS_PASSED`).

## Reused Existing Subsystems (No Duplication)
- **Scene & Hierarchy:** `engine/core/scene_collection.h`
- **GPU Skinning & Viewport:** `android/src/studio/rakanws/mobile/NativeViewportActivity.java` (GLES30)
- **Audio & Lip-Sync Timing:** `android/src/studio/rakanws/mobile/AndroidAudioPlayer.java` + `engine/core/av_sync_verifier.h`
- **MP4 Export:** `android/src/studio/rakanws/mobile/QuickMp4Exporter.java` (`MediaCodec`/`MediaMuxer`)
- **Versioning & Release:** `version.properties` + `.github/workflows/android-release.yml`

## Lifecycle Flow
`Unloaded` → `Loading` (validate `CharacterDefinition`, resolve `AssetRef` via `SharedAssetLibrary`) → `Ready` → `Updating` (apply `CharacterOverride` deltas) → `Ready`.

## Status
- Architecture & contracts only (`MIM-217`). No claims of finished realistic character assets or generator before later stages (`MIM-218`–`MIM-228`).
