#!/usr/bin/env node
/**
 * فاحص الفهرس المركزي (M0.4 / MIM-33).
 *
 * يقرأ docs/inventory/index.json ويتحقق من:
 *  1. اكتمال الحقول وصحتها حسب النوع (unit / asset / test / repo).
 *  2. تفرد المعرّفات، وتفرد المسارات في unit و test.
 *  3. وجود كل مسار مذكور فعلًا (ملف أو مجلد).
 *  4. تغطية كل ملف في مجلدات الجذر المعلنة (لا عنصر غير مفهرس).
 *  5. تغطية كل ملفات docs/*.md وملفات الجذر *.md في docs/INDEX.md.
 *  6. عدم تكرار أسماء ملفات المستندات.
 *  7. سلامة الروابط النسبية داخل كل ملفات Markdown.
 *
 * بلا اعتماديات خارجية. التشغيل: npm run inventory:check
 * يخرج 0 عند النجاح، 1 عند أي خطأ. التحذيرات لا تُفشل.
 */
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, normalize, sep } from "node:path";

const ROOT = process.cwd();
const INDEX_PATH = "docs/inventory/index.json";
const DOCS_INDEX = "docs/INDEX.md";
const REQUIRED_FIELDS = ["id", "kind", "version", "scope", "description", "deps", "status"];
const KINDS = new Set(["unit", "asset", "test", "repo"]);

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

/** قائمة الملفات المتعقَّبة + غير المتعقَّبة غير المتجاهَلة. */
function listFiles() {
  try {
    const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    return [...new Set(tracked.split("\n").map((s) => s.trim()).filter(Boolean))];
  } catch {
    const walk = (dir) => {
      const out = [];
      for (const name of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        if (name.name === "node_modules" || name.name === ".git" || name.name === ".next") continue;
        const rel = dir ? `${dir}/${name.name}` : name.name;
        if (name.isDirectory()) out.push(...walk(rel));
        else out.push(rel);
      }
      return out;
    };
    return walk("");
  }
}

const toPosix = (p) => p.split(sep).join("/");
const isDirPath = (p) => p.endsWith("/");
const existsPath = (p) => existsSync(join(ROOT, p.replace(/\/$/, "")));

/** هل يغطي هذا الصف الملف المعطى؟ */
function coversEntry(entry, file) {
  const own = entry.path;
  if (own) {
    const o = toPosix(own);
    if (o === file) return true;
    if (isDirPath(o) && file.startsWith(o)) return true;
  }
  for (const c of entry.covers ?? []) {
    const cc = toPosix(c);
    if (cc === file) return true;
    if (isDirPath(cc) && file.startsWith(cc)) return true;
  }
  return false;
}

function loadIndex() {
  if (!existsSync(join(ROOT, INDEX_PATH))) {
    err(`لا يوجد ملف الفهرس: ${INDEX_PATH}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(join(ROOT, INDEX_PATH), "utf8"));
  } catch (e) {
    err(`الفهرس ليس JSON صالحًا (${INDEX_PATH}): ${e.message}`);
    return null;
  }
}

function checkEntries(index) {
  const entries = Array.isArray(index.entries) ? index.entries : [];
  if (!entries.length) err("الفهرس لا يحتوي أي صف في entries");

  const ids = new Map();
  const unitPaths = new Map();

  for (const entry of entries) {
    const id = entry.id ?? "(بلا معرّف)";
    for (const field of REQUIRED_FIELDS) {
      if (!(field in entry)) err(`${id}: الحقل الإلزامي «${field}» غائب`);
    }
    if (entry.kind && !KINDS.has(entry.kind)) err(`${id}: نوع غير معروف «${entry.kind}»`);
    if (!Array.isArray(entry.deps)) err(`${id}: deps يجب أن تكون مصفوفة (فارغة إن لا اعتماديات)`);

    if (ids.has(entry.id)) err(`معرّف مكرر: ${entry.id} (في ${ids.get(entry.id)} و${entry.path ?? entry.ref})`);
    ids.set(entry.id, entry.path ?? entry.ref);

    if (entry.kind === "repo") {
      if (!entry.ref) {
        err(`${id}: نوع repo يحتاج ref (رابط أو مسار محلي)`);
      } else if (!/^https?:\/\//.test(entry.ref) && !existsPath(entry.ref)) {
        err(`${id}: المسار المحلي في ref غير موجود: ${entry.ref}`);
      }
      if (entry.path) warn(`${id}: نوع repo لا يستخدم path (استخدم ref)`);
      continue;
    }

    if (!entry.path) {
      err(`${id}: الحقل path إلزامي لنوع ${entry.kind}`);
      continue;
    }
    if (!existsPath(entry.path)) {
      err(`${id}: المسار المذكور غير موجود: ${entry.path}`);
    }

    if (entry.kind === "unit" || entry.kind === "test") {
      const p = toPosix(entry.path);
      if (unitPaths.has(p)) err(`مسار مكرر في ${entry.kind}: ${p} (${unitPaths.get(p)} و${id})`);
      unitPaths.set(p, id);
    }
  }

  // اعتماديات لا تشير إلى معرّف موجود
  for (const entry of entries) {
    for (const dep of entry.deps ?? []) {
      if (!ids.has(dep) && dep !== "U-ANDROID") err(`${entry.id}: اعتمادية على معرّف غير مفهرس: ${dep}`);
    }
  }

  return entries;
}

function checkCoverage(index, entries, files) {
  const roots = index.coverageRoots ?? [];
  const excluded = (index.excludedFromCoverage ?? []).map((e) => toPosix(e.path));
  const isExcluded = (f) => excluded.some((x) => (isDirPath(x) ? f.startsWith(x) : f === x));

  const covered = (file) => entries.some((e) => coversEntry(e, file));

  let checked = 0;
  for (const file of files) {
    const inRoot = roots.some((r) => file === r || file.startsWith(`${r.replace(/\/$/, "")}/`));
    if (!inRoot || isExcluded(file)) continue;
    checked += 1;
    if (!covered(file)) err(`عنصر غير مفهرس: ${file} (أضفه إلى ${INDEX_PATH} أو إلى covers) أو استثنِه بسبب`);
  }
  return checked;
}

function checkDocsIndex(entries, files) {
  if (!existsSync(join(ROOT, DOCS_INDEX))) {
    err(`لا يوجد ${DOCS_INDEX}`);
    return { docsChecked: 0 };
  }
  const idx = readFileSync(join(ROOT, DOCS_INDEX), "utf8");

  const docs = files.filter((f) => f.startsWith("docs/") && f.endsWith(".md"));
  const rootMd = files.filter((f) => !f.includes("/") && f.endsWith(".md"));
  const missing = [];
  for (const f of [...docs, ...rootMd]) {
    if (f === DOCS_INDEX) continue;
    const name = f.split("/").pop();
    if (!idx.includes(f) && !idx.includes(name)) missing.push(f);
  }
  if (missing.length) err(`مستندات غير مذكورة في ${DOCS_INDEX}: ${missing.join(" ، ")}`);

  // تكرار أسماء ملفات المستندات: تحذير لا خطأ (README داخل مجلدين مشروع)،
  // والخطأ فقط إذا تكرر الاسم نفسه في المجلد نفسه.
  const seen = new Map();
  for (const f of docs) {
    const name = f.split("/").pop();
    const dir = f.slice(0, f.length - name.length);
    if (seen.has(name)) {
      const prev = seen.get(name);
      const prevDir = prev.slice(0, prev.length - prev.split("/").pop().length);
      if (prevDir === dir) err(`اسم مستند مكرر في المجلد نفسه: ${f} و${prev}`);
      else warn(`اسم مستند متكرر في مجلدين (مقبول): ${name} — ${prev} و${f}`);
    }
    seen.set(name, f);
  }

  // كل صف في الفهرس يجب أن يُشار إليه من INDEX.md (عناية بالصفوف المرجعية فقط تتحذير)
  for (const e of entries) {
    if (e.kind === "repo" && !idx.includes(e.ref ?? "")) {
      warn(`${e.id}: المستودع ${e.ref} غير مذكور في ${DOCS_INDEX} — وثّقه`);
    }
  }

  return { docsChecked: docs.length + rootMd.length };
}

function checkLinks(files) {
  const md = files.filter((f) => f.endsWith(".md"));
  let linkCount = 0;
  for (const file of md) {
    let text;
    try {
      text = readFileSync(join(ROOT, file), "utf8");
    } catch {
      continue;
    }
    const base = dirname(file);
    const re = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = re.exec(text))) {
      const target = m[1].trim();
      if (!target || target.startsWith("#")) continue;
      if (/^[a-z]+:/i.test(target)) continue; // http, https, mailto
      linkCount += 1;
      const clean = decodeURI(target.split("#")[0]);
      if (!clean) continue;
      const resolved = toPosix(normalize(join(base, clean)));
      if (!existsSync(join(ROOT, resolved))) err(`رابط مكسور في ${file}: ${target}`);
    }
  }
  return linkCount;
}

function main() {
  const files = listFiles();
  if (!files.length) {
    console.error("تعذّر قراءة قائمة الملفات (لا git ولا مجلد مقروء).");
    process.exit(1);
  }

  const index = loadIndex();
  let entries = [];
  let checkedFiles = 0;
  let docsChecked = 0;
  let linkCount = 0;

  if (index) {
    entries = checkEntries(index);
    checkedFiles = checkCoverage(index, entries, files);
    ({ docsChecked } = checkDocsIndex(entries, files));
    linkCount = checkLinks(files);
  }

  const byKind = entries.reduce((acc, e) => ({ ...acc, [e.kind]: (acc[e.kind] ?? 0) + 1 }), {});
  const counts = ["unit", "asset", "test", "repo"]
    .map((k) => `${k}=${byKind[k] ?? 0}`)
    .join(" · ");

  console.log("── فحص الفهرس المركزي ──");
  console.log(`الصفوف: ${entries.length} (${counts})`);
  console.log(`ملفات مغطاة داخل مجلدات الجذر: ${checkedFiles}`);
  console.log(`مستندات مفحوصة ضد ${DOCS_INDEX}: ${docsChecked}`);
  console.log(`روابط نسبية مفحوصة: ${linkCount}`);

  if (warnings.length) {
    console.log(`\nتحذيرات (${warnings.length}):`);
    for (const w of warnings) console.log(`  ⚠ ${w}`);
  }
  if (errors.length) {
    console.log(`\nأخطاء (${errors.length}):`);
    for (const e of errors) console.log(`  ✖ ${e}`);
    console.log("\nالنتيجة: FAIL");
    process.exit(1);
  }
  console.log("\nالنتيجة: PASS — لا مسار مفقود، ولا عنصر غير مفهرس، ولا معرّف مكرر، ولا رابط مكسور.");
}

main();
