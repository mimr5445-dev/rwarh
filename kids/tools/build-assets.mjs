#!/usr/bin/env node
// يبني مكتبة ركن الصغار من مصادر مجانية برخص مقروءة، ويعيد كتابة الفهرس والحقوق.
// التشغيل: node tools/build-assets.mjs [--force]
// كل مصدر مثبَّت على التزام (commit) محدد، فإعادة التشغيل تعطي البايتات نفسها.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { dedup, prune } from "@gltf-transform/functions";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public", "assets");
const CONTENT = path.join(ROOT, "content");
const FORCE = process.argv.includes("--force");

const SOURCES = {
  quaternius: {
    repo: "trebeljahr/quaternius-showcase",
    ref: "e47a86cdc6a7c57ea8c8e515602953da2e24c50e",
    author: "Quaternius",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    note: "الموديلات من حزم Quaternius المجانية (CC0). ملف LICENSES.md في المستودع يسمّي كل حزمة ورخصتها.",
  },
  kenneyRpg: {
    repo: "Boyquotes/kenney-rpg-audio-for-godot",
    ref: "22eb79bb843bbcadcaa6ed119353a33265ffad11",
    dir: "addons/kenney rpg audio",
    author: "Kenney",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    note: "حزمة RPG Audio من Kenney (CC0).",
  },
  kenneyDigital: {
    repo: "Boyquotes/kenney-digital-audio-for-godot",
    ref: "185a77e7c675341ad8d0805b3bbe4f20427c2481",
    dir: "addons/kenney digital audio",
    author: "Kenney",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    note: "حزمة Digital Audio من Kenney (CC0).",
  },
  kenneyImpact: {
    repo: "Boyquotes/kenney-impact-sounds-for-godot",
    ref: "999dd1684873f8b020a3aa5b26e713da21688924",
    dir: "addons/kenney impact sounds",
    author: "Kenney",
    license: "CC0-1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    note: "حزمة Impact Sounds من Kenney (CC0).",
  },
};

const PACKS = {
  animals: ["Ultimate Animated Animal Pack", "https://quaternius.com/packs/ultimateanimatedanimals.html", "animals_pack"],
  nature: ["Ultimate Nature Pack", "https://quaternius.com/packs/ultimatenature.html", "nature_pack"],
  crops: ["Ultimate Crops Pack", "https://quaternius.com/packs/ultimatecrops.html", "crops_pack"],
  platformer: ["Platformer Game Kit", "https://quaternius.com/packs/ultimateplatformer.html", "platformer_game_pack"],
  interior: ["Ultimate House Interior Pack", "https://quaternius.com/packs/ultimatehomeinterior.html", "house_interior_pack"],
  village: ["Medieval Village Pack", "https://quaternius.com/packs/medievalvillage.html", "medieval_village_pack"],
  survival: ["Survival Pack", "https://quaternius.com/packs/survival.html", "survival_pack"],
  dinos: ["Animated Dinosaur Pack", "https://quaternius.com/packs/animateddinosaurs.html", "dinosaurs_pack"],
};

// الأفعال المسموحة فقط: لا قتال ولا موت في استوديو أطفال.
const ALLOWED_CLIPS = new Set([
  "Idle",
  "Idle_2",
  "Idle_2_HeadLow",
  "Idle_Headlow",
  "Walk",
  "Gallop",
  "Gallop_Jump",
  "Jump_ToIdle",
  "Eating",
]);

const MODELS = [
  // Personajes
  ["fox", "animals", "Fox.glb", "فرحان الثعلب"],
  ["shiba", "animals", "ShibaInu.glb", "كوكو الشيبا"],
  ["husky", "animals", "Husky.glb", "لولو الهسكي"],
  ["alpaca", "animals", "Alpaca.glb", "بسبوس الألبكة"],
  ["deer", "animals", "Deer.glb", "ريم الغزالة"],
  ["wolf", "animals", "Wolf.glb", "سرحان الذئب"],
  ["cow", "animals", "Cow.glb", "بقرة الجدة"],
  ["bull", "animals", "Bull.glb", "بندق الثور"],
  ["donkey", "animals", "Donkey.glb", "نونة الحمارة"],
  ["horse", "animals", "Horse.glb", "سعد الحصان"],
  ["horse_white", "animals", "Horse_White.glb", "لؤلؤة البيضاء"],
  ["stag", "animals", "Stag.glb", "وائل الأيل"],
  // ديناصورات لطيفة (عاشبة فقط: لا مفترسات في استوديو أطفال)
  ["triceratops", "dinos", "Triceratops.glb", "ترايسي الديناصور"],
  ["stegosaurus", "dinos", "Stegosaurus.glb", "ستيغي"],
  ["parasaur", "dinos", "Parasaurolophus.glb", "بارا"],
  // أدوات الغابة
  ["tree_oak", "nature", "CommonTree_1.glb", "شجرة بلوط"],
  ["tree_round", "nature", "CommonTree_3.glb", "شجرة مستديرة"],
  ["tree_autumn", "nature", "CommonTree_Autumn_1.glb", "شجرة خريفية"],
  ["tree_pine", "nature", "PineTree_1.glb", "صنوبرة"],
  ["tree_birch", "nature", "BirchTree_2.glb", "شجرة قضبان"],
  ["rock_1", "nature", "Rock_1.glb", "صخرة صغيرة"],
  ["rock_3", "nature", "Rock_3.glb", "صخرة متوسطة"],
  ["rock_moss", "nature", "Rock_Moss_1.glb", "صخرة بالطحالب"],
  ["bush", "nature", "Bush_1.glb", "شجيرة"],
  ["bush_berry", "nature", "BushBerries_1.glb", "شجيرة توت"],
  ["flowers", "nature", "Flowers.glb", "زهور"],
  ["grass", "nature", "Grass.glb", "عشب طويل"],
  ["grass_short", "nature", "Grass_Short.glb", "عشب قصير"],
  ["plant_1", "nature", "Plant_1.glb", "نبتة"],
  // الحقل والبستان
  ["corn", "crops", "Corn_Crop.glb", "ذرة"],
  ["carrot", "crops", "Carrot_Crop.glb", "جزر"],
  ["flower_crop", "crops", "Flowers_Crop.glb", "حوض زهور"],
  ["apple_tree", "crops", "Apple_Crop.glb", "شجرة تفاح"],
  ["mushroom", "crops", "Mushroom_1.glb", "فطر"],
  // أرضية المسرح والسماء
  ["fence", "platformer", "Fence_1.glb", "سياج"],
  ["crab", "platformer", "Crab.glb", "سلطان السلطعون"],
  // الشاطئ
  ["palm_1", "nature", "PalmTree_1.glb", "نخلة ١"],
  ["palm_2", "nature", "PalmTree_2.glb", "نخلة ٢"],
  ["lilypad", "nature", "Lilypad.glb", "زنبقة ماء"],
  ["coconut", "crops", "Coconut_Half.glb", "نصف جوزة هند"],
  // الثلج
  ["pine_snow", "nature", "PineTree_Snow_1.glb", "صنوبرة ثلجية"],
  ["birch_snow", "nature", "BirchTree_Snow_1.glb", "قضبان ثلجية"],
  ["rock_snow", "nature", "Rock_Snow_1.glb", "صخرة ثلجية"],
  ["bush_snow", "nature", "Bush_Snow_1.glb", "شجيرة ثلجية"],
  ["stump", "nature", "TreeStump.glb", "جذع شجرة"],
  // المخيم
  ["tent", "survival", "Tent.glb", "خيمة"],
  ["bonfire", "village", "Bonfire_Lit.glb", "نار المخيم"],
  ["bench", "village", "Bench_1.glb", "مقعد خشبي"],
  ["fence_mid", "platformer", "Fence_Middle.glb", "سياج متوسط"],
  ["cloud_1", "platformer", "Cloud_1.glb", "سحابة ١"],
  ["cloud_2", "platformer", "Cloud_2.glb", "سحابة ٢"],
  ["cloud_3", "platformer", "Cloud_3.glb", "سحابة ٣"],
  ["big_tree", "platformer", "Tree.glb", "شجرة كبيرة"],
  ["fruit_tree", "platformer", "Tree_Fruit.glb", "شجرة مثمرة"],
  ["star", "platformer", "Star.glb", "نجمة"],
  ["heart", "platformer", "Heart.glb", "قلب"],
  ["coin", "platformer", "Coin.glb", "عملة"],
  // غرفة البيت
  ["bed", "interior", "Bed_Single.glb", "سرير"],
  ["bookshelf", "interior", "Bookshelf.glb", "رف كتب"],
  ["carpet", "interior", "Carpet_Round.glb", "سجادة"],
  ["chair", "interior", "Chair_1.glb", "كرسي"],
  ["table", "interior", "Table_RoundSmall.glb", "طاولة"],
  ["houseplant", "interior", "Houseplant_1.glb", "نبتة البيت"],
  ["window", "interior", "Window_Round1.glb", "نافذة"],
  ["shelf", "interior", "Shelf_1.glb", "رف"],
];

const AUDIO = [
  // [id, source, file in source, name, description]
  ["step_grass_1", "kenneyImpact", "footstep_grass_000.ogg", "خطوة عشب ١"],
  ["step_grass_2", "kenneyImpact", "footstep_grass_001.ogg", "خطوة عشب ٢"],
  ["step_grass_3", "kenneyImpact", "footstep_grass_003.ogg", "خطوة عشب ٣"],
  ["step_carpet_1", "kenneyImpact", "footstep_carpet_000.ogg", "خطوة سجاد ١"],
  ["step_carpet_2", "kenneyImpact", "footstep_carpet_002.ogg", "خطوة سجاد ٢"],
  ["sparkle", "kenneyRpg", "handle_coins_2.ogg", "بريق"],
  ["coin_sfx", "kenneyRpg", "handle_coins.ogg", "عملة"],
  ["whoosh", "kenneyRpg", "book_flip_1.ogg", "هبّة"],
  ["pop", "kenneyDigital", "high_up.ogg", "نقرة"],
  ["magic", "kenneyDigital", "power_up_3.ogg", "سحر"],
  ["success", "kenneyDigital", "three_tone_1.ogg", "نجاح"],
  ["soft", "kenneyDigital", "low_down.ogg", "نغمة هادئة"],
];

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}
const TOKEN = token();

async function ghFile(repo, ref, file) {
  const url = `https://api.github.com/repos/${repo}/contents/${encodeURI(file)}?ref=${ref}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    let raw;
    try {
      raw = execFileSync(
        "curl",
        [
          "-fsSL",
          "--retry",
          "3",
          "--max-time",
          "120",
          "-H",
          "Accept: application/vnd.github+json",
          ...(TOKEN ? ["-H", `Authorization: Bearer ${TOKEN}`] : []),
          url,
        ],
        { maxBuffer: 1 << 26 },
      );
    } catch (error) {
      if (attempt === 3) throw new Error(`download failed: ${file}`);
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    const body = JSON.parse(raw.toString("utf8"));
    if (body.content) return Buffer.from(body.content, "base64");
    if (body.message && /rate limit/i.test(body.message)) {
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      continue;
    }
    throw new Error(`no content for ${file}: ${body.message || "unknown"}`);
  }
  throw new Error(`failed ${file}`);
}

const io = new NodeIO();
const short = (name) => (name.includes("|") ? name.split("|").pop() : name);
// أسماء الأفعال تختلف في حالة الأحرف بين الحزم؛ نوحّدها إلى اسم واحد.
const CLIP_ALIASES = {
  jump_toidle: "Jump_ToIdle",
  run: "Gallop",
  jump: "Jump_ToIdle",
  dance: "Idle_2",
  eat: "Eating",
  walk: "Walk",
  idle: "Idle",
};
// بعض الحزم تسمّي الفعل بلاحقة النوع (TRex_Walk) — نجرّب الذيل بعد آخر شرطة سفلية.
const canonical = (name) => {
  const s = short(name);
  const direct = CLIP_ALIASES[s.toLowerCase()];
  if (direct) return direct;
  if (ALLOWED_CLIPS.has(s)) return s;
  const tail = s.includes("_") ? s.slice(s.lastIndexOf("_") + 1) : s;
  return CLIP_ALIASES[tail.toLowerCase()] ?? tail;
};

async function optimiseModel(id, buf) {
  const tmp = path.join(os.tmpdir(), `rk-${id}-${process.pid}.glb`);
  fs.writeFileSync(tmp, buf);
  try {
    const doc = await io.read(tmp);
    const dropped = [];
    for (const anim of doc.getRoot().listAnimations()) {
      const name = canonical(anim.getName() || "");
      if (!ALLOWED_CLIPS.has(name)) {
        dropped.push(name);
        anim.dispose();
      } else {
        anim.setName(name);
      }
    }
    await doc.transform(prune(), dedup());
    const out = path.join(os.tmpdir(), `rk-${id}-${process.pid}-out.glb`);
    await io.write(out, doc);
    const final = fs.readFileSync(out);
    fs.rmSync(out, { force: true });
    return { buf: final, dropped };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function main() {
  fs.mkdirSync(path.join(PUBLIC, "models"), { recursive: true });
  fs.mkdirSync(path.join(PUBLIC, "audio"), { recursive: true });
  fs.mkdirSync(CONTENT, { recursive: true });

  const items = [];
  let droppedTotal = [];

  for (const [id, pack, file, name] of MODELS) {
    const out = path.join(PUBLIC, "models", `${id}.glb`);
    if (fs.existsSync(out) && !FORCE) {
      const size = fs.statSync(out).size;
      items.push(entry(id, "model", name, `models/${id}.glb`, size, pack));
      console.log(`skip ${id} (${(size / 1024).toFixed(0)} KB)`);
      continue;
    }
    process.stdout.write(`model ${id} … `);
    const raw = await ghFile(SOURCES.quaternius.repo, SOURCES.quaternius.ref, `public/glb/${PACKS[pack][2]}/${file}`);
    const { buf, dropped } = await optimiseModel(id, raw);
    for (const d of dropped) droppedTotal.push(`${id}: ${d}`);
    fs.writeFileSync(out, buf);
    console.log(`${(raw.length / 1024).toFixed(0)} KB → ${(buf.length / 1024).toFixed(0)} KB`);
    items.push(entry(id, "model", name, `models/${id}.glb`, buf.length, pack));
  }

  for (const [id, src, file, name] of AUDIO) {
    const out = path.join(PUBLIC, "audio", `${id}.ogg`);
    if (!fs.existsSync(out) || FORCE) {
      process.stdout.write(`sound ${id} … `);
      const meta = SOURCES[src];
      const buf = await ghFile(meta.repo, meta.ref, `${meta.dir}/${file}`);
      fs.writeFileSync(out, buf);
      console.log(`${(buf.length / 1024).toFixed(0)} KB`);
    }
    const s = AUDIO.find((a) => a[0] === id);
    const meta = SOURCES[s[1]];
    items.push({
      id,
      kind: "sound",
      name,
      file: `audio/${id}.ogg`,
      bytes: fs.statSync(out).size,
      credit: {
        title: file.replace(/\.ogg$/, ""),
        author: meta.author,
        license: meta.license,
        url: `https://github.com/${meta.repo}`,
      },
    });
  }

  const catalog = {
    version: 1,
    generatedAt: new Date().toISOString(),
    note: "فهرس مكتبة ركن الصغار. كل عنصر يحمل مصدره ورخصته. لا تُضاف أصول بلا رخصة مقروءة.",
    sources: Object.fromEntries(
      Object.entries(SOURCES).map(([k, v]) => [
        k,
        { repo: v.repo, ref: v.ref, author: v.author, license: v.license, licenseUrl: v.licenseUrl, note: v.note },
      ]),
    ),
    packs: PACKS,
    items,
  };
  fs.writeFileSync(path.join(CONTENT, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n");

  const credits = [
    "# حقوق مكتبة ركن الصغار",
    "",
    "كل أصل هنا مجاني برخصة واضحة، والمصدر مثبَّت على التزام محدد حتى يمكن إعادة البناء.",
    "الملفات المولَّدة من المصادر (تحويل، حذف أفعال غير مناسبة للأطفال) مشتقة منها بالرخصة نفسها.",
    "",
    "## الموديلات",
    "",
    "Quaternius — CC0 1.0. الحزم: Ultimate Animated Animal Pack، Ultimate Nature Pack، Ultimate Crops Pack، Platformer Game Kit، Ultimate House Interior Pack.",
    "المصدر: https://quaternius.com — الفهرس الوسيط: https://github.com/trebeljahr/quaternius-showcase (ملف LICENSES.md).",
    "",
    "## الأصوات",
    "",
    "Kenney — CC0 1.0. الحزم: RPG Audio، Digital Audio، Impact Sounds.",
    "المصدر: https://kenney.nl/assets — الفهرس الوسيط: github.com/Boyquotes/kenney-rpg-audio-for-godot، kenney-digital-audio-for-godot، kenney-impact-sounds-for-godot.",
    "",
    "## الموسيقى والأجواء",
    "",
    "مؤلَّفة داخل هذا المستودع بشيفرة Web Audio (نغمات وزقزقة عصافير وريح)، لا تحتوي أي مادة محمية.",
    "",
    "## ملاحظة",
    "",
    "أُزيلت من موديلات الحيوانات أفعال القتال والموت عند البناء، فلا توجد في النسخة المشحونة.",
    "",
  ];
  fs.writeFileSync(path.join(CONTENT, "CREDITS.md"), credits.join("\n"));

  const total = items.reduce((s, i) => s + i.bytes, 0);
  console.log(
    `\n${items.length} عنصرًا (${(total / 1e6).toFixed(1)} MB). حُذفت أفعال: ${droppedTotal.length ? droppedTotal.join(", ") : "لا شيء"}.`,
  );
}

function entry(id, kind, name, file, bytes, pack) {
  return {
    id,
    kind,
    name,
    file,
    bytes,
    pack,
    credit: {
      title: `Quaternius ${PACKS[pack][0]}`,
      author: "Quaternius",
      license: "CC0-1.0",
      url: PACKS[pack][1],
    },
  };
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
