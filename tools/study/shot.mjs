// يصوّر study/ في متصفّح حقيقي: سطح مكتب، هاتف، مظهر نهاري، ومؤقّت يعمل.
// التشغيل محليًا: node tools/study/shot.mjs   (يحتاج playwright + chromium)
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const OUT = path.join(ROOT, "study", "shots");
const PORT = 8099;
const SITE = process.env.SITE || `http://127.0.0.1:${PORT}/study/`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1", "-d", ROOT], {
  stdio: "ignore",
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(800);

const errors = [];
const browser = await chromium.launch({ args: ["--no-sandbox", "--force-color-profile=srgb"] });

async function open(width, height, { theme = "dark", init } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(`${width}x${height}: ${e}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`${width}x${height} console: ${m.text()}`);
  });
  await page.addInitScript(
    ([t, payload]) => {
      if (t) localStorage.setItem("layl.study.v1", JSON.stringify({ ...(payload || {}), theme: t }));
    },
    [theme, init || null],
  );
  await page.goto(SITE, { waitUntil: "networkidle" });
  await wait(700);
  return page;
}

// 1) سطح المكتب كما يفتحه المستخدم أول مرة
{
  const page = await open(1440, 1024);
  await page.screenshot({ path: path.join(OUT, "01-desktop.png"), fullPage: true });
  await page.screenshot({ path: path.join(OUT, "01-desktop-fold.png") });
  await page.close();
}

// 2) الهاتف
{
  const page = await open(390, 844);
  await page.screenshot({ path: path.join(OUT, "02-mobile.png"), fullPage: true });
  await page.close();
}

// 3) مظهر نهاري + مهام مضافة
{
  const page = await open(1440, 1024, {
    theme: "light",
    init: {
      tasks: [
        { id: "t1", text: "مراجعة فصل التفاضل", done: true },
        { id: "t2", text: "حل 10 مسائل من الواجب", done: false },
        { id: "t3", text: "تلخيص درس الأحياء في صفحة", done: false },
      ],
      stats: { date: new Date().toISOString().slice(0, 10), sessions: 3, minutes: 75, tasksDone: 1 },
    },
  });
  await page.screenshot({ path: path.join(OUT, "03-light-tasks.png"), fullPage: true });
  await page.close();
}

// 4) مؤقّت يعمل + مجموعة تعمل
{
  const page = await open(1440, 1024, {
    init: {
      focus: { minutes: 25, remaining: 1420, running: false, endAt: null },
      quick: { sec: 60, total: 5, index: 1, phase: "idle", remaining: 0, endAt: null, running: false },
    },
  });
  await page.getByRole("button", { name: /ابدأ/ }).first().click();
  await page.locator("#setStart").click();
  await wait(2400);
  await page.screenshot({ path: path.join(OUT, "04-running.png"), fullPage: true });
  const metrics = await page.evaluate(() => ({
    focus: document.querySelector("#focusTime").textContent,
    badge: document.querySelector("#focusBadge").textContent,
    setPhase: document.querySelector("#setPhase").textContent,
    setTime: document.querySelector("#setTime").textContent,
    running: document.body.classList.contains("is-running"),
    ringOffset: getComputedStyle(document.querySelector("#dialProgress")).strokeDashoffset,
    docTitle: document.title,
  }));
  fs.writeFileSync(path.join(OUT, "running-metrics.json"), JSON.stringify(metrics, null, 2));
  await page.close();
}

// 5) الهاتف مع مهمة مضافة عبر النموذج (تفاعل حقيقي)
{
  const page = await open(390, 844);
  await page.fill("#taskInput", "قراءة 5 صفحات");
  await page.press("#taskInput", "Enter");
  await page.locator(".task-check").first().click();
  await wait(400);
  await page.screenshot({ path: path.join(OUT, "05-mobile-task.png"), fullPage: true });
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem("layl.study.v1") || "{}"));
  fs.writeFileSync(path.join(OUT, "persist-check.json"), JSON.stringify({
    tasks: state.tasks,
    tasksDone: state.stats?.tasksDone,
    persisted: localStorage.getItem("layl.study.v1") !== null,
  }, null, 2));
  await page.close();
}

await browser.close();
server.kill();
fs.writeFileSync(path.join(OUT, "errors.txt"), errors.length ? errors.join("\n") + "\n" : "no console or page errors\n");
console.log(errors.length ? `errors: ${errors.length}` : "clean run");
