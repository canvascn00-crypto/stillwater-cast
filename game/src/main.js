// Stillwater Cast — a dawn-to-dusk fishing day on a mountain lake.
// Cast, wait for the bite, fight the fish on a tension line, log the catch,
// sell it at the dock shop and upgrade your gear before dusk.
import { SPECIES, LURES, drawFish, stars, mulberry } from './fish.js';
import { W, H, drawScene, panel, roundRect, text, lerp, clamp, mix } from './scene.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
if (!ctx) document.getElementById('fallback').style.display = 'flex';
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SERIF = 'Georgia, "Times New Roman", serif';

function fitCanvas() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * scale;
  canvas.height = H * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
fitCanvas();
addEventListener('resize', fitCanvas);

// --- game state -----------------------------------------------------------

const UPGRADES = [
  { id: 'rod',  name: 'Sturdy Rod',    icon: '🎣', costs: [60, 130, 240],
    blurb: 'Reel fish in faster, level by level.' },
  { id: 'line', name: 'Braided Line',  icon: '🧵', costs: [50, 110, 210],
    blurb: 'Tension builds more slowly. Fewer snaps.' },
  { id: 'lure', name: 'Lucky Tackle',  icon: '🍀', costs: [70, 150, 260],
    blurb: 'Your chosen lure attracts its favourites.' },
  { id: 'time', name: 'Lantern Oil',   icon: '🏮', costs: [45, 95, 180],
    blurb: '+4 casts and a longer evening, per level.' },
];

function loadBest() {
  try { return JSON.parse(localStorage.getItem('stillwater-best') || 'null'); }
  catch { return null; }
}

const G = {
  mode: 'title',            // title aim charge cast wait fight catch shop summary
  t: 0,
  dayT: 0.03,
  castsLeft: 18,
  coins: 20,
  lureIdx: 0,
  log: [],                  // {sp, kg, lenCm, value, sold, trophy}
  upgrades: { rod: 0, line: 0, lure: 0, time: 0 },
  power: 0, powerDir: 1,
  bobber: null,             // {x,y,tx,ty,fly}
  wait: null,               // {biteAt, biteT, nibbleAt, scared}
  hooked: null,             // fight state
  lastCatch: null,
  particles: [],
  ripples: [],
  toast: null,              // {msg, until}
  paused: false,
  help: false,
  holding: false,
  best: loadBest(),
  dayEarned: 0,
  escapes: 0,
};

let buttons = [];
function button(x, y, w, h, label, action, opts = {}) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = opts.disabled ? 'rgba(90,105,115,0.55)'
    : hover ? (opts.color || '#e8a84c') : (opts.color || '#d98e3a');
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 17,
       opts.disabled ? '#c4cfd4' : '#2a1c0e', 'center', 700);
  ctx.restore();
  if (!opts.disabled) buttons.push({ x, y, w, h, action });
}

function toast(msg, secs = 2.6) {
  G.toast = { msg, until: G.t + secs };
}

function clockLabel() {
  const mins = 360 + G.dayT * 810;
  const hh = Math.floor(mins / 60);
  const mm = Math.floor(mins % 60);
  const phase = G.dayT < 0.16 ? 'Dawn' : G.dayT < 0.42 ? 'Morning'
    : G.dayT < 0.68 ? 'Afternoon' : G.dayT < 0.9 ? 'Golden hour' : 'Dusk';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${phase}`;
}

const unsoldValue = () => G.log.filter(e => !e.sold).reduce((s, e) => s + e.value, 0);
const dayWorth = () => G.coins + unsoldValue();
const totalKg = () => G.log.reduce((s, e) => s + e.kg, 0);

function makeCatch(sp, kg, sold = false) {
  const trophy = kg > sp.kg[0] + (sp.kg[1] - sp.kg[0]) * 0.85;
  const value = Math.max(2, Math.round(kg * sp.perKg * (trophy ? 1.5 : 1)));
  const lenCm = Math.round(14 + 34 * Math.cbrt(kg) * (sp.long ? 1.35 : 1));
  return { sp, kg, lenCm, value, sold, trophy };
}

function rollFish(zone) {
  const lure = LURES[G.lureIdx].id;
  const weights = SPECIES.map(sp => {
    let w = [0, 11, 7.5, 4.2, 2.0, 0.9][sp.rarity];
    const dz = Math.abs(sp.zone - zone);
    w *= dz === 0 ? 3.2 : dz === 1 ? 1.0 : 0.32;
    if (sp.lure === lure) w *= 2.1 + G.upgrades.lure * 0.9;
    if (lure === 'glowfly' && G.dayT > 0.72 && sp.rarity >= 4) w *= 2.4;
    if (sp.rarity >= 4 && G.dayT < 0.1) w *= 0.5;
    return w;
  });
  let sum = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * sum;
  let sp = SPECIES[0];
  for (let i = 0; i < SPECIES.length; i++) {
    roll -= weights[i];
    if (roll <= 0) { sp = SPECIES[i]; break; }
  }
  const kg = sp.kg[0] + (sp.kg[1] - sp.kg[0]) * Math.pow(Math.random(), 1.55);
  return makeCatch(sp, Math.round(kg * 100) / 100);
}

// --- flow -----------------------------------------------------------------

function startDay() {
  G.mode = 'aim';
  G.dayT = 0.03;
  G.castsLeft = 18;
  G.coins = 20;
  G.log = [];
  G.upgrades = { rod: 0, line: 0, lure: 0, time: 0 };
  G.dayEarned = 0;
  G.escapes = 0;
  G.bobber = null;
  G.hooked = null;
  toast('Dawn on Stillwater Lake. Hold SPACE to cast!', 3.4);
  sound.ensure();
  sound.startAmbient();
}

function beginCharge() {
  if (G.mode !== 'aim') return;
  G.mode = 'charge';
  G.power = 0;
  G.powerDir = 1;
}

function releaseCast() {
  if (G.mode !== 'charge') return;
  const p = G.power;
  G.castsLeft--;
  G.dayT = Math.min(1, G.dayT + 0.030);
  const tx = 575 + p * 565;
  const ty = 552 - p * 158;
  G.bobber = { x: 640, y: 205, sx: 640, sy: 205, tx, ty, fly: 0, power: p };
  G.mode = 'cast';
  sound.cast();
}

function landBobber() {
  const b = G.bobber;
  b.x = b.tx; b.y = b.ty;
  splash(b.x, b.y, 14, 0.8);
  ripple(b.x, b.y, 46);
  sound.splash(false);
  const zone = b.power < 0.38 ? 0 : b.power < 0.74 ? 1 : 2;
  G.wait = {
    zone,
    biteAt: G.t + 2.2 + Math.random() * 4.5 - (LURES[G.lureIdx].id === 'worm' ? 0.7 : 0),
    biteT: 0,
    nibbleAt: G.t + 1 + Math.random() * 1.6,
    approach: 0,
  };
  G.mode = 'wait';
}

function strike() {
  if (G.mode !== 'wait') return;
  if (G.wait.biteT > 0) {
    const caught = rollFish(G.wait.zone);
    const dist = 13 + G.bobber.power * 27;
    G.hooked = {
      ...caught,
      dist, maxDist: dist,
      tension: 34,
      stamina: 100,
      phase: Math.random() * 6.28,
      jumpT: -1,
      nextJump: G.t + 1.6 + Math.random() * 2.4,
      snapT: 0, slackT: 0,
      reelClickAt: 0,
      seed: 1 + Math.floor(Math.random() * 900),
    };
    G.mode = 'fight';
    splash(G.bobber.x, G.bobber.y, 26, 1.2);
    ripple(G.bobber.x, G.bobber.y, 70);
    sound.hook();
    sound.splash(true);
    toast('Hooked! Hold to reel — ease off when it surges!', 2.8);
  } else {
    G.escapes++;
    toast('Too soon — you scared it off. Wait for the dip!', 2.6);
    sound.miss();
    endCast();
  }
}

function endCast() {
  G.bobber = null;
  G.wait = null;
  G.hooked = null;
  if (G.castsLeft <= 0 || G.dayT >= 0.999) finishDay();
  else G.mode = 'aim';
}

function landFish() {
  const h = G.hooked;
  const entry = makeCatch(h.sp, h.kg);
  entry.trophy = h.trophy;
  entry.value = h.value;
  entry.lenCm = h.lenCm;
  G.log.push(entry);
  G.lastCatch = entry;
  G.mode = 'catch';
  G.hooked = null;
  G.bobber = null;
  splash(500, 520, 30, 1.3);
  sound.jingle(h.sp.rarity);
  sound.splash(true);
}

function loseFish(reason) {
  G.escapes++;
  toast(reason, 3);
  if (reason.includes('snapped')) sound.snap(); else sound.miss();
  endCast();
}

function finishDay() {
  const soldNow = unsoldValue();
  if (soldNow > 0) {
    G.coins += soldNow;
    G.dayEarned += soldNow;
    for (const e of G.log) e.sold = true;
  }
  G.mode = 'summary';
  const bestFish = G.log.reduce((a, e) => (!a || e.value > a.value ? e : a), null);
  const record = { coins: G.coins, count: G.log.length, kg: Math.round(totalKg() * 10) / 10 };
  if (!G.best || record.coins > G.best.coins) {
    G.best = record;
    try { localStorage.setItem('stillwater-best', JSON.stringify(record)); } catch { /* private mode */ }
  }
  G.summaryBest = bestFish;
  sound.fanfare();
}

function sellAll() {
  const v = unsoldValue();
  if (v <= 0) { sound.denied(); return; }
  G.coins += v;
  G.dayEarned += v;
  for (const e of G.log) e.sold = true;
  sound.coin();
  toast(`Sold the day's catch for ${v} coins.`, 2.6);
}

function buyUpgrade(up) {
  const lvl = G.upgrades[up.id];
  if (lvl >= 3) return;
  const cost = up.costs[lvl];
  if (G.coins < cost) { sound.denied(); toast('Not enough coins — sell some fish first.', 2.4); return; }
  G.coins -= cost;
  G.upgrades[up.id]++;
  if (up.id === 'time') {
    G.castsLeft += 4;
    G.dayT = Math.max(0.03, G.dayT - 0.05);
  }
  sound.buy();
  toast(`${up.name} upgraded to level ${G.upgrades[up.id]}!`, 2.6);
}

// --- particles & ripples ----------------------------------------------------

function splash(x, y, n, power = 1) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y,
      vx: (Math.random() * 2 - 1) * 95 * power,
      vy: -(70 + Math.random() * 150) * power,
      life: 0.55 + Math.random() * 0.4,
      age: 0,
      r: 1.6 + Math.random() * 3.2,
    });
  }
}
function ripple(x, y, maxR) {
  G.ripples.push({ x, y, r: 6, maxR, age: 0 });
}

// --- update -----------------------------------------------------------------

function fishPos(h) {
  const x = 478 + h.dist * 16.5;
  const y = 556 - h.dist * 4.1;
  return { x, y };
}

function update(dt) {
  G.t += dt;
  if (G.paused || G.help) return;

  // The day drifts by while you fish; casts cost extra daylight.
  if (['aim', 'charge', 'wait', 'fight'].includes(G.mode)) {
    G.dayT = Math.min(1, G.dayT + dt / (7.5 * 60));
    if (G.dayT >= 1 && G.mode === 'aim') { finishDay(); return; }
  }

  for (const p of G.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 520 * dt;
  }
  G.particles = G.particles.filter(p => p.age < p.life);
  for (const r of G.ripples) { r.age += dt; r.r = 6 + (r.maxR - 6) * Math.min(1, r.age / 1.4); }
  G.ripples = G.ripples.filter(r => r.age < 1.5);

  if (G.mode === 'charge') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
  }

  if (G.mode === 'cast' && G.bobber) {
    const b = G.bobber;
    b.fly += dt / 0.95;
    const f = Math.min(1, b.fly);
    b.x = lerp(b.sx, b.tx, f);
    b.y = lerp(b.sy, b.ty, f) - Math.sin(f * Math.PI) * 150;
    if (f >= 1) landBobber();
  }

  if (G.mode === 'wait' && G.wait) {
    const w = G.wait;
    w.approach = clamp(w.approach + dt * 0.16, 0, 1);
    if (w.biteT > 0) {
      w.biteT -= dt;
      if (w.biteT <= 0) {
        G.escapes++;
        toast('It spat the hook… strike the moment the bobber dips!', 2.8);
        sound.miss();
        endCast();
      }
    } else if (G.t >= w.biteAt) {
      w.biteT = 0.85;
      ripple(G.bobber.x, G.bobber.y, 58);
      splash(G.bobber.x, G.bobber.y, 8, 0.55);
      sound.plip();
    } else if (G.t >= w.nibbleAt) {
      w.nibbleAt = G.t + 1.1 + Math.random() * 1.8;
      ripple(G.bobber.x + (Math.random() * 30 - 15), G.bobber.y + 4, 34);
      if (Math.random() < 0.5) sound.plip();
    }
  }

  if (G.mode === 'fight' && G.hooked) {
    const h = G.hooked;
    const surge = Math.pow(Math.max(0, Math.sin(G.t * (1.5 + h.sp.fight * 0.5) + h.phase)), 2);
    const staminaF = 0.45 + 0.55 * (h.stamina / 100);
    const pull = h.sp.fight * (0.35 + surge * 1.15) * staminaF;
    h.surge = surge;

    if (h.jumpT >= 0) {
      h.jumpT += dt / 0.95;
      if (h.jumpT >= 1) {
        h.jumpT = -1;
        const p = fishPos(h);
        splash(p.x, p.y, 30, 1.25);
        ripple(p.x, p.y, 76);
        sound.splash(true);
      }
    } else if (G.t >= h.nextJump && h.dist > 4) {
      h.jumpT = 0;
      h.nextJump = G.t + 3.6 + Math.random() * 3.2;
      const p = fishPos(h);
      splash(p.x, p.y, 22, 1.1);
      sound.splash(true);
      if (G.holding) h.tension += 14;
    }

    if (G.holding) {
      const reelRate = (3.4 + G.upgrades.rod * 0.7) * clamp(1.18 - pull * 0.38, 0.25, 1.18);
      h.dist -= reelRate * dt;
      h.tension += dt * (18 + pull * 30 - G.upgrades.line * 5);
      h.stamina = Math.max(0, h.stamina - dt * (8 + pull * 7));
      if (G.t >= h.reelClickAt) { h.reelClickAt = G.t + 0.09; sound.click(); }
      if (Math.random() < dt * 7) {
        const p = fishPos(h);
        splash(p.x, p.y, 3, 0.6);
      }
    } else {
      h.tension -= dt * 55;
      h.dist += pull * 1.1 * dt;
      h.stamina = Math.min(100, h.stamina + dt * 1.6);
    }
    h.dist = clamp(h.dist, 0, 46);
    h.tension = clamp(h.tension, 0, 112);

    if (h.tension > 96) {
      h.snapT += dt;
      if (h.snapT > 0.85) { loseFish('The line snapped! Ease off in the red zone.'); return; }
    } else h.snapT = Math.max(0, h.snapT - dt * 2);

    if (h.tension < 7 && h.dist > 3.5) {
      h.slackT += dt;
      if (h.slackT > 2.6) { loseFish('Too much slack — it shook the hook free.'); return; }
    } else h.slackT = Math.max(0, h.slackT - dt * 2);

    if (h.dist <= 1.15) landFish();
  }
}

// --- input ------------------------------------------------------------------

const mouse = { x: -99, y: -99 };
let pressConsumed = false;

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}

function pressStart() {
  sound.ensure();
  if (G.paused || G.help) return;
  if (G.mode === 'title') { startDay(); return; }
  if (G.mode === 'summary') { G.mode = 'title'; return; }
  if (G.mode === 'catch') { endCast(); return; }
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'wait') strike();
  G.holding = true;
}
function pressEnd() {
  G.holding = false;
  if (G.mode === 'charge') releaseCast();
}

canvas.addEventListener('mousemove', e => Object.assign(mouse, canvasPos(e)));
canvas.addEventListener('mousedown', e => {
  Object.assign(mouse, canvasPos(e));
  const hit = buttons.find(b => mouse.x >= b.x && mouse.x <= b.x + b.w &&
                                mouse.y >= b.y && mouse.y <= b.y + b.h);
  pressConsumed = !!hit;
  if (hit) { sound.ensure(); hit.action(); return; }
  pressStart();
});
addEventListener('mouseup', () => { if (!pressConsumed) pressEnd(); pressConsumed = false; });
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  const t = e.changedTouches[0];
  Object.assign(mouse, canvasPos(t));
  const hit = buttons.find(b => mouse.x >= b.x && mouse.x <= b.x + b.w &&
                                mouse.y >= b.y && mouse.y <= b.y + b.h);
  pressConsumed = !!hit;
  if (hit) { sound.ensure(); hit.action(); return; }
  pressStart();
}, { passive: false });
canvas.addEventListener('touchend', e => {
  e.preventDefault();
  if (!pressConsumed) pressEnd();
  pressConsumed = false;
}, { passive: false });

addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); pressStart(); }
  else if (k === '1' || k === '2' || k === '3') {
    if (G.mode === 'aim' || G.mode === 'title') {
      G.lureIdx = Number(k) - 1;
      toast(`Lure: ${LURES[G.lureIdx].name} — ${LURES[G.lureIdx].blurb}.`, 2.2);
    }
  } else if (k === 'b') {
    if (G.mode === 'aim') G.mode = 'shop';
    else if (G.mode === 'shop') G.mode = 'aim';
  } else if (k === 'p' || k === 'escape') {
    if (G.mode === 'shop' && k === 'escape') G.mode = 'aim';
    else if (G.help) G.help = false;
    else G.paused = !G.paused;
  } else if (k === 'm') {
    toast(sound.toggleMute() ? 'Sound off (M)' : 'Sound on (M)', 1.6);
  } else if (k === 'h') {
    G.help = !G.help;
  } else if (k === 'enter') {
    if (G.mode === 'title') startDay();
    else if (G.mode === 'catch') endCast();
    else if (G.mode === 'summary') G.mode = 'title';
  }
});
addEventListener('keyup', e => {
  if (e.key === ' ') { e.preventDefault(); pressEnd(); }
});

// --- drawing: HUD and panels ------------------------------------------------

function drawHud() {
  ctx.save();
  ctx.fillStyle = 'rgba(14,32,44,0.82)';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = 'rgba(190,225,235,0.28)';
  ctx.fillRect(0, 56, W, 1.6);
  text(ctx, 'Stillwater Cast', 24, 29, 21, '#f4e3bb', 'left', 700, SERIF);
  text(ctx, `◷ ${clockLabel()}`, 232, 29, 17, '#dceef2');
  text(ctx, `Casts left  ${G.castsLeft}`, 470, 29, 17, G.castsLeft <= 3 ? '#ffb08a' : '#dceef2');
  text(ctx, `● ${G.coins} coins`, 616, 29, 17, '#ffd97a');
  text(ctx, `Caught  ${G.log.length}`, 756, 29, 17, '#dceef2');
  text(ctx, `Day's worth  ${dayWorth()}`, 884, 29, 17, '#a8e6c3');
  ctx.restore();
  if (G.mode === 'aim') button(1096, 10, 84, 36, 'Shop (B)', () => { G.mode = 'shop'; }, { size: 15 });
  button(1190, 10, 36, 36, sound.muted ? '✕' : '♪', () => {
    toast(sound.toggleMute() ? 'Sound off (M)' : 'Sound on (M)', 1.6);
  }, { size: 16, color: '#9fc6c9' });
  button(1232, 10, 36, 36, '?', () => { G.help = !G.help; }, { size: 16, color: '#9fc6c9' });
}

function drawLog(x, y, w, maxRows = 7) {
  const rows = G.log.slice(-maxRows);
  const h = 92 + Math.max(1, rows.length) * 31;
  panel(ctx, x, y, w, h, 0.88);
  text(ctx, "Today's log", x + 18, y + 26, 19, '#f4e3bb', 'left', 700, SERIF);
  text(ctx, `${G.log.length} fish · ${totalKg().toFixed(1)} kg`, x + w - 18, y + 26, 14.5, '#b9d4dc', 'right');
  ctx.fillStyle = 'rgba(190,225,235,0.25)';
  ctx.fillRect(x + 16, y + 42, w - 32, 1.4);
  if (!rows.length) {
    text(ctx, 'Nothing yet — the lake is waiting.', x + 18, y + 68, 15, '#9fb8c2');
  }
  rows.forEach((e, i) => {
    const ry = y + 66 + i * 31;
    ctx.save();
    ctx.translate(x + 34, ry);
    ctx.globalAlpha = e.sold ? 0.45 : 1;
    drawFish(ctx, e.sp, 44, 0, 3 + i);
    ctx.restore();
    text(ctx, e.sp.name + (e.trophy ? ' ★' : ''), x + 66, ry, 15.5,
         e.sold ? '#8aa4ae' : '#eef6f4', 'left', 600);
    text(ctx, `${e.kg.toFixed(2)} kg`, x + w - 92, ry, 14.5, '#b9d4dc', 'right');
    text(ctx, e.sold ? 'sold' : `${e.value} ●`, x + w - 18, ry, 14.5,
         e.sold ? '#8aa4ae' : '#ffd97a', 'right', 700);
  });
  const fy = y + h - 24;
  ctx.fillStyle = 'rgba(190,225,235,0.25)';
  ctx.fillRect(x + 16, fy - 16, w - 32, 1.4);
  text(ctx, `Unsold ${unsoldValue()} ●   ·   Day's worth ${dayWorth()} ●`,
       x + w / 2, fy, 15, '#a8e6c3', 'center', 700);
  return h;
}

function drawLures() {
  const y = 648;
  text(ctx, 'LURE', 24, y - 12, 12, 'rgba(238,246,244,0.85)', 'left', 700);
  LURES.forEach((lure, i) => {
    const x = 20 + i * 188;
    const active = i === G.lureIdx;
    ctx.save();
    roundRect(ctx, x, y, 178, 52, 11);
    ctx.fillStyle = active ? 'rgba(232,168,76,0.94)' : 'rgba(16,34,46,0.78)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffe9bd' : 'rgba(190,225,235,0.4)';
    ctx.lineWidth = active ? 2.2 : 1.3;
    ctx.stroke();
    ctx.fillStyle = lure.color;
    ctx.beginPath(); ctx.arc(x + 22, y + 26, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,40,0.6)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x + 22, y + 26, 9, 0, Math.PI * 2); ctx.stroke();
    text(ctx, `${lure.key} · ${lure.name}`, x + 40, y + 19, 14,
         active ? '#2a1c0e' : '#eef6f4', 'left', 700);
    text(ctx, lure.blurb, x + 40, y + 38, 11.5, active ? '#5d4630' : '#a9c2cc');
    ctx.restore();
    if (G.mode === 'aim') {
      buttons.push({ x, y, w: 178, h: 52, action: () => { G.lureIdx = i; } });
    }
  });
}

function hint() {
  const hints = {
    aim: 'Hold SPACE / mouse to charge your cast — longer casts reach deeper water',
    charge: 'Release to cast! Near · mid-lake · far water hold different fish',
    cast: 'Away it goes…',
    wait: G.wait && G.wait.biteT > 0 ? 'NOW! Press SPACE to strike!'
      : 'Watch the bobber… strike the instant it dips',
    fight: null,
    catch: 'Press SPACE to cast again',
    shop: 'Sell fish, upgrade gear — B or Esc to return to the dock',
    title: 'SPACE or click to start the day',
    summary: 'SPACE to return to the title',
  };
  const msg = hints[G.mode];
  if (!msg) return;
  ctx.save();
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 44;
  roundRect(ctx, W / 2 - w / 2 + 130, 676, w, 34, 17);
  ctx.fillStyle = 'rgba(14,32,44,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,235,0.3)';
  ctx.stroke();
  const urgent = G.mode === 'wait' && G.wait && G.wait.biteT > 0;
  text(ctx, msg, W / 2 + 130, 694, 16, urgent ? '#ffd97a' : '#e8f2f0', 'center', 700);
  ctx.restore();
}

function drawToast() {
  if (!G.toast || G.t > G.toast.until) return;
  const fade = clamp((G.toast.until - G.t) / 0.4, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(G.toast.msg).width + 52;
  roundRect(ctx, W / 2 - w / 2, 72, w, 42, 21);
  ctx.fillStyle = 'rgba(20,42,56,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,227,187,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, G.toast.msg, W / 2, 94, 19, '#f7ecd2', 'center', 700);
  ctx.restore();
}

function drawPower() {
  if (G.mode !== 'charge') return;
  const x = 420, y = 596, w = 470;
  panel(ctx, x - 18, y - 34, w + 36, 86, 0.85);
  text(ctx, 'CAST POWER', x, y - 14, 13, '#b9d4dc', 'left', 700);
  const zone = G.power < 0.38 ? 'Near water' : G.power < 0.74 ? 'Mid-lake' : 'Far water';
  text(ctx, zone, x + w, y - 14, 15, '#ffd97a', 'right', 700);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fc98a');
  grad.addColorStop(0.55, '#e8c84a');
  grad.addColorStop(1, '#e07840');
  roundRect(ctx, x, y, w, 22, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, 22, 11);
  ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * G.power, 22);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const f of [0.38, 0.74]) ctx.fillRect(x + w * f - 1, y - 3, 2, 28);
}

function drawFightMeter() {
  if (G.mode !== 'fight' || !G.hooked) return;
  const h = G.hooked;
  const x = 400, y = 562, w = 560;
  panel(ctx, x - 20, y - 16, w + 40, 128, 0.88);
  text(ctx, `${h.sp.name}  ·  ${h.kg.toFixed(2)} kg`, x, y + 6, 18, '#f4e3bb', 'left', 700, SERIF);
  text(ctx, `${Math.max(0, h.dist).toFixed(1)} m out`, x + w, y + 6, 16, '#dceef2', 'right', 700);

  // Tension bar with safe / danger zones.
  const ty = y + 26;
  roundRect(ctx, x, ty, w, 24, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, ty, w, 24, 12);
  ctx.clip();
  ctx.fillStyle = 'rgba(127,201,138,0.55)';
  ctx.fillRect(x + w * 0.14, ty, w * 0.58, 24);          // safe zone
  ctx.fillStyle = 'rgba(232,200,74,0.65)';
  ctx.fillRect(x + w * 0.72, ty, w * 0.14, 24);
  ctx.fillStyle = 'rgba(224,84,60,0.8)';
  ctx.fillRect(x + w * 0.86, ty, w * 0.14, 24);          // snap zone
  const tCol = h.tension > 86 ? '#ff5a3c' : h.tension > 72 ? '#e8c84a' : '#a8e6c3';
  ctx.fillStyle = tCol;
  ctx.fillRect(x, ty, w * clamp(h.tension / 112, 0, 1), 24);
  ctx.restore();
  text(ctx, 'TENSION', x + 10, ty + 13, 12, '#10222e', 'left', 800);
  if (h.tension > 86) {
    text(ctx, '⚠ LINE ABOUT TO SNAP — RELEASE!', x + w / 2, ty + 13, 15, '#fff', 'center', 800);
  } else if (h.slackT > 0.7) {
    text(ctx, '⚠ TOO MUCH SLACK — REEL!', x + w / 2, ty + 13, 15, '#ffe9bd', 'center', 800);
  } else if (h.surge > 0.55) {
    text(ctx, 'It is surging…', x + w / 2, ty + 13, 14.5, '#10222e', 'center', 700);
  }

  // Fish stamina + distance progress.
  const sy = y + 64;
  text(ctx, 'Fish stamina', x, sy + 8, 13, '#b9d4dc');
  roundRect(ctx, x + 104, sy, 196, 15, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  roundRect(ctx, x + 104, sy, 196 * (h.stamina / 100), 15, 7);
  ctx.fillStyle = '#7fb3d9';
  ctx.fill();
  text(ctx, 'To the dock', x + 330, sy + 8, 13, '#b9d4dc');
  roundRect(ctx, x + 424, sy, 136, 15, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fill();
  roundRect(ctx, x + 424, sy, 136 * clamp(1 - h.dist / h.maxDist, 0, 1), 15, 7);
  ctx.fillStyle = '#a8e6c3';
  ctx.fill();
}

// --- drawing: line, bobber, fish --------------------------------------------

function rodPose() {
  switch (G.mode) {
    case 'charge': return { angle: lerp(-0.60, -1.18, G.power), bend: 0.10 + G.power * 0.30 };
    case 'cast': return { angle: -0.30, bend: 0.06 };
    case 'wait': return { angle: -0.55, bend: G.wait && G.wait.biteT > 0 ? 0.34 : 0.12 };
    case 'fight': return { angle: -0.78, bend: 0.18 + clamp(G.hooked.tension / 112, 0, 1) * 0.78 };
    case 'catch': return { angle: -0.92, bend: 0.22 };
    case 'shop': return { angle: -0.48, bend: 0.05 };
    default: return { angle: -0.62, bend: 0.06 };
  }
}

function drawBobber(x, y, dip = 0) {
  ctx.save();
  ctx.translate(x, y + dip);
  ctx.fillStyle = 'rgba(20,45,60,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 5, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#f4f1e6'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 10, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#d94f3d'; ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,50,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#39434c'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, -24); ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(0, -26, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawEntities(rod) {
  // Ripples under everything else.
  for (const r of G.ripples) {
    ctx.save();
    ctx.globalAlpha = 0.55 * (1 - r.age / 1.5);
    ctx.strokeStyle = '#eaf6f8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.30, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r * 0.62, r.r * 0.19, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  let lineTarget = null;
  let sag = 46;

  if ((G.mode === 'wait' || G.mode === 'cast') && G.bobber) {
    const b = G.bobber;
    // A shadow slides in under the bobber as the bite approaches.
    if (G.mode === 'wait' && G.wait) {
      const a = G.wait.approach;
      const sx = b.x - 190 * (1 - a) - 26;
      const sy = b.y + 34 - a * 16 + Math.sin(G.t * 2.2) * 3;
      ctx.save();
      ctx.fillStyle = 'rgba(14,38,52,0.42)';
      ctx.translate(sx, sy);
      ctx.beginPath(); ctx.ellipse(0, 0, 46, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-42, 0);
      ctx.lineTo(-68, -14 + Math.sin(G.t * 7) * 4);
      ctx.lineTo(-68, 14 + Math.sin(G.t * 7) * 4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const bobbing = G.mode === 'wait' ? Math.sin(G.t * 2.6) * 2.4 : 0;
    const dip = G.wait && G.wait.biteT > 0 ? 11 + Math.sin(G.t * 26) * 2 : 0;
    drawBobber(b.x, b.y + bobbing, dip);
    lineTarget = { x: b.x, y: b.y + bobbing + dip - 24 };
    sag = G.mode === 'cast' ? 12 : 40;
    if (G.wait && G.wait.biteT > 0) {
      const pulse = 1 + Math.sin(G.t * 18) * 0.12;
      ctx.save();
      ctx.translate(b.x + 34, b.y - 58);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b8563e'; ctx.lineWidth = 2.4; ctx.stroke();
      text(ctx, '!', 0, 1, 26, '#b8563e', 'center', 800);
      ctx.restore();
    }
  }

  if (G.mode === 'fight' && G.hooked) {
    const h = G.hooked;
    const p = fishPos(h);
    const len = clamp(105 + Math.cbrt(h.kg) * 62, 120, 265);
    if (h.jumpT >= 0) {
      const jt = h.jumpT;
      const jx = p.x - jt * 46;
      const jy = p.y - Math.sin(jt * Math.PI) * 108;
      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(lerp(-0.85, 0.75, jt));
      if (jt > 0.5) ctx.scale(-1, 1);
      drawFish(ctx, h.sp, len, Math.sin(G.t * 16) * 0.9, h.seed);
      ctx.restore();
      lineTarget = { x: jx - len * 0.42, y: jy - 6 };
    } else {
      // Submerged: shadow, dorsal fin cutting the surface, tail swirls.
      ctx.save();
      ctx.translate(p.x, p.y + 16 + Math.sin(G.t * 3) * 3);
      ctx.globalAlpha = 0.62;
      ctx.scale(-1, 1);
      drawFish(ctx, h.sp, len, Math.sin(G.t * 9) * 0.7, h.seed);
      ctx.restore();
      ctx.fillStyle = 'rgba(30,55,70,0.75)';
      ctx.beginPath();
      ctx.moveTo(p.x - 6, p.y + 2);
      ctx.quadraticCurveTo(p.x + 16, p.y - 26 - h.surge * 8, p.x + 34, p.y + 3);
      ctx.closePath(); ctx.fill();
      lineTarget = { x: p.x - len * 0.48, y: p.y + 8 };
    }
    sag = clamp(64 - h.tension * 0.58, 2, 64);
  }

  if (!lineTarget && ['aim', 'charge', 'title', 'shop', 'catch', 'summary'].includes(G.mode)) {
    // Lure dangling from the rod tip, swaying.
    const sway = Math.sin(G.t * 1.8) * 7;
    lineTarget = { x: rod.tip.x + 16 + sway, y: rod.tip.y + 58 };
    sag = 4;
    ctx.save();
    ctx.fillStyle = LURES[G.lureIdx].color;
    ctx.beginPath(); ctx.arc(lineTarget.x, lineTarget.y + 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c8ccd2'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lineTarget.x + 2, lineTarget.y + 13, 5, 0.4, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  if (lineTarget) {
    ctx.save();
    ctx.strokeStyle = 'rgba(245,250,250,0.88)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(rod.tip.x, rod.tip.y);
    ctx.quadraticCurveTo((rod.tip.x + lineTarget.x) / 2,
                         Math.max(rod.tip.y, lineTarget.y) + sag,
                         lineTarget.x, lineTarget.y);
    ctx.stroke();
    ctx.restore();
  }

  // Splash droplets on top.
  ctx.save();
  ctx.fillStyle = 'rgba(240,250,252,0.92)';
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// --- drawing: screens --------------------------------------------------------

function drawTitle() {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(16,32,48,0.42)');
  grad.addColorStop(0.55, 'rgba(16,32,48,0.05)');
  grad.addColorStop(1, 'rgba(16,32,48,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  text(ctx, 'STILLWATER CAST', W / 2 + 90, 128, 76, '#fdf3d8', 'center', 700, SERIF);
  text(ctx, 'One lake. One day. Dawn to dusk.', W / 2 + 90, 176, 23, '#e8f2f0', 'center', 600, SERIF);

  panel(ctx, 470, 214, 620, 330, 0.88);
  const lines = [
    ['Cast', 'Hold SPACE, release to throw. Far water hides bigger fish.'],
    ['Wait', 'Watch the bobber — strike the instant it dips.'],
    ['Fight', 'Hold to reel, release on the surge. Mind the tension!'],
    ['Sell & upgrade', 'Log every catch, sell at the shop, gear up before dusk.'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 258 + i * 52;
    text(ctx, head, 512, y, 19, '#ffd97a', 'left', 700, SERIF);
    text(ctx, body, 512, y + 24, 15.5, '#dceef2');
  });
  // A trio of the lake's residents.
  const trio = [SPECIES[3], SPECIES[6], SPECIES[9]];
  trio.forEach((sp, i) => {
    ctx.save();
    ctx.translate(600 + i * 190, 480);
    drawFish(ctx, sp, 128, Math.sin(G.t * 2 + i * 2) * 0.35, 11 + i * 7);
    ctx.restore();
    text(ctx, sp.name, 600 + i * 190, 518, 13.5, '#b9d4dc', 'center', 600);
  });
  button(640, 566, 300, 56, '▶  Start the day', () => startDay(), { size: 21 });
  if (G.best) {
    text(ctx, `Best day so far: ${G.best.coins} coins · ${G.best.count} fish · ${G.best.kg} kg`,
         W / 2 + 90, 652, 16, '#f4e3bb', 'center', 600);
  }
}

function drawCatch() {
  const e = G.lastCatch;
  if (!e) return;
  ctx.fillStyle = 'rgba(14,30,44,0.38)';
  ctx.fillRect(0, 56, W, H - 56);
  const x = 268, y = 104, w = 560, h = 512;
  panel(ctx, x, y, w, h, 0.94);
  text(ctx, e.trophy ? '★ TROPHY CATCH!' : 'Caught!', x + w / 2, y + 44, 34,
       e.trophy ? '#ffd97a' : '#f4e3bb', 'center', 700, SERIF);
  text(ctx, stars(e.sp.rarity), x + w / 2, y + 82, 24, '#e8c84a', 'center', 700);
  // Portrait pool.
  ctx.save();
  roundRect(ctx, x + 40, y + 106, w - 80, 190, 14);
  const pool = ctx.createLinearGradient(0, y + 106, 0, y + 296);
  pool.addColorStop(0, '#7fb3c4');
  pool.addColorStop(1, '#2c5468');
  ctx.fillStyle = pool;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(240,250,252,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(x + 120 + i * 90, y + 140 + (i % 2) * 120, 42, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.translate(x + w / 2, y + 202);
  drawFish(ctx, e.sp, 330, Math.sin(G.t * 3) * 0.4, 21);
  ctx.restore();
  text(ctx, e.sp.name, x + w / 2, y + 332, 32, '#eef6f4', 'center', 700, SERIF);
  text(ctx, e.sp.note, x + w / 2, y + 364, 16, '#b9d4dc', 'center', 500, SERIF);
  const stats = [
    ['Weight', `${e.kg.toFixed(2)} kg`],
    ['Length', `${e.lenCm} cm`],
    ['Value', `${e.value} coins`],
  ];
  stats.forEach(([k, v], i) => {
    const cx = x + 108 + i * 172;
    text(ctx, k.toUpperCase(), cx, y + 404, 13, '#9fb8c2', 'center', 700);
    text(ctx, v, cx, y + 432, 23, i === 2 ? '#ffd97a' : '#eef6f4', 'center', 700);
  });
  text(ctx, `Catch #${G.log.length} of the day · ${G.castsLeft} casts left · day's worth ${dayWorth()} coins`,
       x + w / 2, y + 470, 15, '#a8e6c3', 'center', 600);
  button(x + w / 2 - 130, y + h - 8, 260, 48,
         G.castsLeft > 0 ? 'Keep fishing →' : 'See the day →', () => endCast(), { size: 18 });
  drawLog(862, 104, 386, 8);
}

function drawShop() {
  ctx.fillStyle = 'rgba(14,30,44,0.42)';
  ctx.fillRect(0, 56, W, H - 56);
  const x = 196, y = 92, w = 600, h = 556;
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, 'Dockside Shop', x + 34, y + 42, 32, '#f4e3bb', 'left', 700, SERIF);
  text(ctx, `${clockLabel()} · ${G.castsLeft} casts left`, x + w - 34, y + 42, 15, '#b9d4dc', 'right');
  text(ctx, `● ${G.coins} coins`, x + 34, y + 82, 21, '#ffd97a', 'left', 700);
  text(ctx, `Unsold fish worth ${unsoldValue()} coins`, x + w - 34, y + 82, 16, '#dceef2', 'right');
  button(x + 34, y + 104, w - 68, 50,
         unsoldValue() > 0 ? `Sell all fish  (+${unsoldValue()} coins)` : 'No unsold fish',
         () => sellAll(), { size: 19, disabled: unsoldValue() <= 0 });

  UPGRADES.forEach((up, i) => {
    const ry = y + 182 + i * 82;
    const lvl = G.upgrades[up.id];
    ctx.save();
    roundRect(ctx, x + 34, ry, w - 68, 70, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,235,0.22)';
    ctx.stroke();
    ctx.restore();
    text(ctx, up.name, x + 56, ry + 24, 19, '#eef6f4', 'left', 700);
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < lvl ? '#e8c84a' : 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(x + 232 + p * 20, ry + 24, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, up.blurb, x + 56, ry + 50, 14.5, '#a9c2cc');
    if (lvl >= 3) {
      text(ctx, 'MAX', x + w - 92, ry + 35, 17, '#a8e6c3', 'center', 800);
    } else {
      button(x + w - 162, ry + 14, 112, 42, `Buy · ${up.costs[lvl]} ●`,
             () => buyUpgrade(up),
             { size: 15.5, disabled: G.coins < up.costs[lvl], color: '#7fc98a' });
    }
  });
  button(x + w / 2 - 140, y + h - 62, 280, 48, '← Back to the dock (B)',
         () => { G.mode = 'aim'; }, { size: 17 });
  drawLog(830, 92, 418, 9);
}

function drawSummary() {
  ctx.fillStyle = 'rgba(14,26,44,0.45)';
  ctx.fillRect(0, 56, W, H - 56);
  const x = 238, y = 92, w = 612, h = 540;
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, 'Dusk on Stillwater', x + w / 2, y + 50, 38, '#f4e3bb', 'center', 700, SERIF);
  const grade = G.coins >= 650 ? 'S — Legend of the Lake'
    : G.coins >= 450 ? 'A — Master Angler'
    : G.coins >= 320 ? 'B — Fine Day\'s Fishing'
    : G.coins >= 190 ? 'C — A Respectable Haul'
    : G.coins >= 100 ? 'D — Supper, At Least' : 'E — The Fish Won Today';
  text(ctx, grade, x + w / 2, y + 94, 21, '#ffd97a', 'center', 700);
  const rows = [
    ['Fish caught', `${G.log.length}`],
    ['Total weight', `${totalKg().toFixed(1)} kg`],
    ['Earned selling', `${G.dayEarned} coins`],
    ['Final purse', `${G.coins} coins`],
    ['Got away', `${G.escapes}`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 142 + i * 40;
    text(ctx, k, x + 90, ry, 18, '#b9d4dc');
    text(ctx, v, x + w - 90, ry, 19, '#eef6f4', 'right', 700);
  });
  if (G.summaryBest) {
    const b = G.summaryBest;
    text(ctx, 'Best fish of the day', x + w / 2, y + 362, 15, '#9fb8c2', 'center', 700);
    ctx.save();
    ctx.translate(x + w / 2, y + 412);
    drawFish(ctx, b.sp, 240, Math.sin(G.t * 2.4) * 0.35, 31);
    ctx.restore();
    text(ctx, `${b.sp.name} · ${b.kg.toFixed(2)} kg · ${b.value} coins`,
         x + w / 2, y + 464, 18, '#f4e3bb', 'center', 700);
  } else {
    text(ctx, 'Not a single fish… the lake keeps its secrets.',
         x + w / 2, y + 400, 18, '#b9d4dc', 'center', 500, SERIF);
  }
  if (G.best) {
    text(ctx, `Best day on record: ${G.best.coins} coins · ${G.best.count} fish · ${G.best.kg} kg`,
         x + w / 2, y + 496, 15, '#a8e6c3', 'center', 600);
  }
  button(x + w / 2 - 150, y + h - 6, 300, 50, 'Fish another day', () => startDay(), { size: 19 });
  drawLog(876, 92, 380, 9);
}

function drawHelp() {
  ctx.fillStyle = 'rgba(10,24,36,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 340, 110, 600, 500, 0.97);
  text(ctx, 'How to fish Stillwater', 640, 158, 30, '#f4e3bb', 'center', 700, SERIF);
  const rows = [
    ['Hold + release SPACE / mouse', 'Charge and cast. Power sets the depth zone.'],
    ['SPACE when the bobber dips', 'Strike! Too early or late and it is gone.'],
    ['Hold / release during the fight', 'Reel in, but ease off when tension nears red.'],
    ['1 · 2 · 3', 'Choose lure: worm, spinner or glow fly.'],
    ['B', 'Dockside shop: sell fish, buy upgrades.'],
    ['P / Esc', 'Pause.   M — mute.   H — this help.'],
    ['', 'Rare fish favour far water, their pet lure, and dusk.'],
    ['', 'The day ends at dusk or when your casts run out.'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 212 + i * 46;
    if (k) text(ctx, k, 384, y, 16.5, '#ffd97a', 'left', 700);
    text(ctx, v, 384, y + 21, 15, '#dceef2');
  });
  button(520, 628, 240, 48, 'Back to the lake', () => { G.help = false; }, { size: 17 });
}

function draw() {
  buttons = [];
  const pose = rodPose();
  const rod = drawScene(ctx, { dayT: G.dayT, t: G.t, rodAngle: pose.angle, rodBend: pose.bend });
  drawEntities(rod);

  if (G.mode === 'title') {
    drawTitle();
  } else {
    drawHud();
    if (G.mode === 'aim') drawLog(952, 72, 304, 6);
    if (['aim','charge','wait'].includes(G.mode)) drawLures();
    drawPower();
    drawFightMeter();
    if (G.mode === 'catch') drawCatch();
    if (G.mode === 'shop') drawShop();
    if (G.mode === 'summary') drawSummary();
    hint();
  }
  drawToast();
  if (G.paused && !G.help) {
    ctx.fillStyle = 'rgba(10,24,36,0.55)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'Paused', W / 2, H / 2 - 16, 44, '#f4e3bb', 'center', 700, SERIF);
    text(ctx, 'Press P to keep fishing', W / 2, H / 2 + 26, 18, '#dceef2', 'center');
  }
  if (G.help) drawHelp();
}

// --- deterministic screenshot scenes -----------------------------------------
// ?shot=title|fight|catch|shop seeds a rich, frozen frame for the dossier.

function seedLog(ids) {
  const rnd = mulberry(20261213);
  return ids.map(([id, frac, sold]) => {
    const sp = SPECIES.find(s => s.id === id);
    const kg = Math.round((sp.kg[0] + (sp.kg[1] - sp.kg[0]) * frac) * 100) / 100;
    const e = makeCatch(sp, kg, sold);
    e.value = Math.round(e.value * (0.92 + rnd() * 0.16));
    return e;
  });
}

function setupShot(name) {
  G.best = { coins: 642, count: 11, kg: 18.4 };
  if (name === 'title') {
    G.mode = 'title';
    G.dayT = 0.09;
    G.t = 12.4;
  } else if (name === 'fight') {
    G.mode = 'fight';
    G.dayT = 0.40;
    G.t = 96.2;
    G.castsLeft = 11;
    G.coins = 84;
    G.lureIdx = 1;
    G.log = seedLog([['bluegill', 0.55, true], ['perch', 0.7, false], ['trout', 0.45, false]]);
    const sp = SPECIES.find(s => s.id === 'pike');
    const entry = makeCatch(sp, 5.84);
    G.hooked = {
      ...entry, dist: 15.5, maxDist: 34, tension: 71, stamina: 58,
      phase: 1.2, jumpT: 0.52, nextJump: 1e9, snapT: 0, slackT: 0,
      reelClickAt: 0, seed: 417, surge: 0.72,
    };
    G.holding = false;
    const p = fishPos(G.hooked);
    splash(p.x - 60, p.y, 48, 1.55);
    ripple(p.x - 60, p.y, 84);
    ripple(p.x + 30, p.y + 6, 52);
    {
      const srnd = mulberry(555);
      for (const pt of G.particles) {
        pt.age = 0.16;
        pt.x += (srnd() * 2 - 1) * 78;
        pt.y -= 8 + srnd() * 62;
        pt.r *= 1.3;
      }
    }
    toast('A Northern Pike is airborne — ease off the reel!', 999);
  } else if (name === 'catch') {
    G.mode = 'catch';
    G.dayT = 0.63;
    G.t = 140.7;
    G.castsLeft = 7;
    G.coins = 96;
    G.lureIdx = 2;
    G.log = seedLog([
      ['bluegill', 0.5, true], ['perch', 0.72, true], ['bass', 0.58, false],
      ['trout', 0.66, false], ['koi', 0.62, false],
    ]);
    const sp = SPECIES.find(s => s.id === 'aurora');
    G.lastCatch = makeCatch(sp, 3.94);
    G.log.push(G.lastCatch);
    splash(500, 520, 26, 1.15);
    for (const pt of G.particles) { pt.age = 0.2; pt.y -= 20; }
  } else if (name === 'wait') {
    G.mode = 'wait';
    G.dayT = 0.22;
    G.t = 60.5;
    G.castsLeft = 14;
    G.coins = 46;
    G.lureIdx = 0;
    G.log = seedLog([['bluegill', 0.5, false], ['perch', 0.62, false]]);
    G.bobber = { x: 902, y: 460, tx: 902, ty: 460, fly: 1, power: 0.58 };
    G.wait = { zone: 1, biteAt: 1e9, biteT: 0.7, nibbleAt: 1e9, approach: 1 };
    ripple(902, 460, 62);
    toast('The bobber dips…', 999);
  } else if (name === 'summary') {
    G.mode = 'summary';
    G.dayT = 0.985;
    G.t = 260.1;
    G.castsLeft = 0;
    G.coins = 512;
    G.dayEarned = 492;
    G.escapes = 3;
    G.log = seedLog([
      ['bluegill', 0.5, true], ['perch', 0.72, true], ['bass', 0.58, true],
      ['trout', 0.66, true], ['catfish', 0.5, true], ['koi', 0.62, true],
      ['pike', 0.55, true],
    ]);
    G.summaryBest = G.log[5];
  } else if (name === 'shop') {
    G.mode = 'shop';
    G.dayT = 0.925;
    G.t = 201.3;
    G.castsLeft = 5;
    G.coins = 138;
    G.lureIdx = 2;
    G.upgrades = { rod: 1, line: 1, lure: 0, time: 0 };
    G.log = seedLog([
      ['minnow', 0.6, true], ['bluegill', 0.72, true], ['perch', 0.8, false],
      ['bass', 0.64, false], ['catfish', 0.55, false], ['koi', 0.7, false],
      ['trout', 0.88, false],
    ]);
  }
}

if (SHOT) setupShot(SHOT);

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  if (!SHOT) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
