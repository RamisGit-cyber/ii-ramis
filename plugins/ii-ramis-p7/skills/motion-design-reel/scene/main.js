// Компоновка: кадр -> карточки «за спиной» -> человек по маске -> карточки поверх -> субтитры.
// Длина и частота кадров приходят из project.json, карточки/фразы/наезды — из plan.json (оба лежат в папке проекта).
let FPS = 30, NF = 0, TOTAL = 0; const EASE_Z = 1.0;
let ITEMS = [], CHUNKS = [], ZOOM = [{ t: 0, z: 1 }];
const cv = document.getElementById('c'); cv.width = W; cv.height = H; const MAIN = cv.getContext('2d');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const PER = mk(W, H), BK1 = mk(270, 480), BK2 = mk(270, 480), BK3 = mk(270, 480);
let FACE = null, WORDS = null, SUBS = [];
const imgCache = new Map(), pad5 = n => String(n).padStart(5, '0');
function loadImg(src) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('нет файла ' + src)); i.src = src; });
  imgCache.set(src, p); if (imgCache.size > 16) imgCache.delete(imgCache.keys().next().value); return p;
}

function zoomAt(t) { let z = 1, prev = ZOOM[0].z; for (const k of ZOOM) { if (t >= k.t) { const p = smooth((t - k.t) / EASE_Z); z = prev + (k.z - prev) * p; prev = k.z; } } return z; }
function zoomPoint(x, y, z) { return [540 + (x - 540) * z, 960 + (y - 960) * z]; }
function faceAt(t) {
  const i = Math.max(0, Math.min(NF - 1, Math.round(t * FPS))), f = FACE.face[i], z = zoomAt(t), a = zoomPoint(f[0], f[1], z), b = zoomPoint(f[0] + f[2], f[1] + f[3], z);
  return { x0: a[0], y0: a[1], x1: b[0], y1: b[1], top: zoomPoint(0, FACE.top[i], z)[1], cx: (a[0] + b[0]) / 2 };
}

function build() {
  for (const it of ITEMS) {
    let minTop = 9999; for (let t = it.t0; t <= it.t1; t += 0.05) minTop = Math.min(minTop, faceAt(t).top);
    const bottomMax = minTop - 36; it.top = Math.max(226, Math.min(250, bottomMax - it.h)); it.clear = bottomMax - (it.top + it.h); it.fit = it.behind ? 1 : Math.max(0.86, Math.min(1, (it.h + it.clear) / it.h)); it.cy = it.top + it.h * it.fit / 2; it.cx = 540;
  }
  SUBS = CHUNKS.map(([ix, text, key], i) => ({ ix, text, key, t0: i === 0 ? 0 : WORDS[ix[0]].s, last: WORDS[ix[ix.length - 1]].e }));
  SUBS.forEach((s, i) => { const nx = SUBS[i + 1]; s.t1 = nx ? Math.min(nx.t0, s.last + 0.4) : s.last + 0.5; if (nx && nx.t0 - s.t1 < 0.02) s.t1 = nx.t0; });
  SUBS.forEach(s => Object.assign(s, subLayout(s)));
}
function state(it, t) {
  const lt = t - it.t0, dur = it.t1 - it.t0, e = prog(lt, dur - 0.3, dur), ex = smooth(e);
  if (!it.behind) { const k = outQuart(prog(lt, 0, 0.45)); return { alpha: k * (1 - ex), dx: 0, dy: (1 - k) * 34 - ex * 10, sc: (0.955 + 0.045 * k) * (1 - 0.02 * ex), lt, dur }; }
  const k = outQuart(prog(lt, 0, 0.8)), f = faceAt(it.t0), startY = f.top + 70 - it.cy;
  return { alpha: Math.min(1, lt / 0.12) * (1 - ex), dx: 0, dy: (1 - k) * startY - ex * 10, sc: (0.86 + 0.14 * k) * (1 - 0.02 * ex), lt, dur };
}
function drawCard(g, it, t, bk) {
  const s = state(it, t); if (s.alpha <= 0.003) return; const { w, h } = it;
  g.save(); g.globalAlpha = s.alpha; g.translate(it.cx + s.dx, it.cy + s.dy); g.scale(s.sc * it.fit, s.sc * it.fit); g.translate(-w / 2, -h / 2);
  glassCard(g, bk, w, h, it.art === 'glass' ? 44 : 40, { dark: !!it.dark });
  g.save(); rr(g, 0, 0, w, h, 40); g.clip(); ART[it.art](g, w, h, Math.round(s.lt * 60) / 60, s.dur, it.data || {}); g.restore(); g.restore();
}
// Субтитры: одна строка, один кегль, тёмная стеклянная плашка ниже подбородка; акцент — цветом и свечением, не размером.
const SUB_PX = 60, SUB_PAD = 40, SUB_H = 108, SUB_MIN_TOP = 1296, ACC = '#8FCBFF';
const SAFE_TOP = 220, SAFE_BOTTOM = 1560;   // безопасная зона Instagram Reels: сверху и снизу интерфейс приложения закрывает картинку
const chinAt = t => { const f = faceAt(t); return f.y1 + 0.36 * (f.y1 - f.y0); };
function subLayout(s) {
  let m = 0; for (let t = s.t0; t <= s.t1; t += 0.05) m = Math.max(m, chinAt(t));
  const top = Math.round(Math.max(SUB_MIN_TOP, m + 24) / 4) * 4; return { top, chin: m };
}
function subToks(s) {
  const kw = s.key ? s.key.split(' ') : [], words = s.text.split(' '), toks = [];
  for (let j = 0; j < words.length; j++) {
    if (kw.length && words.slice(j, j + kw.length).join(' ') === s.key && !toks.some(x => x.acc)) { kw.forEach(w2 => toks.push({ s: w2, acc: true })); j += kw.length - 1; }
    else toks.push({ s: words[j], acc: false });
  }
  return toks;
}
function drawSubs(g, t, bk) {
  let i = -1; for (let k = 0; k < SUBS.length; k++) if (t >= SUBS[k].t0) i = k;
  if (i < 0) return; const s = SUBS[i]; if (t >= s.t1) return;
  const a = outCubic(prog(t - s.t0, 0, 0.16)), toks = subToks(s), gap = SUB_PX * 0.3;
  let px = SUB_PX; const meas = () => toks.reduce((acc, k, j) => acc + tw(g, k.s, px, 800) + (j ? gap * px / SUB_PX : 0), 0);
  let wd = meas(); if (wd > 820) { px *= 820 / wd; wd = meas(); }
  const pw = Math.round(wd + SUB_PAD * 2), ph = SUB_H, py = s.top + (1 - a) * 10, pxl = Math.round(540 - pw / 2), sc = 0.97 + 0.03 * a;
  g.save(); g.globalAlpha = a; g.translate(540, py + ph / 2); g.scale(sc, sc); g.translate(-540, -(py + ph / 2));
  g.save(); g.shadowColor = 'rgba(8,14,34,.30)'; g.shadowBlur = 40; g.shadowOffsetY = 14; rr(g, pxl, py, pw, ph, 40); g.fillStyle = 'rgba(20,24,34,.5)'; g.fill(); g.restore();
  g.save(); rr(g, pxl, py, pw, ph, 40); g.clip();
  const m = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'blur(14px) saturate(1.4) brightness(.66)'; g.drawImage(bk, -40, -40, W + 80, H + 80); g.filter = 'none'; g.setTransform(m);
  g.fillStyle = lin(g, pxl, py, pxl + pw * .4, py + ph, [[0, 'rgba(34,38,50,.62)'], [1, 'rgba(18,21,30,.68)']]); g.fillRect(pxl, py, pw, ph);
  g.fillStyle = rad(g, pxl + pw * .18, py - ph * .1, 0, pw * .9, [[0, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(pxl, py, pw, ph); g.restore();
  rr(g, pxl + .75, py + .75, pw - 1.5, ph - 1.5, 40); g.lineWidth = 1.5; g.strokeStyle = lin(g, pxl, py, pxl + pw, py + ph, [[0, 'rgba(255,255,255,.7)'], [.5, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,.45)']]); g.stroke();
  let x = pxl + SUB_PAD; const y = py + ph / 2 + px * 0.355; g.textAlign = 'left';
  toks.forEach((k, j) => {
    if (j) x += gap * px / SUB_PX;
    if (k.acc) { g.shadowColor = 'rgba(143,203,255,.85)'; g.shadowBlur = 26; txt(g, k.s, x, y, px, 800, ACC); g.shadowColor = 'transparent'; g.shadowBlur = 0; }
    txt(g, k.s, x, y, px, 800, k.acc ? ACC : '#fff'); x += tw(g, k.s, px, 800);
  });
  g.restore();
}
async function render(t) {
  t = Math.max(0, Math.min(TOTAL - 0.001, t)); const fi = Math.max(1, Math.min(NF, Math.round(t * FPS) + 1));
  const [imF, imM] = await Promise.all([loadImg(`/frames/${pad5(fi)}.jpg`), loadImg(`/masks/${pad5(fi)}.png`)]);
  const g = MAIN, z = zoomAt(t); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const xf = c => c.setTransform(z, 0, 0, z, 540 * (1 - z), 960 * (1 - z));
  xf(g); g.drawImage(imF, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  const act = ITEMS.filter(it => t >= it.t0 && t <= it.t1), behind = act.filter(i => i.behind), front = act.filter(i => !i.behind);
  if (behind.length) { BK1.getContext('2d').drawImage(cv, 0, 0, 270, 480); behind.forEach(it => drawCard(g, it, t, BK1)); }
  const pg = PER.getContext('2d'); pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = 'source-over'; pg.clearRect(0, 0, W, H); xf(pg); pg.drawImage(imF, 0, 0); pg.setTransform(1, 0, 0, 1, 0, 0);
  pg.globalCompositeOperation = 'destination-in'; xf(pg); pg.drawImage(imM, 0, 0); pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = 'source-over'; g.drawImage(PER, 0, 0);
  if (front.length) { BK2.getContext('2d').drawImage(cv, 0, 0, 270, 480); front.forEach(it => drawCard(g, it, t, BK2)); }
  g.fillStyle = lin(g, 0, 1180, 0, 1920, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.34)']]); g.fillRect(0, 1180, W, 740);
  BK3.getContext('2d').drawImage(cv, 0, 0, 270, 480); drawSubs(g, t, BK3);
}
window.renderAt = t => render(t);
window.__report = () => {
  const bad = [], gaps = [];
  for (let t = 0; t <= TOTAL - 0.02; t += 0.05) {
    const f = faceAt(t);
    for (const it of ITEMS) {
      if (t < it.t0 || t > it.t1) continue; const s = state(it, t); if (s.alpha < 0.15) continue; if (it.behind && s.lt < 0.9) continue;
      const q = s.sc * it.fit, bx0 = it.cx - it.w * q / 2, bx1 = it.cx + it.w * q / 2, by0 = it.cy + s.dy - it.h * q / 2, by1 = it.cy + s.dy + it.h * q / 2;
      if (bx0 < f.x1 && bx1 > f.x0 && by0 < f.y1 && by1 > f.y0) bad.push(`${t.toFixed(2)} ${it.id} карточка [${[bx0, by0, bx1, by1].map(Math.round)}] лицо [${[f.x0, f.y0, f.x1, f.y1].map(Math.round)}]`);
    }
    if (!ITEMS.some(i => t >= i.t0 && t <= i.t1)) gaps.push(+t.toFixed(2));
  }
  return { badFace: bad.length, badSample: bad.slice(0, 20), clear: ITEMS.map(i => [i.id, Math.round(i.top), Math.round(i.clear), +i.fit.toFixed(2)]), items: ITEMS.length, subs: SUBS.length,
    subLong: SUBS.filter(s => tw(MAIN, s.text, 60, 800) > 820).map(s => s.text),
    subPos: SUBS.map(s => [s.text, +s.t0.toFixed(2), +s.t1.toFixed(2), s.top, Math.round(s.chin), s.top - Math.round(s.chin)]), badChin: SUBS.filter(s => s.top - s.chin < 20).length,
    subBottomMax: Math.max(...SUBS.map(s => s.top + SUB_H)), badSafeSubs: SUBS.filter(s => s.top + SUB_H > SAFE_BOTTOM).map(s => s.text),
    badSafeCards: ITEMS.filter(i => i.top < SAFE_TOP || i.top + i.h * i.fit > SAFE_BOTTOM).map(i => i.id), gaps: gaps.length, gapSample: gaps.slice(0, 5), frames: NF, fps: FPS };
};
window.ready = (async () => {
  await document.fonts.load('800 40px UI'); await document.fonts.load('600 24px UI'); await document.fonts.load('500 24px MONO');
  const PROJ = await (await fetch('/project.json')).json(), PLAN = await (await fetch('/plan.json')).json();
  FPS = PROJ.fps || 30; NF = PROJ.frames; TOTAL = NF / FPS; window.TOTAL = TOTAL;
  ITEMS = PLAN.items || []; CHUNKS = (PLAN.chunks || []).map(c => Array.isArray(c) ? c : [c.ix, c.text, c.key]);
  ZOOM = PLAN.zoom && PLAN.zoom.length ? PLAN.zoom : [{ t: 0, z: 1 }];
  FACE = await (await fetch('/face.json')).json(); WORDS = await (await fetch('/words.json')).json(); build(); window.__loaded = true; return true;
})();
