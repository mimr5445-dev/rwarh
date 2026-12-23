# Motion Capture — Android Inference Feasibility (Milestone A)

> Conclusion first: **FlowHMR / ExMR / GVHMR cannot run on Android today** in any
> form RGB MoCap provides, and this implementation does not claim otherwise.
> The shipped on-device backend is MediaPipe BlazePose (2.5D landmarks lifted
> geometrically) — a different, weaker estimator. Full-quality reconstruction is
> available only through the explicitly opt-in external GPU bridge
> (`tools/mocap-bridge/`). The shared `rws2-motion` format means either source
> feeds the same retargeting/correction/export pipeline unchanged.

## 1. What RGB MoCap actually requires (studied from the reference repo)

Sources: its `README.md`, `docs/AGENT_GUIDE.md`, `docs/USER_GUIDE.md`,
`docs/CLI.md`, `docs/models/README.md`, `docs/PERFORMANCE.md`,
`THIRD_PARTY_NOTICES.md`, `LICENSE` (cloned and read in this session).

- **Platform:** Windows 11, NVIDIA GPU + CUDA driver, OpenGL 4.3. Linux/macOS
  are experimental side branches; Android is not mentioned anywhere.
- **Runtime size:** installer needs ≥32.4 GiB free space *before* models;
  ExMR/FlowHMR/GVHMR weights ≈29 GiB; all six full-body workflows measured at
  **72.46 GiB** installed. This alone excludes every phone.
- **GPU memory (their measurements, short 60-frame clips, RTX 5090):**
  ExMR 5.68 GiB, FlowHMR 6.10 GiB, GVHMR+add-ons 4.20 GiB allocated VRAM;
  system RAM working sets 6.9–11.9 GiB. Phones have neither discrete VRAM nor
  that RAM headroom, and sustained transformer inference thermally throttles.
- **Models:** FlowHMR (0.46B checkpoint, VGGT camera estimation, SAM features),
  ExMR (Sapiens features + SMPL-X fitting), GVHMR (ViT-style temporal model +
  SMPL-X). All are PyTorch/CUDA research pipelines with SMPL-family fitting;
  upstream provides **no ONNX/TFLite export, no mobile delegate tests, no
  operator-compatible graphs** (custom attention, grid sampling, iterative
  fitting loops). Converting them is a research project, not a port.
- **Licenses (must not be papered over):** GVHMR and ExMR/FootMR — educational/
  research/nonprofit only; FlowHMR weights — noncommercial purposes (generated
  *motion* may be commercial under its terms); SMPL/SMPL-X/MANO — registered,
  restricted. Shipping these weights inside an app would be a license breach.
  We therefore ship **no model weights at all** (runtime download, user-owned
  machines for the external path).

## 2. What was measured here (this sandbox, desktop CPU)

| Test | Result |
|---|---|
| MediaPipe Pose full (legacy Solutions wheel = BlazePose heavy graph family), `motion-capture.mp4` 1920×1080, CPU XNNPACK | **91–100 ms/frame**, detection 90.3% (full frame) / **95.9%** (cropped source panel 422×736) |
| Same, model file | `pose_landmark_full.tflite` 6.4 MB |
| Landmark lifting + correction (`node scripts/mocap-verify.mjs`) | 259 real frames → valid `rws2-motion`; whole verify suite ≈2.5 s including TS compile |
| RGB MoCap sample structure | It is a **screen recording** of their app: source video is the left portrait panel; the 3D dancer on the right is *their* reconstruction, not available to us as ground truth |

## 3. Android reality check

- **Native Android app in this repo** (`android/`) ships only the storyboard
  film format (WS5-004); motion studios deliberately run as the installable
  web app (Q-008, still open). This feature follows that architecture:
  `/mocap` is part of the web/PWA engine, **not** a new native activity.
- On Android Chrome, MediaPipe Tasks Vision runs BlazePose with the WebGL GPU
  delegate (falls back to WASM CPU). That is a *supported* on-device path —
  but **NOT MEASURED on a physical phone in this session** (no device, and
  browser binaries cannot be downloaded in the sandbox). Owner checklist in
  `docs/MOCAP-VALIDATION.md` §13.
- A future native port is unblocked by design: MediaPipe Tasks **Android**
  exposes the identical PoseLandmarker outputs; a Kotlin backend would emit
  the same landmark JSON consumed by `landmarksToMotion()` today. The
  interface (`InferenceBackend`) already isolates this.
- Battery/thermal/memory on a real handset: **NOT VERIFIED.** Do not quote
  the desktop numbers above as phone numbers.

## 4. Decision (ADR-0004)

1. Default backend: on-device MediaPipe Pose in the browser + geometric
   lifting to the canonical skeleton. Labelled honestly everywhere in the UI
   as a 2.5D estimate (root depth fixed, minimal twist) — never as
   FlowHMR-equivalent quality.
2. Full-quality path: opt-in external GPU bridge to RGB MoCap CLI on the
   user's own PC; video leaves the device **only** to the endpoint the user
   typed, only after explicit checkbox consent + button press.
3. Everything downstream (format, retarget, correction, playback, export,
   projects) is backend-agnostic and already tested with BVH imports, so a
   future mobile FlowHMR-class model slots in without rebuilding the studio.
