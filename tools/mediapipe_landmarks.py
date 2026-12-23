#!/usr/bin/env python3
"""Extract MediaPipe Pose landmarks from a real video (evidence tool).

Used by scripts/mocap-verify.mjs §7 and docs/MOCAP-VALIDATION.md to prove the
browser pipeline in src/mocap/inference.ts on a real clip. The browser uses
the same BlazePose model family via MediaPipe Tasks Vision; this offline
tool uses the legacy Solutions API (same pose_landmarker model weights
family) so evidence can be produced headlessly.

Requirements (pinned, see docs/MOCAP-FEASIBILITY.md):
    pip install "mediapipe==0.10.21" "opencv-python-headless==4.10.0.84" "numpy<2"

Usage:
    python tools/mediapipe_landmarks.py VIDEO.mp4 --out scripts/.evidence/landmarks.json \
        [--fps 30] [--start 0] [--duration 8] [--max-frames 240]

Output JSON: {name, fps, video:{name,width,height,duration,fps},
              frames:[{t, world:[33 pts], image:[33 pts]}], axisCheck:{...}}
`world` = metric hip-centred landmarks (MediaPipe pose_world_landmarks),
`image` = normalized 2D landmarks with visibility.
"""
import argparse
import json
import sys
import time

import cv2
import mediapipe as mp


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("video")
    ap.add_argument("--out", required=True)
    ap.add_argument("--fps", type=float, default=30.0, help="target sampling fps")
    ap.add_argument("--start", type=float, default=0.0, help="start second")
    ap.add_argument("--duration", type=float, default=None, help="seconds to process (default: to end)")
    ap.add_argument("--max-frames", type=int, default=None)
    ap.add_argument("--model-complexity", type=int, default=1, choices=[0, 1, 2])
    ap.add_argument("--crop", default=None, help="x,y,w,h crop before inference (e.g. the source-video panel of a screen recording)")
    args = ap.parse_args()

    cap = cv2.VideoCapture(args.video)
    if not cap.isOpened():
        print(f"ERROR: cannot open {args.video}", file=sys.stderr)
        return 2
    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration = total_frames / src_fps if src_fps else 0.0

    end = args.start + args.duration if args.duration else duration
    out_frames = []
    attempted = 0
    t0 = time.time()
    pose = mp.solutions.pose.Pose(
        static_image_mode=False,
        model_complexity=args.model_complexity,
        smooth_landmarks=True,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    axis_check = None
    frame_idx = args.start * args.fps
    last_t = -1.0
    while True:
        t = frame_idx / args.fps
        if t > end or (args.max_frames and attempted >= args.max_frames):
            break
        src_frame = int(round(t * src_fps))
        cap.set(cv2.CAP_PROP_POS_FRAMES, src_frame)
        ok, frame = cap.read()
        if not ok:
            break
        attempted += 1
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = pose.process(rgb)
        if result.pose_landmarks and result.pose_world_landmarks:
            def pts(landmarks):
                return [
                    {"x": lm.x, "y": lm.y, "z": lm.z, "visibility": getattr(lm, "visibility", 1.0)}
                    for lm in landmarks.landmark
                ]

            world = pts(result.pose_world_landmarks)
            image = pts(result.pose_landmarks)
            out_frames.append({"t": round(float(t - args.start), 4), "world": world, "image": image})
            if axis_check is None and len(world) == 33 and len(image) == 33:
                # Empirical axis-convention evidence (see MOCAP-VALIDATION.md):
                # compare a left-side joint's world X sign against its image X.
                axis_check = {
                    "leftShoulder_world_x": world[11]["x"],
                    "leftShoulder_image_x": image[11]["x"],
                    "rightShoulder_world_x": world[12]["x"],
                    "rightShoulder_image_x": image[12]["x"],
                    "nose_world_y": world[0]["y"],
                    "leftAnkle_world_y": world[27]["y"],
                    "hipCenter_world": [
                        (world[23]["x"] + world[24]["x"]) / 2,
                        (world[23]["y"] + world[24]["y"]) / 2,
                        (world[23]["z"] + world[24]["z"]) / 2,
                    ],
                    "interpretation": (
                        "world y is DOWN (nose y < ankle y when upright, hips ~0); "
                        "world x increases toward image right, which is the "
                        "camera-facing character's LEFT. Hence canonical "
                        "(Y-up, character-left +X, forward +Z toward viewer) = (x,-y,-z), "
                        "as in inference.ts. (-x,-y,-z) would mirror left/right."
                    ),
                }
            last_t = t
        frame_idx += 1.0
        if frame_idx / args.fps - args.start > (duration + 1):
            break
    pose.close()
    cap.release()
    elapsed = time.time() - t0
    payload = {
        "name": args.video.rsplit("/", 1)[-1].rsplit(".", 1)[0],
        "fps": args.fps,
        "video": {"name": args.video.rsplit("/", 1)[-1], "width": width, "height": height, "duration": duration, "fps": src_fps},
        "frames": out_frames,
        "axisCheck": axis_check,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    print(f"video: {width}x{height} @ {src_fps:.2f}fps, {duration:.1f}s")
    print(f"attempted {attempted} frames, detected pose in {len(out_frames)} ({100.0 * len(out_frames) / max(1, attempted):.1f}%)")
    print(f"wall time {elapsed:.1f}s ({elapsed / max(1, attempted) * 1000:.0f} ms/frame attempted)")
    print(f"wrote {args.out}")
    if axis_check:
        print("axisCheck:", json.dumps(axis_check, indent=1)[:1200])
    return 0 if len(out_frames) >= 2 else 1


if __name__ == "__main__":
    raise SystemExit(main())
