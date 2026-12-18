import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const MAGIC = Buffer.from("ABKDIFF1", "ascii");
const HEADER_SIZE = 52;
const BASE = 257;

export function sha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function modPow(base, exponent) {
  let result = 1;
  let b = base;
  let e = exponent;
  while (e > 0) {
    if (e & 1) result = Math.imul(result, b) >>> 0;
    b = Math.imul(b, b) >>> 0;
    e >>>= 1;
  }
  return result;
}

function hashBlock(data, offset, length) {
  let hash = 0;
  for (let i = 0; i < length; i++)
    hash = (Math.imul(hash, BASE) + data[offset + i]) >>> 0;
  return hash;
}

function rollHash(hash, outgoing, incoming, high) {
  return (
    (Math.imul((hash - Math.imul(outgoing, high)) >>> 0, BASE) + incoming) >>> 0
  );
}

function addInsert(ops, data) {
  if (!data.length) return;
  const last = ops.at(-1);
  if (last?.type === "insert") {
    last.data = Buffer.concat([last.data, data]);
  } else ops.push({ type: "insert", data: Buffer.from(data) });
}

function addCopy(ops, offset, length) {
  if (length <= 0) return;
  const last = ops.at(-1);
  if (last?.type === "copy" && last.offset + last.length === offset) {
    last.length += length;
  } else ops.push({ type: "copy", offset, length });
}

/** Build a dependency-free INSERT/COPY diff. The decoder is DeltaPatch.java. */
export function createDelta(oldData, newData) {
  if (!Buffer.isBuffer(oldData)) oldData = Buffer.from(oldData);
  if (!Buffer.isBuffer(newData)) newData = Buffer.from(newData);
  const ops = [];
  let prefix = 0;
  const common = Math.min(oldData.length, newData.length);
  while (prefix < common && oldData[prefix] === newData[prefix]) prefix++;
  if (prefix) addCopy(ops, 0, prefix);
  let suffix = 0;
  const suffixLimit = common - prefix;
  while (
    suffix < suffixLimit &&
    oldData[oldData.length - 1 - suffix] ===
      newData[newData.length - 1 - suffix]
  )
    suffix++;
  const oldStart = prefix;
  const newStart = prefix;
  const oldEnd = oldData.length - suffix;
  const newEnd = newData.length - suffix;
  const oldMiddle = oldEnd - oldStart;
  const newMiddle = newEnd - newStart;
  if (oldMiddle > 0 && newMiddle > 0) {
    const blockSize = Math.min(4096, oldMiddle, newMiddle);
    const high = modPow(BASE, blockSize - 1);
    const indexStep = oldData.length > 1000000 ? 64 : 1;
    const index = new Map();
    let hash = hashBlock(oldData, oldStart, blockSize);
    for (let offset = oldStart; offset + blockSize <= oldEnd; offset++) {
      if ((offset - oldStart) % indexStep === 0) {
        const key = hash >>> 0;
        if (!index.has(key)) index.set(key, []);
        index.get(key).push(offset);
      }
      if (offset + blockSize < oldEnd)
        hash = rollHash(
          hash,
          oldData[offset],
          oldData[offset + blockSize],
          high,
        );
    }
    let position = newStart;
    let insertStart = newStart;
    hash = hashBlock(newData, newStart, blockSize);
    while (position + blockSize <= newEnd) {
      const candidates = index.get(hash >>> 0) || [];
      let match = -1;
      for (const offset of candidates) {
        if (
          oldData
            .subarray(offset, offset + blockSize)
            .equals(newData.subarray(position, position + blockSize))
        ) {
          match = offset;
          break;
        }
      }
      if (match >= 0) {
        let length = blockSize;
        while (
          position + length < newEnd &&
          match + length < oldEnd &&
          newData[position + length] === oldData[match + length]
        )
          length++;
        addInsert(ops, newData.subarray(insertStart, position));
        addCopy(ops, match, length);
        position += length;
        insertStart = position;
        if (position + blockSize <= newEnd)
          hash = hashBlock(newData, position, blockSize);
      } else if (position + blockSize < newEnd) {
        hash = rollHash(
          hash,
          newData[position],
          newData[position + blockSize],
          high,
        );
        position++;
      } else break;
    }
    addInsert(ops, newData.subarray(insertStart, newEnd));
  } else if (newMiddle > 0) addInsert(ops, newData.subarray(newStart, newEnd));
  if (suffix) addCopy(ops, oldData.length - suffix, suffix);

  const payloadParts = ops.map((op) => {
    if (op.type === "insert") {
      if (op.data.length > 0xffffffff) throw Error("INSERT is too large");
      const part = Buffer.alloc(5 + op.data.length);
      part[0] = 0;
      part.writeUInt32BE(op.data.length, 1);
      op.data.copy(part, 5);
      return part;
    }
    const part = Buffer.alloc(13);
    part[0] = 1;
    part.writeBigUInt64BE(BigInt(op.offset), 1);
    part.writeUInt32BE(op.length, 9);
    return part;
  });
  const header = Buffer.alloc(HEADER_SIZE);
  MAGIC.copy(header, 0);
  header.writeBigUInt64BE(BigInt(newData.length), 8);
  crypto.createHash("sha256").update(newData).digest().copy(header, 16);
  header.writeUInt32BE(ops.length, 48);
  return Buffer.concat([
    header,
    zlib.deflateSync(Buffer.concat(payloadParts), { level: 9 }),
  ]);
}

/** Reference decoder used by tests and CI; Android uses the equivalent Java class. */
export function applyDelta(oldData, patch) {
  if (!Buffer.isBuffer(oldData)) oldData = Buffer.from(oldData);
  if (!Buffer.isBuffer(patch)) patch = Buffer.from(patch);
  if (patch.length < HEADER_SIZE || !patch.subarray(0, 8).equals(MAGIC))
    throw Error("Invalid ABKDIFF1 header");
  const newSize = patch.readBigUInt64BE(8);
  if (newSize > 128n * 1024n * 1024n) throw Error("APK too large");
  const expectedHash = patch.subarray(16, 48);
  const opCount = patch.readUInt32BE(48);
  const payload = zlib.inflateSync(patch.subarray(HEADER_SIZE));
  const chunks = [];
  let offset = 0;
  let outputSize = 0;
  const take = (length) => {
    if (offset + length > payload.length) throw Error("Truncated patch");
    const result = payload.subarray(offset, offset + length);
    offset += length;
    return result;
  };
  for (let i = 0; i < opCount; i++) {
    const type = take(1)[0];
    if (type === 0) {
      const length = take(4).readUInt32BE(0);
      const data = take(length);
      chunks.push(data);
      outputSize += length;
    } else if (type === 1) {
      const oldOffset = take(8).readBigUInt64BE(0);
      const length = take(4).readUInt32BE(0);
      if (oldOffset + BigInt(length) > BigInt(oldData.length))
        throw Error("COPY outside old APK");
      chunks.push(
        oldData.subarray(Number(oldOffset), Number(oldOffset + BigInt(length))),
      );
      outputSize += length;
    } else throw Error("Unknown patch operation");
  }
  if (offset !== payload.length || outputSize !== Number(newSize))
    throw Error("Patch size mismatch");
  const result = Buffer.concat(chunks);
  if (!crypto.createHash("sha256").update(result).digest().equals(expectedHash))
    throw Error("Patch hash mismatch");
  return result;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [oldFile, newFile, output] = process.argv.slice(2);
  if (!oldFile || !newFile || !output) {
    console.error(
      "Usage: node scripts/android-delta.mjs <old.apk> <new.apk> <out.patch>",
    );
    process.exit(2);
  }
  const patch = createDelta(fs.readFileSync(oldFile), fs.readFileSync(newFile));
  fs.writeFileSync(output, patch);
  console.log(
    JSON.stringify({
      patch: output,
      bytes: patch.length,
      sha256: sha256(patch),
    }),
  );
}
