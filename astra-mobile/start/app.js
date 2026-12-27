"use strict";
/* Связь с приложением — только ссылками astra://…, поэтому страница одна для Android и iOS.
   Состояние приложение передаёт после # в адресе и сохраняет у себя. */
const $ = id => document.getElementById(id);
const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const S = { theme: "ember", wall: null, notes: "", links: [], eco: false, move: true, clock: true };
let priv = false, first = "", saveTimer;
try { const x = JSON.parse(decodeURIComponent(location.hash.slice(1)) || "{}"); for (const k in S) if (k in x) S[k] = x[k]; priv = !!x.priv; first = x.open || ""; } catch { /* пустое состояние */ }
const theme = () => THEMES.find(t => t.id === S.theme) || THEMES[0];
const native = (cmd, data) => { location.href = `astra://${cmd}#${encodeURIComponent(data)}`; };
function saveNow() { clearTimeout(saveTimer); saveTimer = 0; native("save", JSON.stringify({ ...S, c: theme().c })); }
function save(wait = 60) { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, wait); }

const cv = $("canvas"), ctx = cv.getContext("2d", { alpha: false }), calm = matchMedia("(prefers-reduced-motion: reduce)");
let raf = 0, last = 0, t = 20;
function frame() { (WALLS[S.wall || theme().wall] || WALLS.waves).draw(ctx, cv.width, cv.height, t, theme().p); }
function size() { const k = Math.min(1, 900 / Math.max(innerWidth, innerHeight)) || 1; cv.width = Math.max(1, innerWidth * k); cv.height = Math.max(1, innerHeight * k); frame(); }
function run() {
  cancelAnimationFrame(raf); raf = 0;
  if (S.eco || !S.move || calm.matches || document.hidden || !$("panel").hidden) return;
  const step = now => { raf = requestAnimationFrame(step); if (now - last < 31) return; t += Math.min(now - last, 100) / 1000; last = now; frame(); }; raf = requestAnimationFrame(step);
}
function paint() {
  const [f, b, x, a, d] = theme().c, st = document.documentElement.style;
  Object.entries({ "--frame": f, "--bar": b, "--text": x, "--accent": a, "--field": d, "--on": lum(a) > .18 ? "#111111" : "#ffffff" }).forEach(([k, v]) => st.setProperty(k, v));
  st.colorScheme = lum(b) < .3 ? "dark" : "light"; $("clock").hidden = !S.clock; frame(); run();
}
function tick() { const n = new Date(); $("time").textContent = n.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" }); $("date").textContent = n.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, c => c.toUpperCase()); setTimeout(tick, 60000 - n % 60000); }
const btn = (text, fn, cls = "") => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.className = cls; b.onclick = fn; return b; };
function links() {
  $("links").replaceChildren(...S.links.map(l => btn(l.name, () => native("go", l.url))));
  $("own").replaceChildren(...S.links.map(l => { const r = document.createElement("div"); r.className = "row"; const n = document.createElement("span"); n.textContent = l.name; r.append(n, btn("Убрать", () => { S.links = S.links.filter(x => x !== l); links(); save(); })); return r; }));
}
function cards(box, list, on, pick) {
  box.replaceChildren(...list.map(x => { const b = btn("", () => { pick(x); [...box.children].forEach(c => c.setAttribute("aria-pressed", c === b)); paint(); save(); }, "card"); b.setAttribute("aria-pressed", x.id === on);
    const shot = document.createElement("span"), c = document.createElement("canvas"), n = document.createElement("span"); shot.className = "shot"; c.width = 200; c.height = 150; WALLS[x.wall].draw(c.getContext("2d"), 200, 150, 20, x.p); shot.append(c);
    if (x.c) { const i = document.createElement("i"); i.style.background = x.c[1]; i.style.borderBottom = `3px solid ${x.c[3]}`; shot.append(i); } n.textContent = x.name; b.append(shot, n); return b; }));
}
const NAMES = { themes: "Темы", walls: "Живые обои", ai: "Помощники", notes: "Заметки", calc: "Калькулятор", settings: "Настройки" };
function open(p) {
  if (!NAMES[p]) return; $("ttl").textContent = NAMES[p]; for (const s of document.querySelectorAll("#panel > section")) s.hidden = s.id !== `p-${p}`; $("panel").hidden = false; $("panel").scrollTop = 0; $("home").inert = true; run();
  if (p === "themes") cards(document.querySelector("#p-themes .cards"), THEMES, S.theme, x => { S.theme = x.id; S.wall = null; });
  if (p === "walls") cards(document.querySelector("#p-walls .cards"), Object.entries(WALLS).map(([id, w]) => ({ id, name: w.name, wall: id, p: theme().p })), S.wall || theme().wall, x => { S.wall = x.id; });
}
/*CALC*/
document.querySelectorAll("[data-p]").forEach(b => b.onclick = () => open(b.dataset.p));
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => native("go", b.dataset.go));
$("close").onclick = () => { if (document.activeElement) document.activeElement.blur(); $("panel").hidden = true; $("home").inert = false; if (saveTimer) saveNow(); run(); };
$("search").onsubmit = e => { e.preventDefault(); const q = $("q").value.trim(); if (q) native("go", q); };
$("notes").value = S.notes; $("notes").oninput = () => { S.notes = $("notes").value.slice(0, 20000); save(500); };
$("expr").oninput = () => { try { $("res").textContent = $("expr").value.trim() ? calculate($("expr").value).toLocaleString("ru", { maximumFractionDigits: 10 }) : ""; } catch (ex) { $("res").textContent = ex.message; } };
document.querySelectorAll("[data-k]").forEach(i => { i.checked = S[i.dataset.k]; i.onchange = () => { S[i.dataset.k] = i.checked; paint(); save(); }; });
$("add").onsubmit = e => { e.preventDefault(); let v = $("site").value.trim(); if (!v) return; try { const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); if (!u.hostname.includes(".")) throw 0; S.links = [...S.links.filter(l => l.url !== u.href), { url: u.href, name: u.hostname.replace(/^www\./, "") }].slice(-12); $("site").value = ""; links(); save(); } catch { $("site").setCustomValidity("Это не похоже на адрес сайта"); $("site").reportValidity(); $("site").oninput = () => $("site").setCustomValidity(""); } };
$("priv").hidden = !priv; addEventListener("resize", size); document.addEventListener("visibilitychange", run); calm.addEventListener("change", run);
size(); paint(); links(); tick(); if (first) open(first);
