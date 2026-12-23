# Motion Capture Studio — User Guide & Backend Protocol

Open **`/mocap`** (hub link «الالتقاط الحركي»). The studio turns a video of a
person into an editable, retargetable 3D animation:

**Video → pose landmarks → 3D skeleton motion → contact correction → retarget
onto a character → synchronized preview → reusable motion asset / BVH / GLB.**

## Workflow

1. **Import video** (left panel). Use a clear full-body shot. Set the assumed
   source fps and trim the segment.
2. **Reconstruct** — pick the backend:
   - *On-device (default):* MediaPipe PoseLandmarker Full/Lite runs locally in
     your browser (GPU delegate when available, else CPU). Nothing is uploaded.
     This is a 2.5D landmark lifting, **not** GVHMR/FlowHMR quality: root depth
     is held at Z=0 and limb twist is minimal. Fast movements, occlusions and
     turning away from camera degrade it.
   - *External GPU (opt-in):* your own PC runs RGB MoCap (see bridge below).
     The checkbox + endpoint are required; the video is sent only to that
     endpoint, only when you press the button.
3. **Review** the character from front/side/rear/top/free cameras, with the
   skeleton overlay. Play/pause, frame-step and scrub — the source video and
   the 3D character stay in sync; the timeline shows frame + timecode.
4. **Correct** (right panel): foot/hand locking, floor alignment, joint limits
   and Gaussian smoothing are applied as a *separate* pass; the raw motion is
   preserved and one click returns to it. Contacts are listed as timeline
   lanes — click a lane to jump, or set manual intervals with
   «تعيين البداية هنا / إنهاء التماس هنا» at the playhead, then
   **تطبيق التصحيح**. Metrics (foot slide, jitter) show before/after.
5. **Character**: pick any of the 28 built-in RWS2 characters, or import your
   own **GLB** humanoid. Bones are auto-recognized (Mixamo/UE/VRM-style names)
   and the rest pose (T/A/down) is detected. If required bones are missing the
   studio refuses to guess — use the bone-mapping editor and save the mapping
   as a reusable profile.
6. **Save / reopen**: projects persist in IndexedDB on this device (video +
   raw motion + corrected motion + mapping + settings). Reopening plays the
   saved animation with **zero inference**. A portable
   `.rws2mocap.json` export/import exists for moving projects between devices
   (re-attach the video after import).
7. **Export**: reusable motion JSON (`*.rws2motion.json`, character-independent),
   BVH (Blender/MMD), or an animated `.glb` when the target is an imported GLB
   character. BVH/JSON files can be re-imported into the studio
   («استيراد BVH» / «فتح حركة JSON»).

## External GPU bridge (full-quality RGB MoCap)

On your Windows PC with RGB MoCap installed:

```bash
python tools\mocap-bridge\rgbmocap_bridge.py --cli C:\RGBMoCap\RGBMoCapCLI.cmd --port 8765
python tools\mocap-bridge\rgbmocap_bridge.py --dry-run   # preview the CLI commands
```

Then in the studio: backend = «GPU خارجي», endpoint = `http://<pc-ip>:8765`,
tick the consent checkbox, press **فحص صحة الجسر**, then reconstruct with
FlowHMR/ExMR/GVHMR. The bridge returns BVH; the studio normalizes it onto the
canonical skeleton (fingers beyond the 21-joint canonical set are dropped in
normalization — re-import the raw BVH elsewhere if you need finger channels).

Protocol: `GET /health` → JSON; `POST /reconstruct` multipart
(`video` file + `config` JSON `{model, fps, personIndex, trim}`) → BVH text.
Binds `127.0.0.1` by default; `--host 0.0.0.0` exposes it on your LAN with no
auth — your network, your call. The bridge was tested here against a stub CLI;
**the real Windows/CUDA run is NOT VERIFIED by us** (no GPU in the sandbox).

## Motion asset format (`rws2-motion` v1)

```jsonc
{
  "format": "rws2-motion", "version": 1,
  "fps": 30,
  "source": { "kind": "mediapipe-pose", "video": {...}, "model": {...} },
  "skeleton": { "id": "rws2-canonical-21", "joints": [ {name,parent,restOffset} ] },
  "frames": [ { "t": 0.0, "root": [x,y,z], "rootQ": [x,y,z,w],
                "q": [[x,y,z,w] x joints], "c": [confidence x joints] } ],
  "contacts": [ { "joint": "footL", "startFrame": 0, "endFrame": 12,
                  "source": "auto|manual", "kind": "foot|hand" } ],
  "correctionHistory": [ { "at", "label", "params", "metrics" } ]
}
```

Coordinate system: metres, Y-up, character faces +Z, right-handed
(character-left = +X) — the same convention as `src/motion/humanoid.ts`.
Validate any file with `validateMotionAsset()` in
`src/mocap/format.ts`; tests live in `scripts/mocap-verify.mjs`
(`npm run mocap:verify`).

## Known limitations (honest list)

- On-device backend is single-person and 2.5D (see above). Multi-person and
  world-space camera motion need the external backend.
- MediaPipe runtime (WASM bundle + model) loads from pinned CDNs
  (jsdelivr `tasks-vision@0.10.14`, Google model storage). Offline devices
  will see a clear load failure, not a fake pose.
- GLB is the importable character format in-browser. FBX characters should be
  converted to GLB (Blender) first; not implemented here.
- Built-in characters export BVH/JSON motion (they are node-rigged groups,
  not skinned glTF joints); animated `.glb` export applies to imported GLB
  characters.
- Object interaction, props in hands, and exact world placement from a
  monocular estimate are approximations. Contact correction can only lock
  what the reconstruction contains.
