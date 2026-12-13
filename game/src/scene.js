// Stillwater Cast — the painted lake. Everything is drawn with canvas
// paths each frame; the palette slides from dawn to dusk with the clock.
import { mulberry } from './fish.js';

export const W = 1280;
export const H = 720;
export const HORIZON = 334;
export const DOCK_Y = 532;
export const ANGLER = { x: 296, feet: DOCK_Y };

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
export function mix(c1, c2, t) {
  const a = hexRgb(c1), b = hexRgb(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

// Palette keyframes across the fishing day (dayT 0 = 06:00, 1 = 19:30).
const KEYS = [
  { t: 0.00, skyTop: '#5d7fa8', skyMid: '#e8a37c', skyBot: '#f7d9a8', sun: '#ffd9a0',
    far: '#7d8fb0', near: '#4d6472', tree: '#2e4a44', waterTop: '#d9a877', waterBot: '#2c5468' },
  { t: 0.30, skyTop: '#6fb3d9', skyMid: '#bfe0ea', skyBot: '#f2ecd2', sun: '#fff3c4',
    far: '#8fb0c4', near: '#5d7d84', tree: '#33584c', waterTop: '#9fc6c9', waterBot: '#2e6076' },
  { t: 0.58, skyTop: '#5ea8d8', skyMid: '#a8d4e8', skyBot: '#e8f0dc', sun: '#fff8d8',
    far: '#84a8c0', near: '#557a80', tree: '#2f5747', waterTop: '#8fc0c6', waterBot: '#2a5c72' },
  { t: 0.84, skyTop: '#7d84b8', skyMid: '#e89a7c', skyBot: '#f9cf92', sun: '#ffbe78',
    far: '#7d7ba4', near: '#4d5c6e', tree: '#2b4540', waterTop: '#e0a878', waterBot: '#2c4e66' },
  { t: 1.00, skyTop: '#3d4470', skyMid: '#9a6484', skyBot: '#e89a72', sun: '#ff9e66',
    far: '#565a84', near: '#3a4258', tree: '#22363a', waterTop: '#b87a72', waterBot: '#223e56' },
];

export function palette(dayT) {
  let i = 0;
  while (i < KEYS.length - 2 && dayT > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const f = clamp((dayT - a.t) / (b.t - a.t), 0, 1);
  const out = {};
  for (const k of Object.keys(a)) if (k !== 't') out[k] = mix(a[k], b[k], f);
  out.sunX = lerp(310, 985, dayT);
  out.sunY = HORIZON - 26 - Math.sin(Math.PI * clamp(dayT, 0.02, 0.98)) * 215;
  return out;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, alpha = 0.86) {
  ctx.save();
  ctx.shadowColor = 'rgba(10,25,35,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = `rgba(16,34,46,${alpha})`;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(190,225,235,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

export function text(ctx, str, x, y, size, color = '#eef6f4', align = 'left',
                     weight = 600, font = '"Segoe UI", system-ui, sans-serif') {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// --- scenery pieces -------------------------------------------------------

function mountains(ctx, pal, baseY, amp, color, seed, snow) {
  const rnd = mulberry(seed);
  const peaks = [];
  for (let x = -60; x <= W + 60; x += 90 + rnd() * 70) {
    peaks.push([x, baseY - amp * (0.45 + rnd() * 0.75)]);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-60, baseY + 4);
  for (const [x, y] of peaks) ctx.lineTo(x, y);
  ctx.lineTo(W + 60, baseY + 4);
  ctx.closePath();
  ctx.fill();
  if (snow) {
    ctx.fillStyle = 'rgba(250,252,255,0.85)';
    for (const [x, y] of peaks) {
      if (y > baseY - amp * 0.78) continue;
      ctx.beginPath();
      ctx.moveTo(x - 20, y + 26);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 20, y + 26);
      ctx.lineTo(x + 7, y + 19);
      ctx.lineTo(x, y + 27);
      ctx.lineTo(x - 8, y + 18);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function pine(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1.6 * s, y - 8 * s, 3.2 * s, 9 * s);
  for (let i = 0; i < 3; i++) {
    const wHalf = (15 - i * 3.6) * s;
    const topY = y - (16 + i * 13) * s;
    ctx.beginPath();
    ctx.moveTo(x - wHalf, topY + 16 * s);
    ctx.lineTo(x, topY);
    ctx.lineTo(x + wHalf, topY + 16 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function treeline(ctx, pal, t) {
  const rnd = mulberry(4242);
  ctx.fillStyle = pal.tree;
  ctx.beginPath();
  ctx.moveTo(0, HORIZON + 3);
  for (let x = 0; x <= W; x += 46) ctx.lineTo(x, HORIZON - 8 - rnd() * 16);
  ctx.lineTo(W, HORIZON + 3);
  ctx.closePath();
  ctx.fill();
  const rnd2 = mulberry(777);
  for (let x = 6; x < W; x += 17 + rnd2() * 20) {
    pine(ctx, x, HORIZON + 2, 0.55 + rnd2() * 0.85, pal.tree);
  }
  // A couple of hero pines framing the left shore.
  pine(ctx, 52, HORIZON + 66, 2.5, mix('#1e3a34', '#16282e', t));
  pine(ctx, 118, HORIZON + 52, 1.9, mix('#24463c', '#1a3038', t));
  pine(ctx, 1236, HORIZON + 58, 2.2, mix('#1e3a34', '#16282e', t));
}

function clouds(ctx, t, dayT) {
  ctx.save();
  const drift = (t * 6) % (W + 420);
  const spots = [[180, 84, 1.1], [520, 58, 0.8], [860, 102, 1.25], [1140, 66, 0.9], [380, 140, 0.65]];
  for (const [cx, cy, s] of spots) {
    const x = ((cx + drift) % (W + 420)) - 210;
    ctx.fillStyle = dayT > 0.8 ? 'rgba(250,205,180,0.75)' : 'rgba(255,252,246,0.82)';
    for (const [ox, oy, r] of [[0, 0, 34], [-36, 8, 24], [38, 9, 26], [-12, -13, 25], [20, -10, 22]]) {
      ctx.beginPath();
      ctx.ellipse(x + ox * s, cy + oy * s, r * s * 1.5, r * s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function birds(ctx, t) {
  ctx.save();
  ctx.strokeStyle = 'rgba(35,50,66,0.75)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 263 + t * (13 + i * 2)) % (W + 160)) - 80;
    const by = 92 + i * 26 + Math.sin(t * 0.9 + i * 2) * 7;
    const flap = Math.sin(t * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
  ctx.restore();
}

function water(ctx, pal, t, dayT) {
  const g = ctx.createLinearGradient(0, HORIZON, 0, H);
  g.addColorStop(0, pal.waterTop);
  g.addColorStop(0.35, mix('#4d8698', '#33586e', dayT));
  g.addColorStop(1, pal.waterBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON, W, H - HORIZON);

  // Sun glitter column.
  const rnd = mulberry(99);
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const fy = rnd();
    const y = HORIZON + 8 + fy * (H - HORIZON - 30);
    const spread = 26 + fy * 150;
    const x = pal.sunX + (rnd() * 2 - 1) * spread + Math.sin(t * 1.6 + i) * 6;
    const wHalf = 5 + rnd() * 20 * (0.4 + fy);
    ctx.globalAlpha = (0.10 + rnd() * 0.30) * (1 - fy * 0.45);
    ctx.fillStyle = pal.sun;
    ctx.beginPath();
    ctx.ellipse(x, y, wHalf, 1.6 + fy * 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Drifting wave strokes.
  ctx.save();
  ctx.strokeStyle = 'rgba(235,248,250,0.28)';
  ctx.lineCap = 'round';
  const wrnd = mulberry(31337);
  for (let i = 0; i < 46; i++) {
    const baseX = wrnd() * W;
    const y = HORIZON + 16 + wrnd() * (H - HORIZON - 46);
    const len = 22 + wrnd() * 64;
    const x = baseX + Math.sin(t * 0.55 + i * 1.9) * 12;
    ctx.lineWidth = 1.4 + (y - HORIZON) / 220;
    ctx.globalAlpha = 0.35 + wrnd() * 0.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y - 2.5, x + len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function fishShadows(ctx, t) {
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const speed = 14 + i * 4;
    const span = W + 320;
    const raw = (i * 211 + t * speed) % span;
    const x = i % 2 ? span - raw - 160 : raw - 160;
    const y = 448 + (i * 37) % 210 + Math.sin(t * 0.8 + i * 2.4) * 9;
    const s = 0.7 + (y - 440) / 260;
    const dir = i % 2 ? -1 : 1;
    ctx.fillStyle = 'rgba(14,38,52,0.34)';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * s, s);
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-38, 0);
    ctx.lineTo(-62, -13 + Math.sin(t * 6 + i) * 3);
    ctx.lineTo(-62, 13 + Math.sin(t * 6 + i) * 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function lilyPads(ctx, t) {
  const pads = [[1058, 612, 34], [1136, 648, 44], [980, 660, 30], [1196, 592, 26], [1108, 566, 20]];
  for (const [x, y, r] of pads) {
    const bob = Math.sin(t * 1.1 + x) * 1.6;
    ctx.fillStyle = '#3f7a52';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, r, r * 0.34, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(x, y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y + bob - r * 0.08, r * 0.45, r * 0.14, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // One pink lotus.
  const [lx, ly] = [1136, 640];
  ctx.fillStyle = '#f2a7bb';
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.translate(lx, ly + Math.sin(t * 1.1 + 1136) * 1.6);
    ctx.rotate(i * 0.42);
    ctx.beginPath();
    ctx.ellipse(0, -11, 6.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#f7d774';
  ctx.beginPath(); ctx.arc(lx, ly - 4, 4.5, 0, Math.PI * 2); ctx.fill();
}

function reeds(ctx, t, dayT) {
  const clumps = [18, 64, 1218, 1262];
  for (const cx of clumps) {
    const rnd = mulberry(cx * 3);
    for (let i = 0; i < 9; i++) {
      const x = cx + (rnd() * 44 - 22);
      const hgt = 96 + rnd() * 84;
      const sway = Math.sin(t * 1.2 + x * 0.4) * 5;
      ctx.strokeStyle = mix('#3c6e4e', '#27463e', dayT);
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, H + 6);
      ctx.quadraticCurveTo(x + sway * 0.4, H - hgt * 0.6, x + sway, H - hgt);
      ctx.stroke();
      if (rnd() < 0.45) {  // cattail head
        ctx.fillStyle = '#6e4a2e';
        ctx.beginPath();
        ctx.ellipse(x + sway, H - hgt + 12, 4.6, 15, sway * 0.01, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function dock(ctx, dayT) {
  const wood = mix('#8a6544', '#5d4634', dayT);
  const woodDark = mix('#6e4f34', '#463325', dayT);
  // Posts going into the water.
  ctx.fillStyle = woodDark;
  for (const px of [36, 150, 268, 372]) {
    ctx.fillRect(px, DOCK_Y + 8, 17, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fillRect(px, DOCK_Y + 62, 17, 5);
    ctx.fillStyle = woodDark;
  }
  // Deck planks in slight perspective.
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.moveTo(-30, DOCK_Y);
  ctx.lineTo(398, DOCK_Y);
  ctx.lineTo(428, DOCK_Y + 42);
  ctx.lineTo(-30, DOCK_Y + 42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,26,16,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 9; i++) {
    const x = -20 + i * 47;
    ctx.beginPath();
    ctx.moveTo(x, DOCK_Y + 1);
    ctx.lineTo(x + 14, DOCK_Y + 41);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-30, DOCK_Y + 21);
  ctx.lineTo(412, DOCK_Y + 21);
  ctx.stroke();
  ctx.fillStyle = woodDark;
  ctx.fillRect(-30, DOCK_Y + 40, 458, 12);
  // Nail heads.
  ctx.fillStyle = 'rgba(30,20,14,0.7)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath(); ctx.arc(4 + i * 47, DOCK_Y + 9, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12 + i * 47, DOCK_Y + 33, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // Bucket, tackle box and a lantern for the evening.
  ctx.fillStyle = '#7d8b96';
  ctx.beginPath();
  ctx.moveTo(96, DOCK_Y - 34); ctx.lineTo(140, DOCK_Y - 34);
  ctx.lineTo(134, DOCK_Y); ctx.lineTo(102, DOCK_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d6b76';
  ctx.fillRect(94, DOCK_Y - 40, 48, 8);
  ctx.strokeStyle = '#4c585f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(118, DOCK_Y - 40, 21, Math.PI, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#b8563e';
  roundRect(ctx, 158, DOCK_Y - 30, 62, 30, 5); ctx.fill();
  ctx.fillStyle = '#93402c';
  ctx.fillRect(158, DOCK_Y - 30, 62, 9);
  ctx.strokeStyle = '#5d2a1c'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(189, DOCK_Y - 30, 15, Math.PI, Math.PI * 2); ctx.stroke();
  // Lantern (glows as dusk falls).
  const glow = clamp((dayT - 0.72) / 0.28, 0, 1);
  if (glow > 0) {
    const lg = ctx.createRadialGradient(356, DOCK_Y - 24, 4, 356, DOCK_Y - 24, 86);
    lg.addColorStop(0, `rgba(255,196,110,${0.55 * glow})`);
    lg.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(356, DOCK_Y - 24, 86, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#3c4650';
  ctx.fillRect(346, DOCK_Y - 44, 20, 5);
  ctx.fillRect(346, DOCK_Y - 6, 20, 6);
  ctx.fillStyle = mix('#cfd8dc', '#ffcf8a', glow);
  ctx.fillRect(349, DOCK_Y - 39, 14, 33);
  ctx.strokeStyle = '#3c4650'; ctx.lineWidth = 2;
  ctx.strokeRect(349, DOCK_Y - 39, 14, 33);
}

// The angler and rod. rodAngle in radians (0 = pointing right, negative =
// raised); bend 0..1 flexes the tip toward the fish. Returns the rod tip.
function angler(ctx, t, rodAngle, bend, dayT) {
  const { x, feet } = ANGLER;
  const bob = Math.sin(t * 1.7) * 1.6;
  const hipY = feet - 92 + bob;
  const shoulderY = feet - 148 + bob;
  const headY = feet - 172 + bob;

  // Soft shadow on the planks.
  ctx.fillStyle = 'rgba(30,20,12,0.30)';
  ctx.beginPath();
  ctx.ellipse(x + 6, feet + 8, 52, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs + waders.
  ctx.strokeStyle = '#4a5a4e';
  ctx.lineWidth = 17;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4, hipY); ctx.lineTo(x - 20, feet - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8, hipY); ctx.lineTo(x + 30, feet - 6); ctx.stroke();
  ctx.fillStyle = '#33413a';
  roundRect(ctx, x - 38, feet - 13, 34, 13, 5); ctx.fill();
  roundRect(ctx, x + 16, feet - 13, 36, 13, 5); ctx.fill();

  // Jacket torso (slight lean toward the water).
  const lean = 7 + bend * 9;
  ctx.fillStyle = mix('#c96f3a', '#a8552f', dayT);
  ctx.beginPath();
  ctx.moveTo(x - 24, hipY + 6);
  ctx.quadraticCurveTo(x - 30, shoulderY + 8, x - 14 + lean * 0.4, shoulderY - 8);
  ctx.lineTo(x + 26 + lean, shoulderY - 4);
  ctx.quadraticCurveTo(x + 34 + lean, hipY - 22, x + 24, hipY + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(x - 2 + lean * 0.6, shoulderY - 6, 5, hipY - shoulderY + 8);
  // Vest pockets.
  ctx.fillStyle = 'rgba(90,50,26,0.55)';
  roundRect(ctx, x - 18, hipY - 34, 18, 20, 3); ctx.fill();
  roundRect(ctx, x + 8 + lean * 0.5, hipY - 34, 18, 20, 3); ctx.fill();

  // Head, hat, scarf.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(x + 8 + lean, headY, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d4630';
  ctx.beginPath(); ctx.arc(x + 3 + lean, headY + 3, 15, Math.PI * 0.55, Math.PI * 1.5); ctx.fill();
  ctx.fillStyle = mix('#7a8a4e', '#5d6c3c', dayT);
  ctx.beginPath();
  ctx.ellipse(x + 8 + lean, headY - 12, 30, 7.5, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + 6 + lean, headY - 19, 17, 11, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b8563e';
  ctx.fillRect(x - 9 + lean, headY - 17, 31, 5);
  ctx.fillStyle = '#2e3a44';
  ctx.beginPath(); ctx.arc(x + 19 + lean, headY - 1, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,45,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 16 + lean, headY + 6, 6, 0.2, 1.5); ctx.stroke();
  ctx.fillStyle = '#e8c84a';
  roundRect(ctx, x - 6 + lean, shoulderY - 14, 30, 11, 5); ctx.fill();

  // Arms reaching to the rod grip.
  const grip = { x: x + 52 + lean, y: shoulderY + 34 };
  ctx.strokeStyle = mix('#c96f3a', '#a8552f', dayT);
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x + 18 + lean, shoulderY + 6);
  ctx.quadraticCurveTo(x + 44 + lean, shoulderY + 26, grip.x, grip.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 2 + lean, shoulderY + 10);
  ctx.quadraticCurveTo(x + 26 + lean, shoulderY + 44, grip.x - 14, grip.y + 13);
  ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(grip.x, grip.y, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(grip.x - 15, grip.y + 14, 7.5, 0, Math.PI * 2); ctx.fill();

  // Rod: quadratic curve from grip, tip flexed down by bend.
  const rodLen = 318;
  const tipStraight = {
    x: grip.x + Math.cos(rodAngle) * rodLen,
    y: grip.y + Math.sin(rodAngle) * rodLen,
  };
  const tip = {
    x: tipStraight.x - bend * 46,
    y: tipStraight.y + bend * 88,
  };
  const mid = {
    x: grip.x + Math.cos(rodAngle) * rodLen * 0.55,
    y: grip.y + Math.sin(rodAngle) * rodLen * 0.55 + bend * 26,
  };
  ctx.strokeStyle = '#4c3421';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(grip.x - Math.cos(rodAngle) * 30, grip.y - Math.sin(rodAngle) * 30);
  ctx.lineTo(grip.x + Math.cos(rodAngle) * 34, grip.y + Math.sin(rodAngle) * 34);
  ctx.stroke();
  ctx.strokeStyle = '#7a4a2a';
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(grip.x, grip.y);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,220,190,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(grip.x, grip.y - 1.6);
  ctx.quadraticCurveTo(mid.x, mid.y - 1.6, tip.x, tip.y - 1);
  ctx.stroke();
  // Guides.
  ctx.fillStyle = '#c8ccd2';
  for (const f of [0.35, 0.58, 0.8, 1]) {
    const gx = (1 - f) * (1 - f) * grip.x + 2 * (1 - f) * f * mid.x + f * f * tip.x;
    const gy = (1 - f) * (1 - f) * grip.y + 2 * (1 - f) * f * mid.y + f * f * tip.y;
    ctx.beginPath(); ctx.arc(gx, gy + 3, 3.4 - f * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  // Reel.
  ctx.fillStyle = '#39434c';
  ctx.beginPath(); ctx.arc(grip.x - 6, grip.y + 17, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath(); ctx.arc(grip.x - 6, grip.y + 17, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#39434c';
  ctx.lineWidth = 3;
  const spin = t * (bend > 0.15 ? 9 : 0.6);
  ctx.beginPath();
  ctx.moveTo(grip.x - 6, grip.y + 17);
  ctx.lineTo(grip.x - 6 + Math.cos(spin) * 15, grip.y + 17 + Math.sin(spin) * 15);
  ctx.stroke();

  return { tip, grip };
}

// Draw the whole environment. view: { dayT, t, rodAngle, rodBend }
export function drawScene(ctx, view) {
  const { dayT, t } = view;
  const pal = palette(dayT);

  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 6);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, HORIZON + 6);

  // Sun with halo.
  const halo = ctx.createRadialGradient(pal.sunX, pal.sunY, 6, pal.sunX, pal.sunY, 190);
  halo.addColorStop(0, pal.sun);
  halo.addColorStop(0.25, 'rgba(255,214,150,0.55)');
  halo.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(pal.sunX, pal.sunY, 190, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(pal.sunX, pal.sunY, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(pal.sunX, pal.sunY, 26, 0, Math.PI * 2); ctx.fill();

  clouds(ctx, t, dayT);
  mountains(ctx, pal, HORIZON, 168, pal.far, 1234, true);
  mountains(ctx, pal, HORIZON + 2, 104, pal.near, 987, false);
  birds(ctx, t);
  treeline(ctx, pal, dayT);
  water(ctx, pal, t, dayT);
  fishShadows(ctx, t);
  lilyPads(ctx, t);
  dock(ctx, dayT);
  const rod = angler(ctx, t, view.rodAngle, view.rodBend, dayT);
  reeds(ctx, t, dayT);

  // Evening vignette.
  if (dayT > 0.75) {
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(20,20,50,0)');
    v.addColorStop(1, `rgba(20,20,50,${(dayT - 0.75) * 0.9})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
  return rod;
}
