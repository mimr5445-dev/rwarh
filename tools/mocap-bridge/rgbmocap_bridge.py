#!/usr/bin/env python3
"""RWS2 Mocap external-GPU bridge (opt-in, local/LAN only).

Runs on the user's own Windows PC next to RGB MoCap. The RWS2 Motion Capture
Studio (external backend) POSTs a video here; this bridge runs the RGB MoCap
CLI (`reconstruct` + BVH `export`) with the selected model and returns the
BVH text. The studio then imports/normalizes the BVH through the same
pipeline as any other source (src/mocap/format.ts + retarget.ts), so
correction/retarget/export all work identically.

Protocol (see docs/MOCAP.md):
  GET  /health      -> {"ok": true, "detail": "...", "cli": "...", "models": [...]}
  POST /reconstruct -> multipart/form-data:
                         video: file
                         config: JSON {"model": "flowhmr|exmr|gvhmr",
                                       "fps": 30, "personIndex": 1,
                                       "trim": {"inSec":0,"outSec":10}}
                       Response: BVH text (text/plain) on success,
                                 JSON {"error": "..."} with HTTP status on failure.

Security stance: binds 127.0.0.1 by default. Binding to a LAN address is an
explicit operator choice (--host). There is no auth — do not expose this
beyond your own network. Stdlib only; no pip installs required.

Usage:
  python rgbmocap_bridge.py --cli C:\\RGBMoCap\\RGBMoCapCLI.cmd --port 8765
  python rgbmocap_bridge.py --dry-run   # print the CLI commands it would run, then exit
"""
import argparse
import json
import mimetypes
import os
import subprocess
import sys
import tempfile
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODELS = ("flowhmr", "exmr", "gvhmr")


def run_cmd(args, timeout):
    proc = subprocess.run(
        args, capture_output=True, text=True, timeout=timeout,
        encoding="utf-8", errors="replace",
    )
    return proc


def reconstruct_bvh(cli_cmd, video_path, model, fps, person_index, workdir, timeout, dry_run=False):
    """Run RGBMoCap CLI reconstruct + BVH export; return (bvh_text, used_commands)."""
    project_dir = os.path.join(workdir, f"project-{uuid.uuid4().hex[:8]}")
    os.makedirs(project_dir, exist_ok=True)
    commands = []
    if os.name == "nt" and cli_cmd.lower().endswith((".cmd", ".bat")):
        shell_prefix = ["cmd", "/c"]
    else:
        shell_prefix = []
    reconstruct_cmd = shell_prefix + [cli_cmd, "reconstruct", video_path,
                                      "--model", model, "--project", project_dir]
    if person_index and int(person_index) != 1:
        reconstruct_cmd += ["--person", str(person_index)]
    commands.append(reconstruct_cmd)
    if dry_run:
        return None, commands
    proc = run_cmd(reconstruct_cmd, timeout)
    if proc.returncode != 0:
        raise RuntimeError(
            f"RGB MoCap reconstruct failed (exit {proc.returncode}):\n"
            f"{(proc.stderr or proc.stdout or '')[-2000:]}"
        )
    out_bvh = os.path.join(workdir, f"motion-{uuid.uuid4().hex[:8]}.bvh")
    export_cmd = shell_prefix + [cli_cmd, "export", project_dir, "--model", model,
                                 "--format", "bvh", "--output", out_bvh]
    commands.append(export_cmd)
    proc = run_cmd(export_cmd, timeout)
    if proc.returncode != 0:
        raise RuntimeError(
            f"RGB MoCap BVH export failed (exit {proc.returncode}):\n"
            f"{(proc.stderr or proc.stdout or '')[-2000:]}"
        )
    with open(out_bvh, encoding="utf-8", errors="replace") as fh:
        return fh.read(), commands


def parse_multipart(body: bytes, content_type: str):
    """Minimal multipart/form-data parser (stdlib has no public API for this)."""
    boundary = None
    for part in content_type.split(";"):
        part = part.strip()
        if part.startswith("boundary="):
            boundary = part[len("boundary="):].strip().strip('"')
    if not boundary:
        raise ValueError("missing multipart boundary")
    delimiter = ("--" + boundary).encode()
    fields = {}
    files = {}
    for segment in body.split(delimiter):
        if not segment or segment in (b"--\r\n", b"--"):
            continue
        segment = segment.removeprefix(b"\r\n")
        header_blob, sep, data = segment.partition(b"\r\n\r\n")
        if not sep:
            continue
        data = data.removesuffix(b"\r\n")
        headers = {}
        for line in header_blob.decode("utf-8", "replace").split("\r\n"):
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()
        disposition = headers.get("content-disposition", "")
        params = {}
        for item in disposition.split(";"):
            item = item.strip()
            if "=" in item:
                k, v = item.split("=", 1)
                params[k.strip()] = v.strip().strip('"')
        name = params.get("name")
        if not name:
            continue
        if "filename" in params:
            files[name] = (params.get("filename", "video"), data, headers.get("content-type", ""))
        else:
            fields[name] = data.decode("utf-8", "replace")
    return fields, files


class BridgeState:
    def __init__(self, cli_cmd, timeout, dry_run=False):
        self.cli_cmd = cli_cmd
        self.timeout = timeout
        self.dry_run = dry_run
        self.jobs = 0


def make_handler(state: BridgeState):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            sys.stderr.write("[bridge] " + (fmt % args) + "\n")

        def send_json(self, status, payload):
            body = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path.rstrip("/") == "/health":
                cli_ok = bool(state.cli_cmd) and (
                    os.path.exists(state.cli_cmd) or state.dry_run
                )
                self.send_json(200, {
                    "ok": cli_ok or state.dry_run,
                    "detail": "RGB MoCap CLI found" if cli_ok else f"CLI not found at {state.cli_cmd!r}",
                    "cli": state.cli_cmd,
                    "models": list(MODELS),
                    "dryRun": state.dry_run,
                    "startedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                })
            else:
                self.send_json(404, {"error": "not found"})

        def do_POST(self):
            if self.path.rstrip("/") != "/reconstruct":
                self.send_json(404, {"error": "not found"})
                return
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length <= 0 or length > 2 * 1024 * 1024 * 1024:
                self.send_json(400, {"error": "invalid Content-Length"})
                return
            body = self.rfile.read(length)
            try:
                fields, files = parse_multipart(body, self.headers.get("Content-Type", ""))
            except Exception as exc:  # noqa: BLE001 - surface to operator
                self.send_json(400, {"error": f"bad multipart body: {exc}"})
                return
            if "video" not in files:
                self.send_json(400, {"error": "missing 'video' file field"})
                return
            config = {}
            if fields.get("config"):
                try:
                    config = json.loads(fields["config"])
                except Exception as exc:  # noqa: BLE001
                    self.send_json(400, {"error": f"bad config JSON: {exc}"})
                    return
            model = str(config.get("model") or "flowhmr").lower()
            if model not in MODELS:
                self.send_json(400, {"error": f"unknown model {model!r}; expected one of {MODELS}"})
                return
            state.jobs += 1
            filename, data, _ctype = files["video"]
            suffix = os.path.splitext(filename)[1] or ".mp4"
            if not suffix.startswith(".") or len(suffix) > 6:
                suffix = ".mp4"
            tmpdir = tempfile.mkdtemp(prefix="rws2-bridge-")
            video_path = os.path.join(tmpdir, f"input{suffix}")
            with open(video_path, "wb") as fh:
                fh.write(data)
            self.log_message("reconstruct model=%s bytes=%d file=%s", model, len(data), filename)
            try:
                bvh_text, commands = reconstruct_bvh(
                    state.cli_cmd, video_path, model,
                    config.get("fps", 30), config.get("personIndex", 1),
                    tmpdir, state.timeout, dry_run=state.dry_run,
                )
            except subprocess.TimeoutExpired:
                self.send_json(504, {"error": "RGB MoCap timed out"})
                return
            except Exception as exc:  # noqa: BLE001 - operator sees the CLI error verbatim
                self.send_json(502, {"error": str(exc)})
                return
            if state.dry_run:
                self.send_json(200, {"dryRun": True, "commands": [" ".join(c) for c in commands]})
                return
            encoded = bvh_text.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("X-RWS2-Model", model)
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)

    return Handler


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cli", default=os.environ.get("RGBMOCAP_CLI", r"C:\RGBMoCap\RGBMoCapCLI.cmd"),
                    help="path to RGBMoCapCLI.cmd (or set RGBMOCAP_CLI)")
    ap.add_argument("--host", default="127.0.0.1", help="bind host (default localhost only)")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--timeout", type=int, default=3600, help="per-command timeout seconds")
    ap.add_argument("--dry-run", action="store_true", help="print planned CLI commands against a dummy video and exit")
    args = ap.parse_args()

    if args.dry_run:
        with tempfile.TemporaryDirectory() as tmp:
            _text, commands = reconstruct_bvh(
                args.cli, os.path.join(tmp, "clip.mp4"), "flowhmr", 30, 1, tmp, 60, dry_run=True,
            )
            for cmd in commands:
                print(" ".join(f'"{c}"' if " " in c else c for c in cmd))
            print(f"# multipart content-type example: {mimetypes.guess_type('clip.mp4')[0]}")
            return 0

    if not os.path.exists(args.cli):
        print(f"ERROR: RGB MoCap CLI not found at {args.cli!r}. Install RGB MoCap first or pass --cli.", file=sys.stderr)
        print("The bridge is useless without it; refusing to pretend otherwise.", file=sys.stderr)
        return 2

    state = BridgeState(args.cli, args.timeout)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(state))
    print(f"RWS2 mocap bridge on http://{args.host}:{args.port}  (cli={args.cli})")
    print("POST /reconstruct with multipart video+config. Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
