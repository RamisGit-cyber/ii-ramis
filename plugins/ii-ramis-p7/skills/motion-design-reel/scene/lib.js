// Общие помощники: кривые без отскоков, примитивы рисования, светлое стекло в духе Apple.
const W = 1080, H = 1920;
const clamp01 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp01((t - a) / (b - a));
const outQuart = k => 1 - Math.pow(1 - clamp01(k), 4);       // мягкое замедление, без перелёта
const outCubic = k => 1 - Math.pow(1 - clamp01(k), 3);
const inCubic = k => Math.pow(clamp01(k), 3);
const smooth = k => { k = clamp01(k); return k * k * (3 - 2 * k); };
const INK = '#14171d', INK2 = 'rgba(20,23,29,.56)', INK3 = 'rgba(20,23,29,.12)', BLUE = '#0A84FF', GREEN = '#1FB75A', RED = '#FF5F57', AMBER = '#FEBC2E';

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function rad(g, x, y, r0, r1, stops) { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
function txt(g, s, x, y, size, weight = 600, color = INK, align = 'left', font = 'UI') {
  g.font = `${weight} ${size}px ${font}, UI, system-ui, sans-serif`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y);
}
const tw = (g, s, size, weight = 600, font = 'UI') => { g.font = `${weight} ${size}px ${font}, UI, system-ui, sans-serif`; return g.measureText(s).width; };
function typed(s, lt, start, cps) { const n = Math.max(0, Math.min(s.length, Math.floor((lt - start) * cps))); return s.slice(0, n); }
function pill(g, x, y, w, h, fill, stroke) { rr(g, x, y, w, h, h / 2); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 1.5; g.strokeStyle = stroke; g.stroke(); } }
function dot(g, x, y, r, c) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); }
function check(g, cx, cy, s, color, lw = 3.2, a = 1) {   // галочка, рисуется по прогрессу a
  g.save(); g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color; g.beginPath();
  const p0 = [cx - s * 0.5, cy + s * 0.02], p1 = [cx - s * 0.12, cy + s * 0.4], p2 = [cx + s * 0.55, cy - s * 0.38];
  const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), L = (l1 + l2) * clamp01(a);
  g.moveTo(...p0); if (L <= l1) { const k = L / l1; g.lineTo(lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k)); }
  else { g.lineTo(...p1); const k = (L - l1) / l2; g.lineTo(lerp(p1[0], p2[0], k), lerp(p1[1], p2[1], k)); } g.stroke(); g.restore();
}
function fileGlyph(g, x, y, w, h, color) {   // лист с загнутым уголком
  const f = w * 0.3; g.beginPath(); g.moveTo(x, y + 6); g.arcTo(x, y, x + 6, y, 6); g.lineTo(x + w - f, y); g.lineTo(x + w, y + f); g.lineTo(x + w, y + h - 6); g.arcTo(x + w, y + h, x + w - 6, y + h, 6); g.lineTo(x + 6, y + h); g.arcTo(x, y + h, x, y + h - 6, 6); g.closePath();
  g.fillStyle = color; g.fill(); g.beginPath(); g.moveTo(x + w - f, y); g.lineTo(x + w - f, y + f); g.lineTo(x + w, y + f); g.closePath(); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
}
// Стеклянная карточка. Фон под стеклом — размытая копия кадра (bk — маленький холст), поверх белая вуаль, тонкая кромка, блик, мягкая тень.
function glassCard(g, bk, w, h, r, o = {}) {
  const dark = !!o.dark;
  g.save(); g.shadowColor = 'rgba(8,14,34,.34)'; g.shadowBlur = 64; g.shadowOffsetY = 26; rr(g, 0, 0, w, h, r); g.fillStyle = 'rgba(255,255,255,.01)'; g.fill(); g.restore();
  g.save(); rr(g, 0, 0, w, h, r); g.clip();
  const m = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.filter = 'blur(14px) saturate(1.55) brightness(' + (dark ? .62 : 1.12) + ')'; g.drawImage(bk, -40, -40, W + 80, H + 80); g.filter = 'none'; g.setTransform(m);
  g.fillStyle = dark ? lin(g, 0, 0, w * .5, h, [[0, 'rgba(34,38,48,.80)'], [1, 'rgba(18,20,28,.86)']]) : lin(g, 0, 0, w * .4, h, [[0, 'rgba(255,255,255,.74)'], [1, 'rgba(244,247,252,.60)']]);
  g.fillRect(0, 0, w, h);
  g.fillStyle = rad(g, w * .18, -h * .1, 0, w * .9, [[0, 'rgba(255,255,255,' + (dark ? .14 : .55) + ')'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h);
  g.restore();
  rr(g, .75, .75, w - 1.5, h - 1.5, r); g.lineWidth = 1.5; g.strokeStyle = lin(g, 0, 0, w, h, [[0, 'rgba(255,255,255,.95)'], [.5, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,.6)']]); g.stroke();
}

// Данные карточки из plan.json (поле data). Нет поля — берётся значение по умолчанию из кода.
const D = (d, k, def) => (d && d[k] !== undefined && d[k] !== null ? d[k] : def);
