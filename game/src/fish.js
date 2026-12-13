// Stillwater Cast — species table and hand-drawn fish portraits.
// Every species is original: colours, patterns, weights, values and the
// depth / lure preferences that drive the bite odds.

export const LURES = [
  { id: 'worm',    name: 'Garden Worm',  key: '1', color: '#c96f5a', blurb: 'Steady, honest bites' },
  { id: 'spinner', name: 'Brass Spinner', key: '2', color: '#e8b64c', blurb: 'Predators love flash' },
  { id: 'glowfly', name: 'Glow Fly',     key: '3', color: '#7fe3c3', blurb: 'Rare fish at dusk' },
];

// zone: 0 = near the dock, 1 = mid-lake, 2 = far water (long cast)
export const SPECIES = [
  { id: 'minnow',  name: 'Dawn Minnow',     rarity: 1, kg: [0.05, 0.30], perKg: 14,
    zone: 0, lure: 'worm',    fight: 0.25, body: '#b9cdd6', belly: '#eef4f2', fin: '#8fb0bd',
    pattern: 'plain',   note: 'Silver flash in the shallows.' },
  { id: 'bluegill', name: 'Copper Bluegill', rarity: 1, kg: [0.15, 0.70], perKg: 22,
    zone: 0, lure: 'worm',    fight: 0.40, body: '#5d86a8', belly: '#e8a86b', fin: '#3e5f7d',
    pattern: 'bars',    note: 'A round, feisty panfish.' },
  { id: 'perch',   name: 'Golden Perch',    rarity: 2, kg: [0.25, 1.10], perKg: 26,
    zone: 1, lure: 'spinner', fight: 0.55, body: '#d9a83e', belly: '#f6e3ae', fin: '#c96f3a',
    pattern: 'bars',    note: 'Stripes like late sunlight.' },
  { id: 'trout',   name: 'Rainbow Trout',   rarity: 2, kg: [0.40, 2.20], perKg: 34,
    zone: 1, lure: 'glowfly', fight: 0.75, body: '#7fae9e', belly: '#f2d7c9', fin: '#5d8a7c',
    pattern: 'speckle', stripe: '#e07a8a', note: 'A living ribbon of colour.' },
  { id: 'bass',    name: 'Largemouth Bass', rarity: 3, kg: [0.80, 4.50], perKg: 42,
    zone: 1, lure: 'spinner', fight: 1.00, body: '#5f7d4a', belly: '#e6e8c8', fin: '#42592f',
    pattern: 'plain',   stripe: '#33482a', note: 'Hits like a dropped toolbox.' },
  { id: 'catfish', name: 'Channel Catfish', rarity: 3, kg: [1.20, 7.00], perKg: 38,
    zone: 2, lure: 'worm',    fight: 1.10, body: '#6b7c8c', belly: '#cfd6d2', fin: '#4c5a68',
    pattern: 'plain',   whiskers: true, note: 'All muscle and whiskers.' },
  { id: 'pike',    name: 'Northern Pike',   rarity: 4, kg: [1.50, 8.50], perKg: 55,
    zone: 2, lure: 'spinner', fight: 1.30, body: '#4e7256', belly: '#dfe6c4', fin: '#39543f',
    pattern: 'spots',   long: true, note: 'A torpedo with teeth.' },
  { id: 'koi',     name: 'Ember Koi',       rarity: 4, kg: [0.90, 3.60], perKg: 90,
    zone: 1, lure: 'glowfly', fight: 0.90, body: '#f0e6d4', belly: '#faf3e4', fin: '#e07840',
    pattern: 'patches', note: 'Someone\'s escaped garden jewel.' },
  { id: 'sturgeon', name: 'Moonlit Sturgeon', rarity: 5, kg: [4.00, 16.0], perKg: 80,
    zone: 2, lure: 'worm',    fight: 1.60, body: '#5a6678', belly: '#c9cfd4', fin: '#414c5c',
    pattern: 'scutes',  long: true, note: 'Older than the dock itself.' },
  { id: 'aurora',  name: 'Aurora Salmon',   rarity: 5, kg: [2.00, 9.00], perKg: 120,
    zone: 2, lure: 'glowfly', fight: 1.50, body: '#7d9ec4', belly: '#f4e2e8', fin: '#5d7ba3',
    pattern: 'speckle', stripe: '#7fe3c3', note: 'Shimmers green, pink, then gone.' },
];

export function stars(rarity) {
  return '★'.repeat(rarity) + '☆'.repeat(5 - rarity);
}

// Deterministic PRNG so screenshot scenes and patterns are stable.
export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Draw one fish centred at (0,0), facing right, `len` px nose-to-tail.
// `bend` curves the spine (used mid-jump / mid-fight); `seed` fixes pattern.
export function drawFish(ctx, sp, len, bend = 0, seed = 7) {
  const rnd = mulberry(seed * 131 + sp.name.length * 17);
  const h = len * (sp.long ? 0.105 : 0.175);          // body depth
  const L = len / 2;
  ctx.save();
  ctx.lineJoin = 'round';

  // Tail fin (forked), wagging with the bend.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  const th = len * 0.115;
  ctx.moveTo(-L * 0.78, bend * 6);
  ctx.quadraticCurveTo(-L * 1.12, -th * 0.85 + bend * 14, -L * 1.18, -th + bend * 16);
  ctx.quadraticCurveTo(-L * 0.98, bend * 8, -L * 1.18, th + bend * 16);
  ctx.quadraticCurveTo(-L * 1.10, th * 0.85 + bend * 14, -L * 0.78, bend * 6);
  ctx.closePath();
  ctx.fill();

  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-L * 0.45, -h * 0.82);
  ctx.quadraticCurveTo(0, -h * 1.45, L * 0.42, -h * 0.78);
  ctx.quadraticCurveTo(0, -h * 0.98, -L * 0.45, -h * 0.82);
  ctx.closePath();
  ctx.fill();

  // Body silhouette.
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(L, 0);
    ctx.quadraticCurveTo(L * 0.55, -h, -L * 0.25, -h * 0.92);
    ctx.quadraticCurveTo(-L * 0.85, -h * 0.55, -L * 0.86, bend * 6);
    ctx.quadraticCurveTo(-L * 0.85, h * 0.55, -L * 0.25, h * 0.92);
    ctx.quadraticCurveTo(L * 0.55, h, L, 0);
    ctx.closePath();
  };
  const grad = ctx.createLinearGradient(0, -h, 0, h);
  grad.addColorStop(0, sp.body);
  grad.addColorStop(0.55, sp.body);
  grad.addColorStop(1, sp.belly);
  bodyPath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Pattern, clipped to the body.
  ctx.save();
  bodyPath();
  ctx.clip();
  if (sp.stripe) {
    ctx.fillStyle = sp.stripe;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.95, h * 0.30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (sp.pattern === 'bars') {
    ctx.fillStyle = 'rgba(30,40,50,0.35)';
    for (let i = 0; i < 5; i++) {
      const x = -L * 0.55 + i * L * 0.30;
      ctx.beginPath();
      ctx.ellipse(x, 0, len * 0.035, h * 1.05, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'speckle' || sp.pattern === 'spots') {
    ctx.fillStyle = sp.pattern === 'spots' ? 'rgba(240,244,210,0.8)' : 'rgba(35,50,55,0.55)';
    const n = sp.pattern === 'spots' ? 26 : 60;
    for (let i = 0; i < n; i++) {
      const x = (rnd() * 1.7 - 0.85) * L;
      const y = (rnd() * 1.5 - 0.85) * h;
      ctx.beginPath();
      ctx.arc(x, y, len * (0.008 + rnd() * 0.014), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = '#e07840';
    for (let i = 0; i < 6; i++) {
      const x = (rnd() * 1.6 - 0.8) * L;
      const y = (rnd() * 1.2 - 0.6) * h;
      ctx.beginPath();
      ctx.ellipse(x, y, len * (0.06 + rnd() * 0.09), h * (0.3 + rnd() * 0.4), rnd(), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'scutes') {
    ctx.fillStyle = 'rgba(230,235,240,0.85)';
    for (let i = 0; i < 7; i++) {
      const x = -L * 0.7 + i * L * 0.24;
      ctx.beginPath();
      ctx.moveTo(x, -h * 0.55);
      ctx.lineTo(x + len * 0.03, 0);
      ctx.lineTo(x, h * 0.55);
      ctx.lineTo(x - len * 0.03, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Scale sheen: soft arcs along the flank.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = Math.max(1, len * 0.006);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 7; i++) {
      const x = -L * 0.6 + i * L * 0.22 + (r % 2) * L * 0.1;
      const y = -h * 0.45 + r * h * 0.45;
      ctx.beginPath();
      ctx.arc(x, y, len * 0.055, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Pectoral fin.
  ctx.fillStyle = sp.fin;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(L * 0.38, h * 0.25);
  ctx.quadraticCurveTo(L * 0.05, h * 0.95, -L * 0.12, h * 0.80);
  ctx.quadraticCurveTo(L * 0.12, h * 0.35, L * 0.38, h * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Gill curve, mouth, eye.
  ctx.strokeStyle = 'rgba(25,35,45,0.45)';
  ctx.lineWidth = Math.max(1.2, len * 0.008);
  ctx.beginPath();
  ctx.arc(L * 0.52, 0, h * 0.72, -1.15, 1.15);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(L * 0.99, h * 0.06);
  ctx.quadraticCurveTo(L * 0.86, h * 0.16, L * 0.78, h * 0.10);
  ctx.stroke();
  if (sp.whiskers) {
    ctx.lineWidth = Math.max(1, len * 0.005);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(L * 0.94, s * h * 0.10);
      ctx.quadraticCurveTo(L * 1.18, s * h * 0.30, L * 1.30, s * h * 0.62);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#fdfdf8';
  ctx.beginPath(); ctx.arc(L * 0.68, -h * 0.28, len * 0.026, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#16222c';
  ctx.beginPath(); ctx.arc(L * 0.69, -h * 0.28, len * 0.014, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(L * 0.70, -h * 0.33, len * 0.007, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}
