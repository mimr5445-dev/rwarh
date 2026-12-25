// يصوّر study/ في متصفّح حقيقي: سطح مكتب، هاتف، مظهر نهاري، ومؤقّت يعمل.
// التشغيل:  SITE=http://127.0.0.1:8099/study/ OUT_DIR=qa/study node tools/study/shot.mjs
// إن لم يُعطَ SITE يشغّل الخادم بنفسه على 8099.
const { chromium } = await import(process.env.PW_MODULE || "playwright");
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const OUT = path.resolve(ROOT, process.env.OUT_DIR || "study/shots");
const PORT = Number(process.env.PORT || 8099);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

let server = null;
let SITE = process.env.SITE;
if (!SITE) {
  server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "-d", ROOT], { stdio: "ignore" });
  SITE = `http://127.0.0.1:${PORT}/study/`;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const done = [];
await wait(700);

const browser = await chromium.launch({ args: ["--no-sandbox", "--force-color-profile=srgb"] });

async function open(width, height, { theme = "dark", seed = null, tag = "" } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => problems.push(`${tag} pageerror: ${String(e).slice(0, 300)}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${tag} console: ${m.text().slice(0, 300)}`);
  });
  await page.addInitScript(
    ([t, payload]) => {
      localStorage.clear();
      localStorage.setItem("layl.study.v1", JSON.stringify({ ...(payload || {}), theme: t }));
    },
    [theme, seed],
  );
  await page.goto(SITE, { waitUntil: "load" });
  await wait(800);
  return page;
}

async function scene(name, fn) {
  try {
    await fn();
    done.push(name);
  } catch (err) {
    problems.push(`${name}: ${String(err).slice(0, 400)}`);
  }
}

// 1) سطح المكتب أول مرة
await scene("desktop", async () => {
  const page = await open(1440, 1024, { tag: "desktop" });
  await page.screenshot({ path: path.join(OUT, "01-desktop-fold.png") });
  await page.screenshot({ path: path.join(OUT, "01-desktop.png"), fullPage: true });
  await page.close();
});

// 2) الهاتف
await scene("mobile", async () => {
  const page = await open(390, 844, { tag: "mobile" });
  await page.screenshot({ path: path.join(OUT, "02-mobile.png"), fullPage: true });
  await page.close();
});

// 3) مظهر نهاري + مهام
await scene("light", async () => {
  const page = await open(1440, 1024, {
    theme: "light",
    tag: "light",
    seed: {
      tasks: [
        { id: "t1", text: "مراجعة فصل التفاضل", done: true },
        { id: "t2", text: "حل 10 مسائل من الواجب", done: false },
        { id: "t3", text: "تلخيص درس الأحياء في صفحة واحدة", done: false },
      ],
      stats: { date: new Date().toISOString().slice(0, 10), sessions: 3, minutes: 75, tasksDone: 1 },
    },
  });
  await page.screenshot({ path: path.join(OUT, "03-light-tasks.png"), fullPage: true });
  await page.close();
});

// 4) مؤقّت يعمل + مجموعة تعمل
await scene("running", async () => {
  const page = await open(1440, 1024, {
    tag: "running",
    seed: { focus: { minutes: 25, remaining: 1500, running: false, endAt: null } },
  });
  await page.click("#focusStart");
  await page.click("#setStart");
  await wait(2600);
  await page.screenshot({ path: path.join(OUT, "04-running.png"), fullPage: true });
  const metrics = await page.evaluate(() => ({
    focus: document.querySelector("#focusTime").textContent,
    badge: document.querySelector("#focusBadge").textContent,
    startLabel: document.querySelector("#focusStartLabel").textContent,
    setPhase: document.querySelector("#setPhase").textContent,
    setTime: document.querySelector("#setTime").textContent,
    running: document.body.classList.contains("is-running"),
    ringOffset: getComputedStyle(document.querySelector("#dialProgress")).strokeDashoffset,
    title: document.title,
  }));
  fs.writeFileSync(path.join(OUT, "running-metrics.json"), JSON.stringify(metrics, null, 2));
  await page.close();
});

// 5) الهاتف: إضافة مهمة وتعليمها كمنجزة ثم قراءة التخزين
await scene("persist", async () => {
  const page = await open(390, 844, { tag: "persist" });
  await page.fill("#taskInput", "قراءة 5 صفحات");
  await page.press("#taskInput", "Enter");
  await page.click(".task-check");
  await wait(500);
  await page.screenshot({ path: path.join(OUT, "05-mobile-task.png"), fullPage: true });
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem("layl.study.v1") || "{}"));
  fs.writeFileSync(
    path.join(OUT, "persist-check.json"),
    JSON.stringify({ tasks: state.tasks, tasksDone: state.stats && state.stats.tasksDone }, null, 2),
  );
  await page.close();
});

await browser.close();
if (server) server.kill();

fs.writeFileSync(
  path.join(OUT, "report.txt"),
  [`scenes ok: ${done.join(", ") || "none"}`, `problems: ${problems.length}`, ...problems].join("\n") + "\n",
);
console.log(`shots in ${OUT}: ${done.length} scenes, ${problems.length} problems`);
if (problems.length) console.log(problems.join("\n"));
process.exitCode = problems.length ? 1 : 0;
