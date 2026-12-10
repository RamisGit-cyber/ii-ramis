// Карточки-интерфейсы. Каждая рисуется в своих координатах (0,0)-(w,h) как «живое окно»: внутри прогрессивно появляются строки, печать, прогресс.
// Тексты берутся из data карточки в plan.json (d), если поля нет — стоит пример по умолчанию. Список полей — references/cards.md.
const rowIn = (lt, i, step = 0.09, start = 0.25) => outCubic(prog(lt, start + i * step, start + i * step + 0.3));
function dots3(g, x, y) { dot(g, x, y, 6.5, RED); dot(g, x + 20, y, 6.5, AMBER); dot(g, x + 40, y, 6.5, GREEN); }
function head(g, w, title, sub) { txt(g, title, 28, 44, 27, 700); if (sub) txt(g, sub, w - 28, 43, 21, 500, INK2, 'right'); g.fillStyle = INK3; g.fillRect(0, 62, w, 1.5); }

const ART = {
  // 1. Файл SKILL.md в редакторе
  skill(g, w, h, lt, _dur, d) {
    dots3(g, 28, 32); txt(g, D(d, 'file', 'SKILL.md'), w / 2, 39, 22, 600, INK2, 'center'); g.fillStyle = INK3; g.fillRect(0, 58, w, 1.5);
    const L = D(d, 'lines', ['---', 'name: my-skill', 'description: Short and clear,', '  one line per idea', '---', '# My skill', 'Describe the task here']).slice(0, 7).map(x => [x, x === '---' ? INK2 : x[0] === '#' ? BLUE : INK]);
    L.forEach(([s, c], i) => { const k = rowIn(lt, i, 0.11, 0.2); g.globalAlpha = k; const y = 104 + i * 34 + (1 - k) * 8;
      txt(g, String(i + 1), 44, y, 19, 400, 'rgba(20,23,29,.32)', 'right', 'MONO');
      if (/^[A-Za-z_]+:/.test(s)) { const key = s.split(':')[0] + ':'; txt(g, key, 62, y, 21, 500, '#7A5AF8', 'left', 'MONO'); txt(g, s.slice(key.length), 62 + tw(g, key, 21, 500, 'MONO'), y, 21, 500, c, 'left', 'MONO'); }
      else txt(g, s, 62, y, 21, i === 5 ? 700 : 500, c, 'left', 'MONO'); });
    g.globalAlpha = 1; if (Math.floor(lt * 2.2) % 2 === 0) { g.fillStyle = BLUE; g.fillRect(62 + tw(g, L[L.length - 1][0], 21, 500, 'MONO') + 3, 104 + (L.length - 1) * 34 - 20, 2.5, 25); }
  },
  // 2. Отправка файла в чат
  chat(g, w, h, lt, _dur, d) {
    dot(g, 44, 38, 18, lin(g, 26, 20, 62, 56, [[0, '#8EA2FF'], [1, '#5B6CFF']])); txt(g, D(d, 'name', 'Группа'), 76, 36, 25, 700); txt(g, D(d, 'status', 'сообщение отправлено'), 76, 58, 18, 500, INK2); g.fillStyle = INK3; g.fillRect(0, 78, w, 1.5);
    const k = outQuart(prog(lt, .2, .7)), bw = 330, bh = 112, bx = w - 28 - bw, by = 112 + (1 - k) * 18;
    g.save(); g.globalAlpha = k; rr(g, bx, by, bw, bh, 26); g.fillStyle = lin(g, bx, by, bx, by + bh, [[0, '#2F95FF'], [1, '#0A74F0']]); g.fill();
    fileGlyph(g, bx + 22, by + 24, 48, 62, 'rgba(255,255,255,.96)');
    const up = prog(lt, .6, 1.3);
    if (up < 1) { g.lineWidth = 3.5; g.strokeStyle = 'rgba(10,116,240,.9)'; g.beginPath(); g.arc(bx + 46, by + 62, 11, -Math.PI / 2, -Math.PI / 2 + 6.283 * up); g.stroke(); }
    else check(g, bx + 46, by + 62, 20, BLUE, 3.4, prog(lt, 1.3, 1.6));
    txt(g, D(d, 'file', 'файл.zip'), bx + 86, by + 50, 25, 700, '#fff'); txt(g, D(d, 'size', '14 КБ'), bx + 86, by + 80, 20, 500, 'rgba(255,255,255,.78)'); g.restore();
    const a2 = outCubic(prog(lt, 1.35, 1.75)); g.globalAlpha = a2; txt(g, D(d, 'done', 'Доставлено'), w - 30, by + bh + 34, 19, 500, INK2, 'right');
    check(g, w - 188, by + bh + 28, 12, BLUE, 2.8, a2); check(g, w - 178, by + bh + 28, 12, BLUE, 2.8, a2); g.globalAlpha = 1;
    pill(g, 24, h - 62, w - 48, 42, 'rgba(255,255,255,.7)', INK3); txt(g, D(d, 'placeholder', 'Сообщение'), 48, h - 34, 21, 400, 'rgba(20,23,29,.38)');
  },
  // 3. Терминал: установка скилла
  term(g, w, h, lt, _dur, d) {
    dots3(g, 28, 32); txt(g, D(d, 'title', 'terminal'), w / 2, 38, 21, 500, 'rgba(255,255,255,.55)', 'center');
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 58, w, 1.5);
    const cmd = D(d, 'cmd', '/install my-skill'), t1 = typed(cmd, lt, .35, 20);
    txt(g, D(d, 'path', '~/reels'), 28, 110, 23, 500, 'rgba(255,255,255,.45)', 'left', 'MONO'); txt(g, '❯', 28, 152, 25, 700, '#64D2FF', 'left', 'MONO'); txt(g, t1, 62, 152, 25, 500, '#fff', 'left', 'MONO');
    if (t1.length < cmd.length && Math.floor(lt * 3) % 2 === 0) { g.fillStyle = '#fff'; g.fillRect(62 + t1.length * 15.2, 132, 2.5, 26); }
    if (lt > 1.35) { const p = prog(lt, 1.35, 1.9); g.globalAlpha = p;
      txt(g, D(d, 'working', 'Установка…'), 28, 204, 22, 500, 'rgba(255,255,255,.6)', 'left', 'MONO'); pill(g, 28, 222, w - 56, 10, 'rgba(255,255,255,.14)'); pill(g, 28, 222, Math.max(10, (w - 56) * p), 10, '#64D2FF'); g.globalAlpha = 1; }
    if (lt > 1.95) { const p = outCubic(prog(lt, 1.95, 2.3)); g.globalAlpha = p; check(g, 40, 268, 17, '#32D74B', 3.2, p); txt(g, D(d, 'ok', 'Готово'), 68, 276, 24, 600, '#fff', 'left', 'MONO'); g.globalAlpha = 1; }
  },
  // 4. Таймлайн монтажа
  timeline(g, w, h, lt, dur, d) {
    head(g, w, D(d, 'title', 'Монтаж'), (() => { const s = 12 * 30 + Math.floor(prog(lt, .3, 2.1) * 60); return '00:' + String(Math.floor(s / 30)).padStart(2, '0') + ':' + String(s % 30).padStart(2, '0'); })());
    for (let i = 0; i <= 10; i++) { const x = 28 + i * ((w - 56) / 10); g.fillStyle = 'rgba(20,23,29,' + (i % 5 ? .18 : .34) + ')'; g.fillRect(x, 82, 1.6, i % 5 ? 8 : 14); }
    const TN = D(d, 'tracks', ['Видео', 'Графика', 'Титры']); const tracks = [[TN[0], [[0, .26, '#6AA9FF'], [.28, .31, '#4E8DF0'], [.61, .39, '#7DB6FF']]], [TN[1], [[.08, .22, '#B79CFF'], [.40, .26, '#9D82F5'], [.72, .2, '#B79CFF']]], [TN[2], [[0, .12, '#FFB86B'], [.14, .15, '#FFB86B'], [.31, .12, '#FFB86B'], [.45, .16, '#FFB86B'], [.63, .13, '#FFB86B'], [.78, .14, '#FFB86B']]]];
    const X0 = 28, TW = w - 56; tracks.forEach(([nm, cl], i) => { const y = 108 + i * 58; rr(g, X0, y, TW, 46, 12); g.fillStyle = 'rgba(20,23,29,.06)'; g.fill();
      cl.forEach(([a, b, c], j) => { const k = rowIn(lt, i * 2 + j * .5, .07, .2); if (k <= 0) return; g.globalAlpha = k; rr(g, X0 + TW * a + 2, y + 4, Math.max(8, TW * b * k - 4), 38, 9); g.fillStyle = c; g.fill(); }); g.globalAlpha = 1; });
    g.save(); for (let i = 0; i < 54; i++) { const x = X0 + 2 + i * ((TW - 4) / 54), a = (Math.sin(i * 1.7) * .5 + Math.sin(i * .6 + 1) * .5) * .5 + .5, hh = 4 + a * 26; g.fillStyle = 'rgba(20,23,29,.34)'; rr(g, x, 296 - hh / 2 - 22, 3.4, hh, 1.7); g.fill(); } g.restore();
    const px = X0 + TW * lerp(.18, .78, smooth(prog(lt, .25, 2.15))); g.fillStyle = BLUE; g.fillRect(px - 1.3, 94, 2.6, 216); rr(g, px - 9, 86, 18, 14, 4); g.fill();
  },
  // 5. Liquid Glass на обоях
  glass(g, w, h, lt, _dur, d) {
    g.save(); rr(g, 0, 0, w, h, 44); g.clip();
    g.fillStyle = lin(g, 0, 0, w, h, [[0, '#6D5EF5'], [.55, '#27B4D8'], [1, '#F29AC8']]); g.fillRect(0, 0, w, h);
    g.fillStyle = rad(g, w * .25, h * .2, 0, w * .6, [[0, 'rgba(255,214,140,.75)'], [1, 'rgba(255,214,140,0)']]); g.fillRect(0, 0, w, h);
    g.fillStyle = rad(g, w * .85, h * .85, 0, w * .6, [[0, 'rgba(120,255,220,.55)'], [1, 'rgba(120,255,220,0)']]); g.fillRect(0, 0, w, h);
    const k = rowIn(lt, 0, .1, .15), gl = (x, y, ww, hh, r, a) => { g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(30,20,90,.28)'; g.shadowBlur = 30; g.shadowOffsetY = 12; rr(g, x, y, ww, hh, r); g.fillStyle = 'rgba(255,255,255,.26)'; g.fill(); g.shadowColor = 'transparent';
      rr(g, x, y, ww, hh, r); g.fillStyle = lin(g, x, y, x, y + hh, [[0, 'rgba(255,255,255,.42)'], [.5, 'rgba(255,255,255,.08)'], [1, 'rgba(255,255,255,.22)']]); g.fill(); rr(g, x + .8, y + .8, ww - 1.6, hh - 1.6, r); g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke(); g.restore(); };
    gl(32, 36, w - 64, 92, 46, rowIn(lt, 0, .1, .15)); dot(g, 78, 82, 22, 'rgba(255,255,255,.92)'); g.fillStyle = '#7A5AF8'; g.beginPath(); g.moveTo(71, 72); g.lineTo(71, 92); g.lineTo(88, 82); g.fill();
    txt(g, D(d, 'title', 'Liquid Glass'), 118, 78, 27, 700, '#fff'); txt(g, D(d, 'sub', 'Стекло и свет'), 118, 104, 19, 500, 'rgba(255,255,255,.8)');
    gl(32, 158, w - 64, 66, 33, rowIn(lt, 1, .1, .15)); const v = lerp(.25, .74, smooth(prog(lt, .4, 1.6))); pill(g, 62, 187, w - 124, 8, 'rgba(255,255,255,.35)'); pill(g, 62, 187, (w - 124) * v, 8, '#fff'); dot(g, 62 + (w - 124) * v, 191, 14, '#fff');
    gl(32, 246, 150, 64, 32, rowIn(lt, 2, .1, .15)); const on = smooth(prog(lt, .9, 1.2)); pill(g, 52, 262, 64, 34, lerp(0, 1, on) ? 'rgba(52,199,89,' + (.4 + .6 * on) + ')' : '#fff'); dot(g, 52 + 17 + 30 * on, 279, 14, '#fff'); txt(g, D(d, 'toggle', 'Вкл'), 130, 286, 21, 600, '#fff');
    g.restore();
    const sx = lerp(-260, w + 120, prog(lt, .5, 2.0)); g.save(); rr(g, 0, 0, w, h, 44); g.clip(); g.fillStyle = lin(g, sx, 0, sx + 130, h * .35, [[0, 'rgba(255,255,255,0)'], [.5, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h); g.restore();
  },
  // 6. Список анимаций с кривыми
  anims(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Анимации'), D(d, 'sub', '3 пресета'));
    const RT = D(d, 'rows', [['Появление', '0,45 с · ease-out'], ['Выход', '0,30 с · ease-in'], ['Наезд', '1,0 с · ease-in-out']]), FN = [t => outQuart(t), t => inCubic(t), t => smooth(t)]; const R = RT.slice(0, 3).map((r, i) => [r[0], r[1], FN[i]]);
    R.forEach(([a, b, f], i) => { const k = rowIn(lt, i, .12, .2), y = 82 + i * 82; g.globalAlpha = k; if (i === 0) { rr(g, 16, y + 2, w - 32, 72, 18); g.fillStyle = 'rgba(10,132,255,.12)'; g.fill(); }
      rr(g, 30, y + 12, 92, 52, 12); g.fillStyle = 'rgba(20,23,29,.06)'; g.fill(); g.beginPath(); for (let j = 0; j <= 30; j++) { const x = 38 + j * 2.6, yy = y + 56 - f(j / 30) * 36; j ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.lineWidth = 2.6; g.strokeStyle = BLUE; g.stroke();
      const ph = ((lt * .9 + i * .2) % 1.2) / 1.2; dot(g, 38 + Math.min(1, ph / .8) * 78, y + 56 - f(Math.min(1, ph / .8)) * 36, 5.5, BLUE);
      txt(g, a, 142, y + 36, 25, 650); txt(g, b, 142, y + 62, 19, 500, INK2); g.globalAlpha = 1; });
  },
  // 7. Слои: человек (маска) над видео
  layers(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Слои'), D(d, 'sub', 'маска включена'));
    const LN = D(d, 'rows', ['Графика', 'Человек · маска', 'Видео']); const R = [[LN[0], 'grid', 1], [LN[1], 'person', 1], [LN[2], 'video', 0]];
    R.forEach(([nm, ic], i) => { const k = rowIn(lt, i, .14, .2), y = 82 + i * 76; g.globalAlpha = k; if (i === 1) { rr(g, 16, y, w - 32, 66, 18); g.fillStyle = 'rgba(10,132,255,.13)'; g.fill(); }
      rr(g, 32, y + 10, 66, 46, 10); g.fillStyle = ic === 'video' ? '#7B8AA3' : ic === 'grid' ? 'rgba(20,23,29,.08)' : 'rgba(20,23,29,.08)'; g.fill();
      if (ic === 'person') { dot(g, 65, y + 28, 9, '#4C586D'); g.beginPath(); g.ellipse(65, y + 56, 19, 14, 0, Math.PI, 0); g.fillStyle = '#4C586D'; g.fill(); }
      if (ic === 'grid') { rr(g, 42, y + 18, 20, 14, 4); g.fillStyle = '#B79CFF'; g.fill(); rr(g, 66, y + 30, 22, 18, 4); g.fillStyle = BLUE; g.fill(); }
      txt(g, nm, 116, y + 42, 26, i === 1 ? 700 : 560); const eye = i < 2 ? 1 : .35; g.strokeStyle = 'rgba(20,23,29,' + eye * .6 + ')'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(w - 52, y + 33, 14, 8, 0, 0, 7); g.stroke(); dot(g, w - 52, y + 33, 3.6, 'rgba(20,23,29,' + eye * .6 + ')'); g.globalAlpha = 1; });
    const a = outCubic(prog(lt, .9, 1.3)); g.globalAlpha = a; pill(g, w - 164, 240, 136, 40, 'rgba(31,183,90,.14)'); dot(g, w - 144, 260, 5.5, GREEN); txt(g, D(d, 'badge', 'за головой'), w - 130, 267, 19, 650, '#168A45'); g.globalAlpha = 1;
  },
  // 8. Кривая плавности
  curve(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Плавность'), D(d, 'sub', 'ease-out'));
    const X = 32, Y = 88, S = 232; rr(g, X, Y, S, S, 16); g.fillStyle = 'rgba(20,23,29,.05)'; g.fill(); g.strokeStyle = 'rgba(20,23,29,.1)'; g.lineWidth = 1.5; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(X + i * S / 4, Y); g.lineTo(X + i * S / 4, Y + S); g.moveTo(X, Y + i * S / 4); g.lineTo(X + S, Y + i * S / 4); g.stroke(); }
    const bez = (p, t) => 3 * (1 - t) * (1 - t) * t * p[0] + 3 * (1 - t) * t * t * p[1] + t * t * t, P = [[.16, .3], [1, 1]]; // x1,x2 / y1,y2 по кубической Безье
    const pt = t => [X + bez([.16, .3], t) * S, Y + S - bez([1, 1], t) * S], draw = prog(lt, .25, 1.35);
    g.beginPath(); for (let i = 0; i <= 60 * draw; i++) { const p = pt(i / 60); i ? g.lineTo(...p) : g.moveTo(...p); } g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = BLUE; g.stroke();
    g.strokeStyle = 'rgba(20,23,29,.3)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X, Y + S); g.lineTo(X + .16 * S, Y + S - S); g.moveTo(X + S, Y); g.lineTo(X + .3 * S, Y); g.stroke(); dot(g, X + .16 * S, Y, 7, '#fff'); dot(g, X + .3 * S, Y, 7, '#fff'); g.strokeStyle = BLUE; g.lineWidth = 2.4; g.beginPath(); g.arc(X + .16 * S, Y, 7, 0, 7); g.stroke(); g.beginPath(); g.arc(X + .3 * S, Y, 7, 0, 7); g.stroke();
    const e = pt(clamp01(draw)); dot(g, e[0], e[1], 8, BLUE);
    txt(g, D(d, 'label', 'cubic-bezier'), 292, 128, 21, 500, INK2); txt(g, D(d, 'v1', '0.16, 1,'), 292, 166, 27, 600, INK, 'left', 'MONO'); txt(g, D(d, 'v2', '0.3, 1'), 292, 202, 27, 600, INK, 'left', 'MONO');
    const m = outQuart(prog(lt, 1.0, 1.9)); rr(g, 292, 232, 216, 44, 22); g.fillStyle = 'rgba(20,23,29,.07)'; g.fill(); dot(g, 292 + 22 + m * 172, 254, 12, BLUE); txt(g, D(d, 'dur', '0,45 с'), 292, 306, 20, 500, INK2);
  },
  // 9. Запрос к Claude
  prompt(g, w, h, lt, _dur, d) {
    const k1 = outCubic(prog(lt, .1, .5)); g.globalAlpha = k1; dot(g, 48, 52, 20, 'rgba(217,119,87,.95)'); txt(g, '✳', 48, 61, 22, 700, '#fff', 'center'); txt(g, D(d, 'who', 'Claude Code'), 82, 59, 25, 700); g.globalAlpha = 1;
    const msg = D(d, 'msg', 'Сделай субтитры крупнее'), t1 = typed(msg, lt, .35, 20); rr(g, 24, 100, w - 48, 74, 37); g.fillStyle = 'rgba(255,255,255,.88)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK3; g.stroke();
    txt(g, t1, 52, 146, 25, 500); if (t1.length < msg.length && Math.floor(lt * 3) % 2 === 0) { g.fillStyle = BLUE; g.fillRect(54 + tw(g, t1, 25, 500), 122, 2.5, 30); }
    const sp = lt > 1.15 ? 1 + .12 * Math.sin(Math.min(1, (lt - 1.15) * 3) * 3.14) : 1; g.save(); g.translate(w - 62, 137); g.scale(sp, sp); dot(g, 0, 0, 24, BLUE); g.strokeStyle = '#fff'; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 9); g.lineTo(0, -9); g.moveTo(-8, -1); g.lineTo(0, -9); g.lineTo(8, -1); g.stroke(); g.restore();
    const a = outQuart(prog(lt, 1.35, 1.85)); g.globalAlpha = a; rr(g, 24, 200 + (1 - a) * 14, w - 48, 74, 22); g.fillStyle = 'rgba(31,183,90,.13)'; g.fill(); check(g, 58, 238 + (1 - a) * 14, 20, GREEN, 3.4, prog(lt, 1.5, 1.9)); txt(g, D(d, 'reply', 'Готово, поправил'), 86, 245 + (1 - a) * 14, 22, 600, '#146B38'); g.globalAlpha = 1;
  },
  // 10. Мой стиль
  style(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Мой стиль'), D(d, 'sub', 'v1'));
    const S = D(d, 'swatches', [['#FFFFFF', 'Белое'], ['#CFE3FF', 'Стекло'], ['#2A2F3A', 'Графит'], [BLUE, 'Синий']]).slice(0, 4);
    S.forEach(([c, nm], i) => { const k = rowIn(lt, i, .1, .2); g.globalAlpha = k; const x = 28 + i * 98; dot(g, x + 34, 118 - (1 - k) * 8, 32, c); g.lineWidth = 1.5; g.strokeStyle = INK3; g.beginPath(); g.arc(x + 34, 118 - (1 - k) * 8, 32, 0, 7); g.stroke(); txt(g, nm, x + 34, 176, 18, 500, INK2, 'center'); });
    g.globalAlpha = rowIn(lt, 4, .1, .25); txt(g, 'Aa', 30, 262, 64, 800); txt(g, D(d, 'font', 'Onest'), 150, 236, 25, 650); txt(g, D(d, 'fontNote', 'ExtraBold · белый'), 150, 262, 19, 500, INK2);
    const b = rowIn(lt, 6, .1, .35); g.globalAlpha = b; pill(g, w - 214, 232, 186, 54, BLUE); g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w - 184, 266); g.lineTo(w - 184, 246); g.moveTo(w - 192, 254); g.lineTo(w - 184, 246); g.lineTo(w - 176, 254); g.stroke(); txt(g, D(d, 'button', 'Поделиться'), w - 160, 266, 21, 650, '#fff'); g.globalAlpha = 1;
  },
  // 11. История версий
  versions(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Версии'), D(d, 'sub', 'история'));
    const R = D(d, 'rows', [['v1', 'Первая сборка', '+48', '−0'], ['v2', 'Правки', '+12', '−6'], ['v3', 'Финал', '+31', '−9']]).slice(0, 3);
    R.forEach(([v, nm, a, b], i) => { const k = rowIn(lt, i, .16, .2), y = 82 + i * 76; g.globalAlpha = k; if (i === 2) { rr(g, 16, y, w - 32, 66, 18); g.fillStyle = 'rgba(10,132,255,.13)'; g.fill(); }
      pill(g, 32, y + 17, 54, 32, i === 2 ? BLUE : 'rgba(20,23,29,.09)'); txt(g, v, 59, y + 40, 20, 700, i === 2 ? '#fff' : INK, 'center'); txt(g, nm, 104, y + 41, 24, 600);
      txt(g, a, w - 98, y + 41, 21, 650, '#168A45', 'right', 'MONO'); txt(g, b, w - 34, y + 41, 21, 650, '#D2423A', 'right', 'MONO'); g.globalAlpha = 1; });
  },
  // 12. Обучение: прогресс
  train(g, w, h, lt, _dur, d) {
    head(g, w, D(d, 'title', 'Обучение'), Math.round(smooth(prog(lt, .3, 2.0)) * 100) + '%');
    const SN = D(d, 'steps', ['Мои ролики', 'Мои правила', 'Мой стиль']); const S = [[SN[0], .45], [SN[1], 1.0], [SN[2], 1.55]];
    S.forEach(([nm, at], i) => { const y = 82 + i * 62, k = rowIn(lt, i, .1, .15); g.globalAlpha = k; const done = lt > at + .35;
      if (done) { dot(g, 52, y + 32, 15, GREEN); check(g, 52, y + 32, 14, '#fff', 3, prog(lt, at + .35, at + .6)); } else { g.lineWidth = 3.4; g.strokeStyle = BLUE; g.beginPath(); g.arc(52, y + 32, 13, lt * 6, lt * 6 + 4.2); g.stroke(); }
      txt(g, nm, 86, y + 40, 25, 600); g.globalAlpha = 1; });
    const p = smooth(prog(lt, .3, 2.0)); pill(g, 28, 284, w - 56, 14, 'rgba(20,23,29,.1)'); pill(g, 28, 284, Math.max(14, (w - 56) * p), 14, lin(g, 28, 0, w - 28, 0, [[0, '#4FA8FF'], [1, BLUE]]));
  },
};
