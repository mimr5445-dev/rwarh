/* ليل — دكّان المذاكرة
   كل الحالة تُحفظ محليًا في localStorage، والمؤقّت يعتمد على وقت حقيقي
   (endAt) حتى لا يتأثر بتوقّف التبويب أو إعادة الرسم. */

(() => {
  "use strict";

  const KEY = "layl.study.v1";
  const RING = 653.45; // 2πr لـ r=104
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const defaults = () => ({
    theme: "dark",
    sound: true,
    focus: { minutes: 25, remaining: 25 * 60, running: false, endAt: null },
    quick: { sec: 60, total: 5, index: 0, phase: "idle", remaining: 0, endAt: null, running: false },
    tasks: [],
    stats: { date: todayKey(), sessions: 0, minutes: 0, tasksDone: 0 },
  });

  function load() {
    const base = defaults();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { saved = null; }
    if (!saved || typeof saved !== "object") return base;
    const state = {
      ...base,
      ...saved,
      focus: { ...base.focus, ...(saved.focus || {}) },
      quick: { ...base.quick, ...(saved.quick || {}) },
      stats: { ...base.stats, ...(saved.stats || {}) },
      tasks: Array.isArray(saved.tasks) ? saved.tasks.filter((t) => t && typeof t.text === "string") : [],
    };
    if (state.stats.date !== todayKey()) state.stats = { date: todayKey(), sessions: 0, minutes: 0, tasksDone: 0 };
    return state;
  }

  let state = load();
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* التخزين ممتلئ أو محجوب */ }
    }, 120);
  }

  /* ------------------------------- الصوت ------------------------------- */
  let audioCtx = null;
  function ctx() {
    if (!state.sound) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }
  function tone(freq, start, dur, gain = 0.16, type = "sine") {
    const ac = ctx();
    if (!ac) return;
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  const sfx = {
    tick() { tone(880, 0, 0.09, 0.05, "triangle"); },
    start() { tone(523, 0, 0.16, 0.12); tone(784, 0.1, 0.22, 0.1); },
    done() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.12, 0.4, 0.13)); },
    setDone() { [659, 880].forEach((f, i) => tone(f, i * 0.11, 0.32, 0.12)); },
    click() { tone(660, 0, 0.06, 0.06, "square"); },
  };

  /* ------------------------------ المؤقّت ------------------------------ */
  const focusTimeEl = $("#focusTime");
  const focusSubEl = $("#focusSub");
  const focusBadge = $("#focusBadge");
  const focusStartBtn = $("#focusStart");
  const focusStartLabel = $("#focusStartLabel");
  const dial = $("#dialProgress");

  const fmt = (secs) => {
    const s = Math.max(0, Math.ceil(secs));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  };

  function renderFocus() {
    const f = state.focus;
    focusTimeEl.textContent = fmt(f.remaining);
    focusSubEl.textContent = f.running ? "قيد التشغيل — لا تفتح شيئًا آخر" : f.remaining === f.minutes * 60 ? "جاهز" : "متوقّف مؤقتًا";
    const total = Math.max(1, f.minutes * 60);
    const frac = Math.min(1, Math.max(0, f.remaining / total));
    dial.style.strokeDashoffset = String(RING * (1 - frac));
    dial.style.strokeDasharray = String(RING);
    focusStartLabel.textContent = f.running ? "إيقاف مؤقّت" : f.remaining > 0 && f.remaining < f.minutes * 60 ? "استمرار" : "ابدأ";
    const icon = focusStartBtn.querySelector(".ico");
    if (icon) icon.dataset.icon = f.running ? "pause" : "play";
    focusBadge.classList.toggle("is-running", f.running);
    focusBadge.textContent = f.running ? "شغّال" : f.remaining === 0 ? "انتهى" : "جاهز";
    document.body.classList.toggle("is-running", f.running);
    if (f.running) document.title = `${fmt(f.remaining)} · ليل`;
    else document.title = "ليل · دكّان المذاكرة";
  }

  function startFocus() {
    const f = state.focus;
    if (f.running) return pauseFocus();
    if (f.remaining <= 0) f.remaining = f.minutes * 60;
    f.endAt = Date.now() + f.remaining * 1000;
    f.running = true;
    sfx.start();
    renderFocus();
    save();
  }

  function pauseFocus() {
    const f = state.focus;
    if (!f.running) return;
    f.remaining = Math.max(0, (f.endAt - Date.now()) / 1000);
    f.running = false;
    f.endAt = null;
    sfx.click();
    renderFocus();
    save();
  }

  function resetFocus() {
    const f = state.focus;
    f.running = false;
    f.endAt = null;
    f.remaining = f.minutes * 60;
    renderFocus();
    save();
  }

  function setMinutes(min, { silent = false } = {}) {
    const f = state.focus;
    f.minutes = Math.min(180, Math.max(1, Math.round(min)));
    f.running = false;
    f.endAt = null;
    f.remaining = f.minutes * 60;
    $$(".presets .chip[data-min]").forEach((c) => c.classList.toggle("is-active", Number(c.dataset.min) === f.minutes));
    if (!silent) sfx.click();
    renderFocus();
    save();
  }

  function completeFocus(count = true) {
    const f = state.focus;
    f.running = false;
    f.endAt = null;
    f.remaining = f.minutes * 60;
    if (count) {
      recordSession(f.minutes);
      toast(`أُنجزت جلسة ${f.minutes} دقيقة 👏 خذ استراحة قصيرة.`);
      sfx.done();
      celebrate();
    }
    focusBadge.classList.add("is-done");
    focusBadge.textContent = "انتهى";
    renderFocus();
    save();
  }

  function recordSession(minutes) {
    ensureToday();
    state.stats.sessions += 1;
    state.stats.minutes += minutes;
    renderStats();
    save();
  }

  function ensureToday() {
    if (state.stats.date !== todayKey()) state.stats = { date: todayKey(), sessions: 0, minutes: 0, tasksDone: 0 };
  }

  /* ---------------------------- المجموعات ---------------------------- */
  const setTimeEl = $("#setTime");
  const setPhaseEl = $("#setPhase");
  const setDots = $("#setDots");
  const setStartBtn = $("#setStart");
  const setNextBtn = $("#setNext");

  const SET_READY = 10; // ثواني الاستعداد بين الجولات

  function renderSets() {
    const q = state.quick;
    setDots.innerHTML = "";
    for (let i = 0; i < q.total; i++) {
      const dot = document.createElement("i");
      if (i < q.index) dot.className = "done";
      else if (i === q.index && (q.phase === "work" || q.phase === "ready")) dot.className = "now";
      setDots.appendChild(dot);
    }
    const label =
      q.phase === "idle" ? "جاهز للبدء" :
      q.phase === "ready" ? `استعد… الجولة ${q.index + 1} من ${q.total}` :
      q.phase === "work" ? `جولة ${q.index + 1} من ${q.total} — ركّز الآن` :
      "خلصت المجموعة كلها 🎉";
    setPhaseEl.textContent = label;
    setTimeEl.textContent = q.phase === "idle" ? fmt(q.sec) : q.phase === "done" ? "00:00" : fmt(q.remaining);
    setStartBtn.querySelector("span:last-child").textContent =
      q.phase === "idle" ? "ابدأ المجموعة" : q.running ? "إيقاف مؤقّت" : q.phase === "done" ? "ابدأ من جديد" : "استمرار";
    const icon = setStartBtn.querySelector(".ico");
    if (icon) icon.dataset.icon = q.running ? "pause" : "play";
    setNextBtn.disabled = q.phase === "idle" || q.phase === "done";
  }

  function setPhase(phase, seconds) {
    const q = state.quick;
    q.phase = phase;
    q.remaining = seconds;
    q.running = true;
    q.endAt = Date.now() + seconds * 1000;
    renderSets();
    save();
  }

  function startSets() {
    const q = state.quick;
    if (q.running) {
      q.remaining = Math.max(0, (q.endAt - Date.now()) / 1000);
      q.running = false;
      q.endAt = null;
      sfx.click();
      renderSets();
      save();
      return;
    }
    if (q.phase === "idle" || q.phase === "done") {
      q.index = 0;
      sfx.start();
      setPhase("ready", SET_READY);
      return;
    }
    q.endAt = Date.now() + q.remaining * 1000;
    q.running = true;
    renderSets();
    save();
  }

  function nextSet() {
    const q = state.quick;
    if (q.phase === "idle" || q.phase === "done") return;
    if (q.phase === "ready") { sfx.tick(); setPhase("work", q.sec); return; }
    q.index += 1;
    if (q.index >= q.total) {
      q.phase = "done";
      q.running = false;
      q.endAt = null;
      q.remaining = 0;
      recordSession(Math.round((q.total * q.sec) / 60));
      sfx.done();
      celebrate();
      toast("٥ جولات مكتملة — أنت جاهز للاستراحة 🎉");
    } else {
      sfx.setDone();
      setPhase("ready", SET_READY);
    }
    renderSets();
    save();
  }

  function resetSets() {
    const q = state.quick;
    Object.assign(q, { index: 0, phase: "idle", remaining: 0, running: false, endAt: null });
    renderSets();
    save();
  }

  /* ------------------------------ المهام ------------------------------ */
  const taskList = $("#taskList");
  const taskEmpty = $("#taskEmpty");
  const tasksCount = $("#tasksCount");
  const taskProgress = $("#taskProgress");

  function renderTasks() {
    const tasks = state.tasks;
    taskList.innerHTML = "";
    tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item" + (task.done ? " is-done" : "");
      li.dataset.id = task.id;

      const check = document.createElement("button");
      check.type = "button";
      check.className = "task-check";
      check.setAttribute("aria-pressed", String(!!task.done));
      check.setAttribute("aria-label", task.done ? "إلغاء الإنجاز" : "تمّت");
      check.textContent = "✓";
      check.addEventListener("click", () => toggleTask(task.id));

      const span = document.createElement("span");
      span.className = "task-text";
      span.textContent = task.text;

      const del = document.createElement("button");
      del.type = "button";
      del.className = "task-del";
      del.setAttribute("aria-label", "حذف المهمة");
      del.textContent = "×";
      del.addEventListener("click", () => removeTask(task.id));

      li.append(check, span, del);
      taskList.appendChild(li);
    });

    const done = tasks.filter((t) => t.done).length;
    tasksCount.textContent = `${done} من ${tasks.length}`;
    taskProgress.style.width = tasks.length ? `${(done / tasks.length) * 100}%` : "0%";
    taskEmpty.hidden = tasks.length > 0;
  }

  function addTask(text) {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    state.tasks.unshift({ id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, text: clean, done: false });
    renderTasks();
    save();
    sfx.click();
  }

  function toggleTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.done = !task.done;
    ensureToday();
    state.stats.tasksDone = Math.max(0, state.stats.tasksDone + (task.done ? 1 : -1));
    if (task.done) { sfx.setDone(); celebrate(0.5); }
    renderTasks();
    renderStats();
    save();
  }

  function removeTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    if (task.done) {
      ensureToday();
      state.stats.tasksDone = Math.max(0, state.stats.tasksDone - 1);
      renderStats();
    }
    state.tasks = state.tasks.filter((t) => t.id !== id);
    renderTasks();
    save();
  }

  /* ----------------------------- الإحصاءات ----------------------------- */
  function renderStats() {
    ensureToday();
    const s = state.stats;
    $("#statSessions").textContent = String(s.sessions);
    $("#statMinutes").textContent = String(Math.round(s.minutes));
    $("#statTasks").textContent = String(s.tasksDone);
    const target = 5;
    const pct = Math.min(100, (s.sessions / target) * 100);
    $("#streakFill").style.width = `${pct}%`;
    $("#streakText").textContent =
      s.sessions >= target ? `هدف اليوم تحقّق ✓ (${s.sessions} جلسات)` : `هدف اليوم: ${target} جلسات — باقي ${target - s.sessions}`;
    $("#statsDate").textContent = new Date().toLocaleDateString("ar", { day: "numeric", month: "long" });
  }

  /* ------------------------------- اللمسات ------------------------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3800);
  }

  const confetti = $("#confetti");
  const cctx = confetti.getContext("2d");
  let particles = [];
  let confettiRaf = 0;

  function sizeCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    confetti.width = Math.floor(innerWidth * dpr);
    confetti.height = Math.floor(innerHeight * dpr);
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeCanvas();
  addEventListener("resize", sizeCanvas);

  function celebrate(scale = 1) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#ffcc66", "#7ee0d0", "#ff9f9f", "#c9b6ff", "#fff3cf"];
    const count = Math.round(90 * scale);
    for (let i = 0; i < count; i++) {
      particles.push({
        x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.5,
        y: innerHeight * 0.35 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 9,
        vy: -4 - Math.random() * 8,
        g: 0.22 + Math.random() * 0.1,
        size: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: colors[(Math.random() * colors.length) | 0],
        life: 1,
      });
    }
    if (!confettiRaf) confettiRaf = requestAnimationFrame(drawConfetti);
  }

  function drawConfetti() {
    cctx.clearRect(0, 0, innerWidth, innerHeight);
    particles = particles.filter((p) => p.life > 0 && p.y < innerHeight + 40);
    for (const p of particles) {
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life -= 0.004;
      cctx.save();
      cctx.globalAlpha = Math.max(0, p.life);
      cctx.translate(p.x, p.y);
      cctx.rotate(p.rot);
      cctx.fillStyle = p.color;
      cctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      cctx.restore();
    }
    if (particles.length) confettiRaf = requestAnimationFrame(drawConfetti);
    else { confettiRaf = 0; cctx.clearRect(0, 0, innerWidth, innerHeight); }
  }

  // نجوم خفيفة في الخلفية
  const starsCanvas = $("#stars");
  const sctx = starsCanvas.getContext("2d");
  let stars = [];
  function buildStars() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    starsCanvas.width = Math.floor(innerWidth * dpr);
    starsCanvas.height = Math.floor(innerHeight * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((innerWidth * innerHeight) / 9000);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * innerWidth,
      y: Math.random() * innerHeight * 0.85,
      r: Math.random() * 1.5 + 0.3,
      a: Math.random() * 0.7 + 0.2,
      tw: Math.random() * 0.02 + 0.004,
      dir: Math.random() > 0.5 ? 1 : -1,
    }));
  }
  function drawStars() {
    sctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const s of stars) {
      s.a += s.tw * s.dir;
      if (s.a > 0.95 || s.a < 0.12) s.dir *= -1;
      sctx.globalAlpha = s.a;
      sctx.fillStyle = "#ffeec2";
      sctx.beginPath();
      sctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.globalAlpha = 1;
  }
  buildStars();
  addEventListener("resize", buildStars);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(drawStars, 90);
  } else {
    drawStars();
  }

  /* ------------------------------ الأحداث ------------------------------ */
  focusStartBtn.addEventListener("click", startFocus);
  $("#focusReset").addEventListener("click", () => { resetFocus(); sfx.click(); });

  $$(".presets .chip[data-min]").forEach((chip) => {
    chip.addEventListener("click", () => setMinutes(Number(chip.dataset.min)));
  });

  $("#customForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#customMin");
    const min = Number(input.value);
    if (!Number.isFinite(min) || min <= 0) { toast("اكتب عدد دقائق بين 1 و180"); return; }
    setMinutes(min);
    input.value = "";
    toast(`ضُبطت الجلسة على ${state.focus.minutes} دقيقة`);
  });

  $("#taskForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#taskInput");
    addTask(input.value);
    input.value = "";
    input.focus();
  });

  $("#clearDone").addEventListener("click", () => {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter((t) => !t.done);
    if (before === state.tasks.length) { toast("لا مهام منجزة لحذفها"); return; }
    renderTasks();
    save();
    toast("حُذفت المهام المنجزة");
  });

  setStartBtn.addEventListener("click", startSets);
  setNextBtn.addEventListener("click", nextSet);
  $("#setReset").addEventListener("click", resetSets);

  $$(".intervals .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.quick.sec = Number(chip.dataset.sec);
      $$(".intervals .chip").forEach((c) => c.classList.toggle("is-active", c === chip));
      resetSets();
      sfx.click();
    });
  });

  $("#soundBtn").addEventListener("click", (e) => {
    state.sound = !state.sound;
    e.currentTarget.setAttribute("aria-pressed", String(state.sound));
    if (state.sound) sfx.start();
    toast(state.sound ? "الصوت مفعّل" : "الصوت مكتوم");
    save();
  });

  $("#themeBtn").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = state.theme;
    toast(state.theme === "dark" ? "مظهر ليلي" : "مظهر نهاري");
    save();
  });

  addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    if (e.code === "Space") { e.preventDefault(); startFocus(); }
    if (e.key === "r" || e.key === "R") { resetFocus(); }
  });

  /* ------------------------------- الساعة ------------------------------- */
  function tickClock() {
    const now = new Date();
    $("#clock").textContent = now.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
  }
  tickClock();
  setInterval(tickClock, 15000);

  /* ---------------------------- حلقة المؤقّت ---------------------------- */
  function loop() {
    const now = Date.now();

    const f = state.focus;
    if (f.running && f.endAt) {
      f.remaining = Math.max(0, (f.endAt - now) / 1000);
      if (f.remaining <= 0) completeFocus();
      else renderFocus();
    }

    const q = state.quick;
    if (q.running && q.endAt) {
      q.remaining = Math.max(0, (q.endAt - now) / 1000);
      if (q.remaining <= 0) nextSet();
      else renderSets();
    }
  }
  setInterval(loop, 200);

  /* ------------------------------ الإقلاع ------------------------------ */
  document.documentElement.dataset.theme = state.theme;
  $("#soundBtn").setAttribute("aria-pressed", String(state.sound));
  renderFocus();
  renderSets();
  renderTasks();
  renderStats();
  $$(".intervals .chip").forEach((c) => c.classList.toggle("is-active", Number(c.dataset.sec) === state.quick.sec));

  // جلسة كانت تعمل عند إغلاق الصفحة
  if (state.focus.running && state.focus.endAt) {
    if (state.focus.endAt <= Date.now()) { state.focus.running = false; completeFocus(true); }
    else toast("أكملنا من حيث توقّفنا ✓");
  }
  // مجموعة كانت تعمل
  if (state.quick.running && state.quick.endAt && state.quick.endAt <= Date.now()) {
    state.quick.running = false;
    nextSet();
  }

  window.addEventListener("pagehide", () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
  });
})();
