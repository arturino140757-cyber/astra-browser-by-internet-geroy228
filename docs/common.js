"use strict";
/* Общие помощники страниц и фонового скрипта. */
const HEX = /^#[0-9a-f]{6}$/i;
const lum = hex => {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4));
  return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const onColor = hex => (contrast(hex, "#ffffff") >= contrast(hex, "#111111") ? "#ffffff" : "#111111");

/* Темы приходят и из файлов/чужих каталогов, поэтому проверяем каждое поле. */
function cleanTheme(raw) {
  const okColors = list => Array.isArray(list) && list.length === 5 && list.every(x => typeof x === "string" && HEX.test(x));
  if (!raw || typeof raw !== "object" || !okColors(raw.c)) throw new Error("В файле нет темы «Астры»");
  if (contrast(raw.c[2], raw.c[1]) < 3) throw new Error("Текст этой темы нечитаем на её фоне");
  return {
    id: String(raw.id || `my-${Date.now()}`).replace(/[^\w-]/g, "").slice(0, 40) || `my-${Date.now()}`,
    name: String(raw.name || "Без названия").slice(0, 40),
    author: raw.author ? String(raw.author).slice(0, 40) : undefined,
    tag: "мои",
    wall: Object.hasOwn(WALLS, raw.wall) ? raw.wall : "waves",
    c: [...raw.c],
    p: okColors(raw.p) ? [...raw.p] : [raw.c[0], raw.c[1], raw.c[3], raw.c[3], raw.c[2]],
  };
}

function applyTheme(theme) {
  const [frame, bar, text, accent, field] = theme.c;
  browser.astra.paint({ id: theme.id, name: theme.name, c: theme.c });
  browser.theme.update({
    colors: {
      frame, frame_inactive: frame, tab_background_text: contrast(text, frame) >= 4 ? text : onColor(frame),
      toolbar: bar, toolbar_text: text, bookmark_text: text, icons: text, icons_attention: accent,
      tab_selected: bar, tab_text: text, tab_loading: accent,
      toolbar_field: field, toolbar_field_text: contrast(text, field) >= 4 ? text : onColor(field),
      toolbar_field_focus: field, toolbar_field_border_focus: accent,
      toolbar_field_highlight: accent, toolbar_field_highlight_text: onColor(accent),
      toolbar_top_separator: bar, toolbar_bottom_separator: frame,
      popup: bar, popup_text: text, popup_border: frame, popup_highlight: accent, popup_highlight_text: onColor(accent),
      sidebar: bar, sidebar_text: text, sidebar_border: frame, sidebar_highlight: accent, sidebar_highlight_text: onColor(accent),
      ntp_background: frame, ntp_text: contrast(text, frame) >= 4 ? text : onColor(frame),
    },
    properties: { color_scheme: lum(bar) < .3 ? "dark" : "light", content_color_scheme: "system" },
  });
}

function paintPage(theme) {
  const [frame, bar, text, accent, field] = theme.c, s = document.documentElement.style;
  s.setProperty("--frame", frame); s.setProperty("--bar", bar); s.setProperty("--text", text);
  s.setProperty("--accent", accent); s.setProperty("--field", field); s.setProperty("--on-accent", onColor(accent));
  s.colorScheme = lum(bar) < .3 ? "dark" : "light";
}

const store = {
  get: async defaults => ({ ...defaults, ...(await browser.storage.local.get(Object.keys(defaults))) }),
  set: values => browser.storage.local.set(values),
};

async function pickTheme(theme, withWall = true) {
  applyTheme(theme);
  await store.set(withWall ? { theme, wall: { id: theme.wall, p: theme.p } } : { theme });
}

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...kids);
  return node;
}

/* Файлы пользователя (видео, GIF, картинки) лежат в IndexedDB на этом компьютере. */
const files = {
  db: () => new Promise((ok, no) => {
    const r = indexedDB.open("astra", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" });
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }),
  async run(mode, fn) {
    const db = await files.db();
    try {
      return await new Promise((ok, no) => {
        const tx = db.transaction("files", mode), r = fn(tx.objectStore("files"));
        tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error);
      });
    } finally { db.close(); }
  },
  all: () => files.run("readonly", s => s.getAll()),
  get: id => files.run("readonly", s => s.get(id)),
  put: item => files.run("readwrite", s => s.put(item)),
  del: id => files.run("readwrite", s => s.delete(id)),
};

/* Проигрыватель обоев: не чаще fps кадров, ниже экранного разрешения, стоп вне фокуса. */
class Wall {
  constructor(canvas, { still = false, fps = 30, maxWidth = 1280 } = {}) { Object.assign(this, { canvas, still, fps, maxWidth, t: 20, last: 0 }); }
  show(id, p) { this.wall = WALLS[id] || WALLS.waves; this.p = p; this.size(); this.frame(); this.still ? this.stop() : this.play(); }
  size() {
    const w = this.canvas.clientWidth || 320, h = this.canvas.clientHeight || 180, k = Math.min(1, this.maxWidth / w);
    this.canvas.width = Math.round(w * k); this.canvas.height = Math.round(h * k);
  }
  frame() { const { canvas: { width, height }, t, p } = this; this.ctx ??= this.canvas.getContext("2d", { alpha: false }); this.wall.draw(this.ctx, width, height, t, p); }
  play() {
    if (this.raf || !this.wall) return;
    const step = now => {
      this.raf = requestAnimationFrame(step);
      const dt = now - this.last;
      if (dt < 1000 / this.fps - 2) return;
      this.last = now; this.t += Math.min(dt, 100) / 1000; this.frame();
    };
    this.raf = requestAnimationFrame(step);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
}
const mb = bytes => bytes > 2 ** 30 ? `${(bytes / 2 ** 30).toFixed(1).replace(".", ",")} ГБ` : `${Math.round(bytes / 2 ** 20)} МБ`;
