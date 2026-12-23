# Motion Capture — Validation Evidence

Run it any time: `npm run mocap:verify` (exit 0 = all checks pass).
Real-video evidence is regenerated any time with:

```bash
/tmp/mocapvenv/bin/python tools/mediapipe_landmarks.py <video.mp4> \
  --out scripts/.evidence/landmarks.json --fps 30 --start 2 --duration 9 \
  --crop 218,61,422,736   # only for the RGB-MoCap screen-recording sample
```

Status key: **PASS** = measured here · **PARTIAL** = code path implemented and
unit-verified, visual/browser confirmation pending · **NOT VERIFIED** = not
tested in this environment (no browser binary / no Android device / no GPU).

| # | Acceptance criterion | Status | Evidence |
|---|---|---|---|
| 1 | Import real video, full-body person | **PASS** | RGB-MoCap sample `motion-capture.mp4` (screen recording; source panel cropped 218,61,422,736). MediaPipe detected pose in **95.9%** of 270 attempted frames @30fps. |
| 2 | Temporally continuous 3D skeletal animation | **PASS** | 259 lifted frames; max per-frame joint step **49.8°** after continuity limiter (verify §7); format validation passes. Estimate quality limits in MOCAP-FEASIBILITY are real. |
| 3 | Import real humanoid GLB/FBX character | **PARTIAL** | GLB loader + bone collection implemented; tested on synthetic rigs. A **real bundled test character** ships in-repo: `public/mocap/characters/rpm-man.glb` (Ready Player Me/Wolf3D ordinary man, CC-BY-4.0 — see its `ATTRIBUTION.txt`; 67 joints incl. 40 full-chain finger joints, Mixamo-style names). `mocap:verify` §8 confirms it auto-maps completely (0 missing). Not yet seen rendering in a browser (no browser binary in sandbox) — visual confirmation pending owner. FBX import is not implemented (convert to GLB first). **Owner test: `/mocap` → «شخصية رجل GLB تجريبية» → play a motion.** |
| 4 | Map skeleton + rest pose | **PASS** (synthetic) | Auto-mapping complete for Mixamo/UE5/VRM name sets; incompatible skeletons rejected with the missing list; T/A/down rest-pose classification verified on synthetic rigs. |
| 5 | Apply movement to that character | **PASS** (synthetic) / **PARTIAL** (visual) | Bake verified: 90° elbow bend and forward knee lift reproduced on T-, A- and down-pose rigs within tolerance, bone lengths unchanged, root travel scaled by leg-length ratio. Live visual check needs a browser (below). |
| 6 | Video + character in synchronization | **PARTIAL** | Single rAF clock drives pose; `<video>` is seek-synced (drift >0.3s correction) and rate-matched. Not visually verified in sandbox. |
| 7 | Scrub timeline, poses correspond | **PARTIAL** | Scrubber + frame step seek both pose sampler and video element from the same clock; interpolation is slerp/lerp between frames. Not visually verified in sandbox. |
| 8 | Inspect from multiple camera angles | **PARTIAL** | Front/side/rear/top presets + free OrbitControls implemented. Not visually verified in sandbox. |
| 9 | Correct and save foot contacts | **PASS** | Contact detection + manual interval editing + CCD foot lock. Synthetic walk: foot slide **0.930 → 0.357 m/s**. Real dance demo: **0.726 → 0.418 m/s**, jitter **64.1 → 17.9**. Contacts persist in the asset/project. |
| 10 | Export reusable animated character | **PASS** (BVH/JSON) / **PARTIAL** (GLB) | BVH export→import round-trip reproduces FK positions to <1 cm (max err 0.0000 m in test). Motion JSON round-trips through validation. GLB export (baked clip via GLTFExporter) is implemented but **not yet exercised in a browser**. |
| 11 | Close and reopen project | **PARTIAL** | IndexedDB project store (video blob + raw/corrected motion + mapping) and portable JSON export/import implemented; format round-trip unit-verified. Browser persistence not exercised in sandbox. |
| 12 | Saved animation plays without re-inference | **PARTIAL** | By construction: playback consumes the stored asset only. Pending visual confirmation (same browser gap). |
| 13 | Benchmark memory/GPU/CPU/battery/time on Android | **NOT VERIFIED** | Desktop CPU reference only: MediaPipe full @1080p ≈91–100 ms/frame (XNNPACK CPU, this sandbox). No Android device was available; phone numbers must be measured by the owner (checklist below). |

## Bugs the real-video check caught (fixed, with tests)

- **Mirrored left/right:** initial axis map `(-x,-y,-z)` was a reflection
  (det −1). The cropped real-clip axis check (left shoulder world-x > 0 while
  image-right) proved the correct rotation is `(x,-y,-z)`. Fixed in
  `inference.ts`; synthetic lifting test updated to the same convention.
- **Thigh aim bug:** the fitter aimed bones using the joint's own rest offset
  (a lateral placement for thigh/clavicle) instead of the child bone offset;
  knee-lift recovery went 57° vs the known 40°. Fixed; test now reads 40.0°.
- **T-pose retarget axis bug:** plain world-delta transfer bent T-pose elbows
  about the wrong axis (0° instead of 90°). Replaced with anatomical
  bone-frame transfer; T/A/down rigs now all read 90.0°.

## Owner phone checklist (closes the NOT VERIFIED items)

1. Open `/mocap` on the phone (live preview or deployed site). Load the demo
   motion → play → confirm the built-in character dances in sync with the
   timeline; try all camera presets and scrubbing (§6–8, §12).
2. Import a short real video of one person (full body, fixed camera) →
   reconstruct on-device → note wall time, heat, and whether the GPU delegate
   engaged (Console) (§13).
3. Import a real GLB humanoid (e.g. a Mixamo download) → confirm auto-mapping
   or map manually → play → export `.glb` and open it in a glTF viewer (§3, §10).
4. Save the project, close the tab/app, reopen → press play (no progress bar
   should appear) (§11–12).
5. Optional: run the bridge on a PC (`docs/MOCAP.md`) and reconstruct the same
   clip with FlowHMR → compare quality and processing time (§13, Windows GPU).

## Demo asset provenance

`public/mocap/demo-motion.json` (259 frames, 30 fps) was produced in this
session from the RGB-MoCap sample video by cropping its embedded source panel,
running MediaPipe Pose (python, CPU), lifting with `landmarksToMotion()`, and
running the shipped correction pipeline. It is a *generated motion*, not their
proprietary SMPL reconstruction. Slide/jitter before→after are recorded in the
asset's `correctionHistory`.
