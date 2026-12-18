import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyDelta, sha256 } from "./android-delta.mjs";

const script = fileURLToPath(
  new URL("./android-release-metadata.mjs", import.meta.url),
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rakan-release-metadata-"));
try {
  const previous = Buffer.from("previous APK\0".repeat(100));
  const current = Buffer.from("current APK with a new footer\0".repeat(100));
  const previousPath = path.join(dir, "App-v1.0.0.apk");
  const currentPath = path.join(dir, "App-v1.0.1.apk");
  fs.writeFileSync(previousPath, previous);
  fs.writeFileSync(currentPath, current);
  const outDir = path.join(dir, "out");
  const snapshotDir = path.join(dir, "snapshot");
  execFileSync(process.execPath, [
    script,
    "--apk",
    currentPath,
    "--out-dir",
    outDir,
    "--snapshot-dir",
    snapshotDir,
    "--tag",
    "v1.0.1",
    "--version-code",
    "101",
    "--version-name",
    "1.0.1",
    "--repository",
    "example/rakan",
    "--previous-apk",
    previousPath,
    "--previous-tag",
    "v1.0.0",
    "--previous-version-code",
    "100",
    "--previous-version-name",
    "1.0.0",
  ]);
  const manifest = JSON.parse(
    fs.readFileSync(path.join(outDir, "update.json"), "utf8"),
  );
  assert.equal(manifest.schema, 1);
  assert.equal(manifest.patch.baseSha256, sha256(previous));
  assert.equal(manifest.patch.fromVersionCode, 100);
  const patch = fs.readFileSync(path.join(outDir, manifest.patch.name));
  assert.deepEqual(applyDelta(previous, patch), current);
  assert.equal(manifest.apk.sha256, sha256(current));
  assert.deepEqual(
    fs.readFileSync(path.join(outDir, manifest.apk.name)),
    current,
    "full APK must be included in release assets",
  );
  const checksumLines = fs
    .readFileSync(path.join(outDir, "checksums.txt"), "utf8")
    .trim()
    .split("\n");
  assert.equal(checksumLines.length, 3);
  for (const name of [
    manifest.apk.name,
    manifest.patch.name,
    "update.json",
    "checksums.txt",
    `${manifest.apk.name}.sha256`,
  ])
    assert.ok(
      fs.existsSync(path.join(snapshotDir, name)),
      `missing snapshot ${name}`,
    );
  assert.deepEqual(
    fs.readFileSync(path.join(snapshotDir, manifest.apk.name)),
    current,
  );
  assert.throws(() =>
    execFileSync(
      process.execPath,
      [
        script,
        "--apk",
        currentPath,
        "--out-dir",
        path.join(dir, "rejected"),
        "--tag",
        "v1.0.1",
        "--version-code",
        "100",
        "--version-name",
        "1.0.1",
        "--repository",
        "example/rakan",
        "--previous-apk",
        previousPath,
        "--previous-tag",
        "v1.0.0",
        "--previous-version-code",
        "100",
        "--previous-version-name",
        "1.0.0",
      ],
      { stdio: "pipe" },
    ),
  );
  console.log(
    "PASS release manifest, checksums, snapshot, delta base, and version rejection",
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
