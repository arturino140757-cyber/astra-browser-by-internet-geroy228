"use strict";
/* Каталог: всё бесплатно и лежит внутри браузера, сервер не нужен.
   c = [рамка, панель, текст, акцент, поле ввода]; p = цвета обоев [верх, низ, 1, 2, 3] */
const THEMES = [
  { id: "ember", name: "Уголёк", tag: "тёмные", wall: "embers", c: ["#17120f", "#241c17", "#f4e9df", "#ff7a33", "#120e0b"], p: ["#0e0a08", "#2a130a", "#ff7a33", "#ffb347", "#c23b12"] },
  { id: "chrome-day", name: "Дневной хром", tag: "светлые", wall: "waves", c: ["#dee4ee", "#ffffff", "#1f2329", "#1a63d8", "#eef2f8"], p: ["#dfeaff", "#a9c7f5", "#6f9fe8", "#8fb6f0", "#4c80d4"] },
  { id: "chrome-night", name: "Ночной хром", tag: "тёмные", wall: "waves", c: ["#1f2022", "#35363a", "#e8eaed", "#8ab4f8", "#232427"], p: ["#15171b", "#25303f", "#36537d", "#2a4163", "#4a71a8"] },
  { id: "aurora", name: "Северное сияние", tag: "природа", wall: "aurora", c: ["#0a1a20", "#10282e", "#dcf5ee", "#4fe0a8", "#07141a"], p: ["#03090f", "#0b2430", "#4fe0a8", "#2fa8c9", "#a5f06a"] },
  { id: "sakura", name: "Сакура", tag: "светлые", wall: "petals", c: ["#f3d3da", "#fff3f5", "#4a2530", "#c2395f", "#ffffff"], p: ["#fbe3e6", "#f0b5c2", "#e98aa3", "#ffffff", "#d15f80"] },
  { id: "synth", name: "Синтвейв", tag: "неон", wall: "synthwave", c: ["#1a0b2b", "#2a1242", "#ffe9fb", "#ff4fa3", "#12071f"], p: ["#12051f", "#5a1458", "#ff4fa3", "#ffb03a", "#32d6e8"] },
  { id: "matrix", name: "Терминал", tag: "неон", wall: "matrix", c: ["#050a06", "#0b150d", "#b8f5c0", "#35e05a", "#020503"], p: ["#010301", "#041007", "#35e05a", "#c8ffd2", "#0f6b26"] },
  { id: "ocean", name: "Глубина", tag: "природа", wall: "bubbles", c: ["#06202e", "#0b3042", "#d9f1f7", "#38bcd8", "#041823"], p: ["#0a4a63", "#021019", "#7fe0ee", "#38bcd8", "#bff4fb"] },
  { id: "forest", name: "Летняя ночь", tag: "природа", wall: "fireflies", c: ["#121c14", "#1c2b1f", "#e8f0dc", "#c5d94a", "#0d150f"], p: ["#0b1a18", "#16301d", "#e6f06a", "#0a130c", "#102216"] },
  { id: "rain", name: "Дождь в городе", tag: "спокойные", wall: "rain", c: ["#1c232b", "#28323c", "#e3e9ee", "#f0b45a", "#151b21"], p: ["#141b23", "#2f3b46", "#a9bfd0", "#f0b45a", "#d96b4a"] },
  { id: "snow", name: "Первый снег", tag: "светлые", wall: "snow", c: ["#cfdbe4", "#f3f7fa", "#22323f", "#1f6f9c", "#ffffff"], p: ["#8fa9bd", "#dce7ee", "#ffffff", "#f3f8fb", "#6f8da3"] },
  { id: "cosmos", name: "Гиперпрыжок", tag: "неон", wall: "stars", c: ["#0b0d16", "#161a28", "#e6e9f5", "#7aa2ff", "#070910"], p: ["#020308", "#0b1024", "#ffffff", "#7aa2ff", "#ffd9a0"] },
  { id: "paper", name: "Бумага", tag: "светлые", wall: "contours", c: ["#e4dccb", "#f8f3e7", "#33291c", "#a3431f", "#fffdf6"], p: ["#f4eddd", "#e6dbc3", "#b99c70", "#a3431f", "#cdb78f"] },
  { id: "nord", name: "Фьорд", tag: "спокойные", wall: "contours", c: ["#2a303c", "#363e4d", "#e7ecf4", "#8cc4d4", "#222732"], p: ["#232a36", "#2f3948", "#8cc4d4", "#5d7f9e", "#46566c"] },
  { id: "coffee", name: "Кофейня", tag: "спокойные", wall: "rain", c: ["#2a1d16", "#3a2a20", "#f3e6d6", "#e0a366", "#20150f"], p: ["#1d130d", "#4a3122", "#d9b48c", "#ffca7a", "#e0793f"] },
  { id: "mint", name: "Мята", tag: "светлые", wall: "bubbles", c: ["#c4e4d8", "#effaf5", "#173b30", "#0c7a5a", "#ffffff"], p: ["#d9f3e8", "#93d3bb", "#ffffff", "#5fb898", "#eafff6"] },
  { id: "sunset", name: "Закат", tag: "природа", wall: "waves", c: ["#3a1a26", "#522635", "#ffe9dc", "#ff9a5a", "#2b121b"], p: ["#ff9a5a", "#c2415a", "#7e2a4c", "#a33552", "#4a1a38"] },
  { id: "cherry", name: "Вишня", tag: "тёмные", wall: "petals", c: ["#22090f", "#340f18", "#fbe3e6", "#ff5470", "#180509"], p: ["#1a060b", "#4a0f1d", "#ff5470", "#ff9aa8", "#a81f39"] },
  { id: "graphite", name: "Графит", tag: "тёмные", wall: "constellation", c: ["#161616", "#222222", "#ededed", "#d6d6d6", "#0f0f0f"], p: ["#0d0d0d", "#1d1d1d", "#bdbdbd", "#8a8a8a", "#ffffff"] },
  { id: "circuit", name: "Созвездия", tag: "неон", wall: "constellation", c: ["#081a24", "#0e2734", "#dff3fb", "#ffd34d", "#05121a"], p: ["#05121a", "#0c2c3c", "#ffd34d", "#4fb3d6", "#ffffff"] },
  { id: "melon", name: "Арбуз", tag: "светлые", wall: "bubbles", c: ["#bfe0b8", "#f6fbf0", "#22361f", "#c9303f", "#ffffff"], p: ["#ffb3b0", "#ee5a68", "#ffe0dc", "#c4313f", "#ffffff"] },
  { id: "sand", name: "Дюны", tag: "спокойные", wall: "waves", c: ["#3b2f22", "#4d3e2d", "#f8ecd8", "#f0bd6a", "#2d2419"], p: ["#f3d9a8", "#e0a766", "#c98848", "#d89a58", "#8f5a30"] },
  { id: "lavender", name: "Лаванда", tag: "светлые", wall: "petals", c: ["#d9d3ea", "#f7f5fc", "#2f2745", "#6a4bb0", "#ffffff"], p: ["#ece7f7", "#bdb0dd", "#8f79c4", "#ffffff", "#6a4bb0"] },
  { id: "polar", name: "Полярная ночь", tag: "природа", wall: "aurora", c: ["#0f1226", "#1a1f3a", "#e6e8fa", "#e87ad0", "#0a0c1b"], p: ["#04050f", "#141a38", "#e87ad0", "#5a7af0", "#54d6c0"] },
];

/* Живые обои: c — canvas 2D, w/h — размер, t — секунды, p — палитра, r — устойчивый генератор случайных чисел */
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2;
const hash = n => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const alpha = (hex, a) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, "0");
function sky(c, w, h, p) {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, p[0]); g.addColorStop(1, p[1]);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
const wrap = (x, m) => ((x % m) + m) % m;

const WALLS = {
  embers: { name: "Искры костра", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    const g = c.createRadialGradient(w * .5, h * 1.1, 0, w * .5, h * 1.1, h * (.85 + .04 * Math.sin(t * 1.7)));
    g.addColorStop(0, alpha(p[2], .5)); g.addColorStop(.5, alpha(p[4], .2)); g.addColorStop(1, alpha(p[4], 0));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 130; i++) {
      const life = wrap(hash(i) + t * (.03 + hash(i + 300) * .06), 1);
      const x = w * hash(i + 100) + Math.sin(t * (.4 + hash(i)) + i) * w * .03 * (1 + life);
      const y = h * (1.05 - life * 1.1), s = (.6 + hash(i + 200) * 2.2) * h / 700;
      const a = Math.sin(life * Math.PI) * (.55 + .45 * Math.sin(t * 6 + i));
      c.fillStyle = alpha(p[2], a * .18); c.beginPath(); c.arc(x, y, s * 4, 0, TAU); c.fill();
      c.fillStyle = alpha(p[3], a); c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = "source-over";
  } },
  aurora: { name: "Северное сияние", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let i = 0; i < 90; i++) { c.fillStyle = alpha("#ffffff", .2 + .5 * Math.abs(Math.sin(t * .5 + i))); const s = h / 500; c.fillRect(w * hash(i), h * .75 * hash(i + 50), s, s); }
    c.globalCompositeOperation = "lighter";
    const step = w / 90;
    for (let k = 0; k < 3; k++) for (let x = 0; x < w; x += step) {
      const u = x / w * 6;
      const base = h * (.52 + .09 * k) + Math.sin(u + t * .18 + k * 2) * h * .09 + Math.sin(u * 2.3 - t * .13 + k) * h * .04;
      const len = h * (.3 + .13 * Math.sin(u * 1.7 + t * .3 + k * 3));
      const a = .16 + .13 * Math.sin(u * 3.1 + t * .5 + k * 1.3);
      const g = c.createLinearGradient(0, base - len, 0, base);
      g.addColorStop(0, alpha(p[2 + (k + 1) % 3], 0)); g.addColorStop(.75, alpha(p[2 + k], Math.max(0, a))); g.addColorStop(1, alpha(p[2 + k], 0));
      c.fillStyle = g; c.fillRect(x, base - len, step + 1, len);
    }
    c.globalCompositeOperation = "source-over";
    c.fillStyle = p[0]; c.beginPath(); c.moveTo(0, h);
    for (let i = 0; i <= 40; i++) c.lineTo(w * i / 40, h * (.86 - .1 * hash(i + 7) * Math.sin(i / 40 * Math.PI) - .02 * hash(i)));
    c.lineTo(w, h); c.fill();
  } },
  stars: { name: "Гиперпрыжок", draw(c, w, h, t, p) {
    sky(c, w, h, p); c.lineCap = "round";
    for (let i = 0; i < 260; i++) {
      const z = 1 - wrap(hash(i) + t * .06, 1), z2 = Math.min(1, z + .02);
      const a = hash(i + 400) * TAU, d = .05 + hash(i + 800) * .6;
      const X = Math.cos(a) * d * w, Y = Math.sin(a) * d * w, k = .16;
      c.strokeStyle = alpha(p[2 + (i % 7 === 0 ? 1 : i % 11 === 0 ? 2 : 0)], (1 - z) * .95);
      c.lineWidth = (1 - z) * 2.4 * h / 700 + .3;
      c.beginPath(); c.moveTo(w / 2 + X * k / z2, h / 2 + Y * k / z2); c.lineTo(w / 2 + X * k / z, h / 2 + Y * k / z); c.stroke();
    }
  } },
  waves: { name: "Волны", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    const tone = [p[3], p[2], p[4]];
    for (let k = 0; k < 6; k++) {
      c.fillStyle = alpha(tone[k % 3], .32 + k * .06); c.beginPath(); c.moveTo(0, h);
      for (let i = 0; i <= 60; i++) { const u = i / 60;
        c.lineTo(w * u, h * (.4 + k * .1) + Math.sin(u * 5 + t * (.12 + k * .03) + k * 1.9) * h * .055 + Math.sin(u * 11 - t * .15 + k) * h * .014); }
      c.lineTo(w, h); c.fill();
    }
  } },
  rain: { name: "Дождь за окном", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let i = 0; i < 34; i++) {
      const r = h * (.02 + hash(i + 9) * .06), x = w * hash(i), y = h * (.5 + hash(i + 40) * .5);
      c.fillStyle = alpha(p[3 + i % 2], .1 + .12 * hash(i + 70) + .03 * Math.sin(t + i)); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    for (let i = 0; i < 170; i++) {
      const v = .7 + hash(i + 5) * .9, y = wrap(hash(i + 90) + t * v, 1.2) - .1, len = h * .035 * v;
      c.strokeStyle = alpha(p[2], .1 + .28 * hash(i + 33)); c.lineWidth = h / 800;
      c.beginPath(); c.moveTo(w * hash(i), h * y); c.lineTo(w * hash(i) - len * .12, h * y + len); c.stroke();
    }
  } },
  snow: { name: "Снегопад", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let k = 0; k < 3; k++) { c.fillStyle = alpha(p[4], .16 + k * .1); c.beginPath(); c.moveTo(0, h);
      for (let i = 0; i <= 30; i++) c.lineTo(w * i / 30, h * (.68 + k * .09) - Math.sin(i * .35 + k * 2.4) * h * .06 - hash(i + k * 60) * h * .012);
      c.lineTo(w, h); c.fill(); }
    for (let i = 0; i < 190; i++) {
      const s = .4 + hash(i + 20), y = wrap(hash(i + 60) + t * .035 * s, 1.05), x = wrap(hash(i) + Math.sin(t * .3 * s + i) * .012 + t * .004, 1);
      c.fillStyle = alpha(p[2], .4 + .5 * s / 1.4); c.beginPath(); c.arc(w * x, h * y, s * 2.6 * h / 700, 0, TAU); c.fill();
    }
  } },
  petals: { name: "Лепестки", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let i = 0; i < 60; i++) {
      const s = (.5 + hash(i + 31)) * h * .015, y = wrap(hash(i + 60) + t * (.02 + .025 * hash(i)), 1.1) - .05, x = wrap(hash(i) + t * .012 + Math.sin(t * .5 + i) * .02, 1.1) - .05;
      c.save(); c.translate(w * x, h * y); c.rotate(t * (.2 + hash(i + 8) * .5) + i); c.scale(1, .45 + .4 * Math.sin(t * .8 + i));
      c.fillStyle = alpha(p[2 + i % 3], .55 + .35 * hash(i + 3));
      c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 1.1, -s * .6, s * .8, s * .8, 0, s); c.bezierCurveTo(-s * .8, s * .8, -s * 1.1, -s * .6, 0, -s); c.fill(); c.restore();
    }
  } },
  fireflies: { name: "Светлячки", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 26; i++) {
      const x = w * (i + hash(i + k * 40)) / 26, b = h * (.8 + k * .1), s = h * (.16 + .16 * hash(i + k * 90)) * (1 - k * .15);
      c.fillStyle = alpha(k === 2 ? p[3] : p[4], .5 + k * .25); c.beginPath(); c.moveTo(x - s * .28, b + h * .1); c.lineTo(x, b - s); c.lineTo(x + s * .28, b + h * .1); c.fill();
    }
    c.fillStyle = p[3]; c.fillRect(0, h * .97, w, h * .03);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 46; i++) {
      const x = w * (hash(i) + .04 * Math.sin(t * .21 * (1 + hash(i)) + i)), y = h * (.4 + .52 * hash(i + 50) + .035 * Math.cos(t * .27 + i * 2));
      const a = Math.pow(Math.max(0, Math.sin(t * (.5 + hash(i + 4) * .6) + i * 1.7)), 2), r = h * .02;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, alpha(p[2], a)); g.addColorStop(.2, alpha(p[2], a * .4)); g.addColorStop(1, alpha(p[2], 0));
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = "source-over";
  } },
  bubbles: { name: "Пузырьки", draw(c, w, h, t, p) {
    sky(c, w, h, p);
    for (let k = 0; k < 5; k++) { const x = w * (.1 + k * .2) + Math.sin(t * .2 + k) * w * .03; c.fillStyle = alpha(p[2], .05); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * .06, 0); c.lineTo(x - w * .02, h); c.lineTo(x - w * .16, h); c.fill(); }
    for (let i = 0; i < 70; i++) {
      const s = .3 + hash(i + 3), y = 1.05 - wrap(hash(i + 60) + t * .035 * s, 1.1), x = hash(i) + Math.sin(t * .7 + i) * .008, r = s * h * .017;
      c.strokeStyle = alpha(p[4], .45); c.lineWidth = h / 700; c.fillStyle = alpha(p[3], .14);
      c.beginPath(); c.arc(w * x, h * y, r, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = alpha(p[4], .7); c.beginPath(); c.arc(w * x - r * .35, h * y - r * .35, r * .16, 0, TAU); c.fill();
    }
  } },
  synthwave: { name: "Синтвейв", draw(c, w, h, t, p) {
    sky(c, w, h, p); const hz = h * .6, R = h * .25;
    for (let i = 0; i < 70; i++) { c.fillStyle = alpha("#ffffff", .2 + .5 * Math.abs(Math.sin(t * .6 + i))); c.fillRect(w * hash(i), hz * .8 * hash(i + 20), h / 450, h / 450); }
    c.save(); c.beginPath(); c.arc(w / 2, hz - R * .35, R, 0, TAU); c.clip();
    const g = c.createLinearGradient(0, hz - R * 1.35, 0, hz); g.addColorStop(0, p[3]); g.addColorStop(1, p[2]); c.fillStyle = g;
    let y = hz - R * 1.4; c.fillRect(0, y, w, R * .85); y += R * .9;
    for (let k = 0; k < 7; k++) { const s = R * (.1 - k * .011); c.fillRect(0, y, w, s); y += s + R * (.02 + k * .008); }
    c.restore();
    c.fillStyle = p[0]; c.fillRect(0, hz, w, h - hz);
    c.strokeStyle = alpha(p[4], .6); c.lineWidth = h / 600; c.beginPath();
    for (let i = -24; i <= 24; i++) { c.moveTo(w / 2 + i * w * .025, hz); c.lineTo(w / 2 + i * w * .19, h); }
    for (let k = 0; k < 14; k++) { const z = (k + wrap(t * .5, 1)) / 14, yy = hz + (h - hz) * z * z; c.moveTo(0, yy); c.lineTo(w, yy); }
    c.stroke();
  } },
  matrix: { name: "Код", draw(c, w, h, t, p) {
    sky(c, w, h, p); const s = Math.max(5, h / 42), cols = Math.ceil(w / s), rows = 42; c.font = `${s * .95}px monospace`; c.textAlign = "center";
    const set = "アイウエオカキクケコサシスセソ0123456789ЖФЩЭЯ<>*+";
    for (let x = 0; x < cols; x++) { const head = wrap(hash(x) * 60 + t * (5 + hash(x + 99) * 9), 62), len = 8 + hash(x + 50) * 16;
      for (let k = 0; k < len; k++) { const row = Math.floor(head) - k; if (row < 0 || row > rows) continue;
        const ch = set[Math.floor(hash(x * 91 + row * 7 + Math.floor(t * 1.5 + hash(row + x) * 9)) * set.length)];
        c.fillStyle = k === 0 ? p[3] : alpha(k < len / 2 ? p[2] : p[4], 1 - k / len); c.fillText(ch, x * s + s / 2, row * s + s); } }
  } },
  constellation: { name: "Созвездия", draw(c, w, h, t, p) {
    sky(c, w, h, p); const n = 64, pts = [], max = h * .23;
    for (let i = 0; i < n; i++) pts.push([w * wrap(hash(i) + t * .006 * (hash(i + 9) - .5) * 2, 1), h * wrap(hash(i + 70) + t * .006 * (hash(i + 19) - .5) * 2, 1)]);
    c.lineWidth = h / 900;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < max) { c.strokeStyle = alpha(p[3], (1 - d / max) * .6); c.beginPath(); c.moveTo(...pts[i]); c.lineTo(...pts[j]); c.stroke(); } }
    pts.forEach(([x, y], i) => { c.fillStyle = alpha(i % 5 ? p[2] : p[4], .65 + .35 * Math.sin(t + i)); c.beginPath(); c.arc(x, y, h / 700 * (1.4 + 2 * hash(i + 2)), 0, TAU); c.fill(); });
  } },
  contours: { name: "Горизонтали", draw(c, w, h, t, p) {
    sky(c, w, h, p); c.lineWidth = h / 620;
    [[.24, .34, 0], [.78, .62, 3]].forEach(([cx, cy, o]) => { for (let k = 1; k < 17; k++) {
      c.strokeStyle = k % 5 === 0 ? alpha(p[3], .75) : alpha(p[k % 2 ? 2 : 4], .5); c.beginPath();
      for (let i = 0; i <= 90; i++) { const a = i / 90 * TAU;
        const r = h * .047 * k * (1 + .16 * Math.sin(a * 2 + t * .1 + o + k * .09) + .1 * Math.sin(a * 3 - t * .07 + k * .16 + o) + .04 * Math.sin(a * 5 + k * .3));
        c[i ? "lineTo" : "moveTo"](w * cx + Math.cos(a) * r * 1.35, h * cy + Math.sin(a) * r); }
      c.stroke(); } });
  } },
};

const EXTRAS = [
  { slug: "ublock-origin", name: "uBlock Origin", text: "Блокировка рекламы. Заметно снижает расход памяти на страницах с рекламой." },
  { slug: "darkreader", name: "Dark Reader", text: "Тёмный режим для любых сайтов." },
  { slug: "bitwarden-password-manager", name: "Bitwarden", text: "Менеджер паролей с синхронизацией." },
  { slug: "sponsorblock", name: "SponsorBlock", text: "Пропускает рекламные вставки в роликах YouTube." },
  { slug: "styl-us", name: "Stylus", text: "Пользовательские стили для отдельных сайтов." },
  { slug: "violentmonkey", name: "Violentmonkey", text: "Пользовательские скрипты." },
];
