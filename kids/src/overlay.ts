// طبقة الرسم فوق المسرح: فقاعات الكلام، المشاعر، وبطاقتا البداية والنهاية.
// تُرسم على Canvas ثنائي الأبعاد فوق WebGL، وتُدمج في الفيديو نفسه عند التصدير.
import type { SceneState } from "./evaluate";
import type { Project } from "./model";
import type { Stage } from "./stage";

const FONT = '"Baloo Bhaijaan 2", "Segoe UI", system-ui, sans-serif';

export interface OverlayOptions {
  showTitle: boolean;
  showEnd: boolean;
  editMode: boolean;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (!(w > 0) || !(h > 0)) return;
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

function drawBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: number,
  maxWidth: number,
  scale: number,
) {
  const fontSize = 25 * scale;
  ctx.font = `600 ${fontSize}px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  const inner = maxWidth - 38 * scale;
  const lines = wrap(ctx, text, inner);
  let textWidth = 0;
  for (const l of lines) textWidth = Math.max(textWidth, ctx.measureText(l).width);
  const w = Math.min(maxWidth, textWidth + 40 * scale);
  const lineHeight = fontSize * 1.32;
  const h = lines.length * lineHeight + 26 * scale;
  const bx = x - w / 2;
  const by = y - h;

  ctx.save();
  ctx.shadowColor = "rgba(58, 38, 20, 0.22)";
  ctx.shadowBlur = 18 * scale;
  ctx.shadowOffsetY = 6 * scale;
  ctx.fillStyle = "#fffdf6";
  roundRect(ctx, bx, by, w, h, 20 * scale);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = hex(color);
  ctx.lineWidth = 4 * scale;
  roundRect(ctx, bx, by, w, h, 20 * scale);
  ctx.stroke();

  // ذيل الفقاعة باتجاه الرأس.
  ctx.beginPath();
  ctx.moveTo(x - 10 * scale, by + h - 2);
  ctx.lineTo(x + 2 * scale, by + h + 15 * scale);
  ctx.lineTo(x + 14 * scale, by + h - 2);
  ctx.closePath();
  ctx.fillStyle = "#fffdf6";
  ctx.fill();
  ctx.strokeStyle = hex(color);
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(x - 10 * scale, by + h);
  ctx.lineTo(x + 2 * scale, by + h + 15 * scale);
  ctx.lineTo(x + 14 * scale, by + h);
  ctx.stroke();

  ctx.fillStyle = "#3b2a4a";
  ctx.font = `600 ${fontSize}px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], bx + w - 20 * scale, by + 14 * scale + lineHeight * (i + 0.5));
  }
}

function drawEmote(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, age: number, dur: number, scale: number) {
  const u = Math.min(1, Math.max(0, age / dur));
  const pop = Math.min(1, u * 7);
  const rise = Math.min(1, u * 1.15) * 46 * scale;
  const alpha = u < 0.1 ? u * 10 : u > 0.78 ? Math.max(0, (1 - u) / 0.22) : 1;
  const size = 15 * scale * (0.5 + pop * 0.5);
  const cx = x;
  const cy = y - rise;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  const bob = Math.sin(age * 6) * 3 * scale;
  ctx.translate(0, bob);
  ctx.lineWidth = 3.4 * scale;
  if (kind === "heart") {
    ctx.fillStyle = "#ff6f8f";
    ctx.beginPath();
    ctx.moveTo(0, size * 0.9);
    ctx.bezierCurveTo(-size * 1.7, -size * 0.1, -size * 0.9, -size * 1.2, 0, -size * 0.4);
    ctx.bezierCurveTo(size * 0.9, -size * 1.2, size * 1.7, -size * 0.1, 0, size * 0.9);
    ctx.fill();
  } else if (kind === "star" || kind === "sparkle") {
    ctx.fillStyle = "#ffc94a";
    ctx.strokeStyle = "#f0a52c";
    const spikes = kind === "sparkle" ? 4 : 5;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? size * 1.25 : size * 0.5;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === "music") {
    ctx.fillStyle = "#7d6bd8";
    ctx.strokeStyle = "#5a48b8";
    ctx.beginPath();
    ctx.ellipse(-size * 0.55, size * 0.62, size * 0.42, size * 0.3, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(size * 0.7, size * 0.4, size * 0.42, size * 0.3, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-size * 0.18, size * 0.55);
    ctx.lineTo(-size * 0.18, -size * 0.75);
    ctx.lineTo(size * 1.02, -size * 1.0);
    ctx.lineTo(size * 1.02, size * 0.35);
    ctx.lineWidth = 3.2 * scale;
    ctx.stroke();
  } else if (kind === "idea") {
    ctx.fillStyle = "#ffe08a";
    ctx.strokeStyle = "#e8a83a";
    ctx.beginPath();
    ctx.arc(0, -size * 0.25, size * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8a6a3a";
    ctx.fillRect(-size * 0.32, size * 0.5, size * 0.64, size * 0.3);
  } else if (kind === "question") {
    ctx.strokeStyle = "#5f9dd8";
    ctx.fillStyle = "#5f9dd8";
    ctx.font = `800 ${size * 2.1}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("؟", 0, 0);
  } else if (kind === "zzz") {
    ctx.fillStyle = "#8d9be8";
    ctx.font = `800 ${size * 1.5}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("z", 0, 0);
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.fillText("z", size * 0.9, -size * 0.9);
  }
  ctx.restore();
}

function drawTitle(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, alpha: number, scale: number) {
  const panelW = Math.min(w * 0.86, 640 * scale);
  const panelH = 190 * scale;
  const x = (w - panelW) / 2;
  const y = h * 0.3;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.shadowColor = "rgba(70, 40, 10, 0.25)";
  ctx.shadowBlur = 26 * scale;
  ctx.shadowOffsetY = 10 * scale;
  const grad = ctx.createLinearGradient(x, y, x, y + panelH);
  grad.addColorStop(0, "#fffaf0");
  grad.addColorStop(1, "#ffedc9");
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, panelW, panelH, 30 * scale);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#f0b64a";
  ctx.lineWidth = 5 * scale;
  roundRect(ctx, x + 5 * scale, y + 5 * scale, panelW - 10 * scale, panelH - 10 * scale, 26 * scale);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#b5782a";
  ctx.font = `700 ${16 * scale}px ${FONT}`;
  ctx.fillText("ركن الصغار يقدّم", w / 2, y + 42 * scale);
  ctx.fillStyle = "#3b2a4a";
  ctx.font = `800 ${42 * scale}px ${FONT}`;
  ctx.fillText(title, w / 2, y + 104 * scale);
  ctx.fillStyle = "#7d6a5a";
  ctx.font = `600 ${18 * scale}px ${FONT}`;
  ctx.fillText("حكاية ثلاثية الأبعاد من صنعك", w / 2, y + 152 * scale);
  ctx.restore();
}

function drawEnd(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, alpha: number, scale: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const bar = ctx.createLinearGradient(0, h * 0.6, 0, h);
  bar.addColorStop(0, "rgba(38, 26, 54, 0)");
  bar.addColorStop(1, "rgba(38, 26, 54, 0.72)");
  ctx.fillStyle = bar;
  ctx.fillRect(0, h * 0.55, w, h * 0.45);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff6df";
  ctx.font = `800 ${46 * scale}px ${FONT}`;
  ctx.fillText("النهاية", w / 2, h - 96 * scale);
  ctx.fillStyle = "#ffd77a";
  ctx.font = `700 ${22 * scale}px ${FONT}`;
  ctx.fillText(title, w / 2, h - 62 * scale);
  ctx.fillStyle = "rgba(255, 250, 235, 0.72)";
  ctx.font = `600 ${15 * scale}px ${FONT}`;
  ctx.fillText("من ركن الصغار", w / 2, h - 32 * scale);
  ctx.restore();
}

export function drawOverlay(
  canvas: HTMLCanvasElement,
  stage: Stage,
  project: Project,
  state: SceneState,
  opts: OverlayOptions,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const scale = Math.max(h / 720, 0.42);
  ctx.clearRect(0, 0, w, h);

  for (const as of state.actors) {
    if (as.visible < 0.2) continue;
    const base = stage.headPosition(as.actor.id);
    if (!base) continue;
    const screen = stage.projectPoint(base, w, h);
    if (!screen.visible) continue;
    if (as.bubble) {
      drawBubble(ctx, screen.x, screen.y - 26 * scale, as.bubble.text, as.bubble.color, Math.min(w * 0.62, 390 * scale), scale);
    }
    if (as.emote) {
      drawEmote(ctx, as.emote.id, screen.x, screen.y - 38 * scale, as.emote.age, as.emote.dur, scale);
    }
  }

  if (opts.showTitle && state.titleAlpha > 0.01) drawTitle(ctx, w, h, project.title, state.titleAlpha, scale);
  if (opts.showEnd && state.endAlpha > 0.01) drawEnd(ctx, w, h, project.title, state.endAlpha, scale);
}
