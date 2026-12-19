# Character Engine 20 — Hybrid Realistic Architecture (`MIM-217`–`MIM-228`)

## Purpose
Establishes the modular Hybrid Realistic character engine inside `engine/character/` and the native Android 3D Character Editor & Library inside `android/`, reusing existing `engine/` subsystems without creating parallel systems.

## Modules & Reuse Matrix

| Issue | Module | Reused Existing Subsystem |
|---|---|---|
| `MIM-217` | `engine/character/character_contracts.h` | `engine/core/scene_collection.h` |
| `MIM-218` | `engine/character/geometry_core.h` | Original procedural mesh + validation pipeline |
| `MIM-219` | `engine/character/morph_rig.h` | `GeometryCore` (`CharacterMesh`, `computeNormals`, `computeBounds`) |
| `MIM-220` | `engine/character/pbr_material.h` | `engine/renderer/quality_tier.h` (`QualityTier`), GLES 3.0 shaders |
| `MIM-221` | `engine/character/facial_rig.h` | `geometry_core.h` + `morph_rig.h` (neck seam ring + viseme contract) |
| `MIM-222` | `engine/character/humanoid_skinning.h` | `engine/animation/joint_palette.h`, `engine/animation/skinning_validator.h` |
| `MIM-223` | `engine/character/character_animation.h` | `engine/animation/pose_evaluator.h` (`AnimationPlayer`), `TransformOwner` |
| `MIM-224` | `engine/character/modular_appearance.h` | `humanoid_skinning.h` + `pbr_material.h` (Hair Cards primary path) |
| `MIM-225` | `engine/character/character_physics.h` | `engine/physics/physics_runtime_bridge.h`, `engine/physics/collision.h` |
| `MIM-226` | `engine/character/sha256.h`, `rkc_container.h`, `glb_character_bridge.h` | `engine/assets/glb_parser.h`, `engine/assets/glb_validator.h` |
| `MIM-227` | `android/src/studio/rakanws/mobile/Character*.java` + JNI wiring | `NativeEngineBridge.java`, `StudioHubActivity.java`, OpenGL ES 3.0 |
| `MIM-228` | `engine/character/character_lod.h` | `QualityPreset`, `selectLod`, `CharacterEditorHistory` |

## RKC Storage Decision Comparison (`MIM-226`)

| Option | Dedup across characters | Atomic update & rollback | Delta patching | Interchange | Verdict |
|---|---|---|---|---|---|
| Monolithic GLB per character | Poor (duplicates base body/rig) | Rewrite entire file | Poor | Native | Rejected as runtime storage |
| Single monolithic `.rkc` binary archive | Moderate | Rewrite archive on single edit | Poor | Custom | Deferred as optional export bundle |
| **Manifest + content-addressed SHA-256 blobs** | **High (`blobs/<sha256>.bin` stored once)** | **Simple (`.tmp` + `.bak` + atomic rename)** | **Excellent** | **GLB 2.0 bridge** | **Selected** |

## Host Verification & Benchmarks (Linux x86_64, `g++ 12.2.0`, `-std=c++20 -Wall -Wextra -Werror -fno-exceptions`)
- `CHARACTER_PBR_TESTS_PASSED`: VRAM estimate Eco `131,112 B`, Balanced `917,584 B`, High `3,014,736 B` (within tier budgets).
- `CHARACTER_FACIAL_RIG_TESTS_PASSED`: 1,000 morph updates in `18,735 us` host CPU (`~18.7 us/update`); 4 face presets share identical neck seam ring.
- `CHARACTER_SKINNING_RIG_TESTS_PASSED`: 20 bones (`<= kMaxJoints 64`), 1,000 CPU skin passes in `12,551 us` host CPU (`~12.6 us/pass`).
- `CHARACTER_ANIMATION_TESTS_PASSED`: deterministic seek/loop/speed, continuous idle->walk->run cross-fade, upper-body mask, 2-bone IK reach error `< 1e-3`, retargeting across proportions.
- `CHARACTER_MODULAR_APPEARANCE_TESTS_PASSED`: 4-piece outfit (`204 tris`, `10,064 B`), body occlusion bitmask prevents clipping, Hair Cards primary path (strand-based hair remains research-only).
- `CHARACTER_PHYSICS_TESTS_PASSED`: 1,200 fixed steps (20s simulated) in `2,830 us` host CPU (`~2.36 us/step`), zero NaN/Inf, zero ground penetration, distance culling disables secondary chains beyond 15m.
- `CHARACTER_RKC_TESTS_PASSED`: RFC 6234 SHA-256 vectors pass, compact quantized mesh `1,141 B` vs uncompressed GLB `3,124 B` (**~63.5% smaller**), disk dedup + corruption rollback to `.bak` + v0->v1 migration + GLB roundtrip pass in `147 us`.

## Licensing & Provenance
- All geometry, facial morphs, rigs, materials, hair cards, and clothing presets are **original procedural assets** (`Procedural-Original (RakanWS)`). No third-party commercial game assets are included.

## Not Verified (Requires Physical Android Device)
- On-device visual rendering inspection, touch UX ergonomics, and APK upgrade persistence on `SM-N986U` (`NOT VERIFIED`).
- Real mobile GPU memory, FPS, frame-time p95/p99, and thermal throttling under Eco/Balanced/High/Ultra (`NOT VERIFIED`).
- Audio-driven Lip Sync remains intentionally gated behind the tested `VisemeChannel` contract (`MIM-221`).
