import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyDelta, createDelta, sha256 } from "./android-delta.mjs";

const oldData = Buffer.concat([
  Buffer.from("header:old\n"),
  Buffer.alloc(20000, 7),
  Buffer.from("middle-old\n"),
  Buffer.alloc(20000, 11),
  Buffer.from("footer\n"),
]);
const newData = Buffer.concat([
  Buffer.from("header:new\n"),
  Buffer.alloc(20000, 7),
  Buffer.from("middle-new-with-more-data\n"),
  Buffer.alloc(20000, 11),
  Buffer.from("footer\n"),
]);
const patch = createDelta(oldData, newData);
assert.equal(patch.subarray(0, 8).toString("ascii"), "ABKDIFF1");
assert.deepEqual(applyDelta(oldData, patch), newData);
assert.equal(sha256(applyDelta(oldData, patch)), sha256(newData));
assert.throws(() => applyDelta(Buffer.from("wrong"), patch));
const tampered = Buffer.from(patch);
tampered[tampered.length - 1] ^= 1;
assert.throws(() => applyDelta(oldData, tampered));
const identical = createDelta(oldData, oldData);
assert.deepEqual(applyDelta(oldData, identical), oldData);
assert.ok(
  identical.length < oldData.length / 10,
  "identical APK delta should be compact",
);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rakan-delta-"));
try {
  const oldFile = path.join(dir, "old.apk");
  const newFile = path.join(dir, "new.apk");
  fs.writeFileSync(oldFile, oldData);
  fs.writeFileSync(newFile, newData);
  assert.deepEqual(
    applyDelta(
      fs.readFileSync(oldFile),
      createDelta(fs.readFileSync(oldFile), fs.readFileSync(newFile)),
    ),
    newData,
  );
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log("PASS ABKDIFF1 round-trip, compact COPY, and tamper rejection");
