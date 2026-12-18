import fs from "node:fs";
import path from "node:path";
import { createDelta, sha256 } from "./android-delta.mjs";

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i];
  if (!key.startsWith("--") || i + 1 >= process.argv.length)
    throw Error(`Invalid argument: ${key}`);
  args[key.slice(2)] = process.argv[i + 1];
}
for (const key of [
  "apk",
  "out-dir",
  "tag",
  "version-code",
  "version-name",
  "repository",
])
  if (!args[key]) throw Error(`Missing --${key}`);

const apkPath = path.resolve(args.apk);
const outDir = path.resolve(args["out-dir"]);
const snapshotDir = args["snapshot-dir"]
  ? path.resolve(args["snapshot-dir"])
  : null;
const apk = fs.readFileSync(apkPath);
const apkName = path.basename(apkPath);
const tag = args.tag;
const versionCode = Number(args["version-code"]);
const versionName = args["version-name"];
if (!Number.isSafeInteger(versionCode) || versionCode <= 0)
  throw Error("Invalid versionCode");
if (!/^\d+\.\d+\.\d+$/.test(versionName))
  throw Error("VERSION_NAME must use X.Y.Z");
if (tag !== `v${versionName}`) throw Error("Release tag must be vX.Y.Z");
if (apkName !== `App-v${versionName}.apk`)
  throw Error(`APK must be named App-v${versionName}.apk`);
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(args.repository))
  throw Error("Invalid GitHub repository");
fs.mkdirSync(outDir, { recursive: true });
if (snapshotDir) fs.mkdirSync(snapshotDir, { recursive: true });
// The full APK is a release asset too; the snapshot copy alone is not enough.
fs.copyFileSync(apkPath, path.join(outDir, apkName));

const baseUrl = `https://github.com/${args.repository}/releases/download/${tag}`;
const apkMeta = {
  name: apkName,
  url: `${baseUrl}/${apkName}`,
  sha256: sha256(apk),
  size: apk.length,
};
let patchMeta = null;
let patchPath = null;
if (args["previous-apk"]) {
  if (
    !args["previous-tag"] ||
    !args["previous-version-code"] ||
    !args["previous-version-name"]
  )
    throw Error("Previous release metadata is incomplete");
  const previousPath = path.resolve(args["previous-apk"]);
  const previous = fs.readFileSync(previousPath);
  const previousTag = args["previous-tag"];
  const previousVersionCode = Number(args["previous-version-code"]);
  const previousVersionName = args["previous-version-name"];
  if (
    !Number.isSafeInteger(previousVersionCode) ||
    previousVersionCode <= 0 ||
    previousVersionCode >= versionCode
  )
    throw Error("VERSION_CODE must increase over the previous release");
  if (!previousVersionName || !/^v\d+\.\d+\.\d+$/.test(previousTag))
    throw Error("Invalid previous release tag or versionName");
  const patchName = `update-from-${previousTag}-to-${tag}.patch`;
  const patch = createDelta(previous, apk);
  patchPath = path.join(outDir, patchName);
  fs.writeFileSync(patchPath, patch);
  patchMeta = {
    name: patchName,
    url: `${baseUrl}/${patchName}`,
    sha256: sha256(patch),
    size: patch.length,
    baseSha256: sha256(previous),
    fromVersionName: previousVersionName,
    fromVersionCode: previousVersionCode,
  };
}
const manifest = {
  schema: 1,
  versionCode,
  versionName,
  tag,
  apk: apkMeta,
  patch: patchMeta,
};
const manifestPath = path.join(outDir, "update.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
const apkHashPath = path.join(outDir, `${apkName}.sha256`);
fs.writeFileSync(apkHashPath, `${apkMeta.sha256}  ${apkName}\n`);
const checksumInputs = [
  [apkPath, apkName],
  ...(patchPath ? [[patchPath, patchMeta.name]] : []),
  [manifestPath, "update.json"],
];
const checksums =
  checksumInputs
    .map(([file, name]) => {
      const data = fs.readFileSync(file);
      return `${sha256(data)}  ${data.length}  ${name}`;
    })
    .join("\n") + "\n";
const checksumsPath = path.join(outDir, "checksums.txt");
fs.writeFileSync(checksumsPath, checksums);

if (snapshotDir) {
  const releaseFiles = [
    [apkPath, apkName],
    ...(patchPath ? [[patchPath, patchMeta.name]] : []),
    [manifestPath, "update.json"],
    [checksumsPath, "checksums.txt"],
    [apkHashPath, `${apkName}.sha256`],
  ];
  for (const [source, name] of releaseFiles)
    fs.copyFileSync(source, path.join(snapshotDir, name));
}
console.log(
  JSON.stringify(
    { apk: apkMeta, patch: patchMeta, checksums: "checksums.txt" },
    null,
    2,
  ),
);
