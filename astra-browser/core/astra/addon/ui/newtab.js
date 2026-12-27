"use strict";
const $ = id => document.getElementById(id);
const canvas = $("canvas"), media = $("media");
let wall, state, mediaUrl, order = 0;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

async function paint() {
  const turn = ++order;
  const s = await store.get({ theme: THEMES[0], wall: null, dim: .35, fps: 30, pauseBlur: true, clock: true, tilesOn: true });
  const chosen = s.wall || { id: s.theme.wall, p: s.theme.p };
  const still = state.economy || calm.matches;
  let node = null, url = null;
  if (chosen.file) {
    const file = await files.get(chosen.file).catch(() => null);
    if (file) {
      url = URL.createObjectURL(file.blob);
      const video = file.blob.type.startsWith("video/");
      node = el(video ? "video" : "img", { src: url });
      if (video) Object.assign(node, { muted: true, loop: true, playsInline: true });
    }
  }
  if (turn !== order) { if (url) URL.revokeObjectURL(url); return; } // пока читали файл, выбрали другое
  paintPage(s.theme);
  document.body.style.setProperty("--ink", contrast(s.theme.c[2], s.theme.c[0]) >= 4.5 ? s.theme.c[2] : onColor(s.theme.c[0]));
  document.body.style.setProperty("--dim", s.dim);
  $("clock").hidden = !s.clock || state.anon; // в анонимном окне время намеренно в UTC
  $("tiles").hidden = !s.tilesOn || state.anon;
  wall?.stop(); media.replaceChildren(); if (mediaUrl) URL.revokeObjectURL(mediaUrl); mediaUrl = url;
  wall = null; canvas.hidden = !!node;
  if (node) { media.append(node); if (node.play && !still) node.play().catch(() => {}); return; }
  wall = new Wall(canvas, { still, fps: s.fps });
  wall.show(chosen.id, chosen.p || s.theme.p);
}

async function motion(on) {
  const { pauseBlur } = await store.get({ pauseBlur: true });
  if (!state || state.economy || calm.matches || (!on && !pauseBlur)) return;
  const video = media.querySelector("video");
  if (on) { wall?.play(); video?.play().catch(() => {}); } else { wall?.stop(); video?.pause(); }
}

function tick() {
  const now = new Date();
  $("time").textContent = now.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
  $("date").textContent = now.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" }).replace(/^./, x => x.toUpperCase());
  setTimeout(tick, 60000 - (now % 60000));
}

async function tiles() {
  if (state.anon) return;
  const { links, hiddenSites } = await store.get({ links: [], hiddenSites: [] });
  const top = (await browser.topSites.get({ includeFavicon: true, limit: 20 }).catch(() => []))
    .filter(x => /^https?:/.test(x.url) && !hiddenSites.includes(x.url) && !links.some(l => l.url === x.url)).slice(0, Math.max(0, 8 - links.length));
  const tile = (site, own) => {
    const link = el("a", { href: site.url }, el("span", { textContent: site.title || new URL(site.url).hostname }));
    const name = site.title || new URL(site.url).hostname;
    link.title = name;
    link.prepend(/^data:image\//.test(site.favicon || "") ? el("img", { src: site.favicon, alt: "" }) : el("b", { textContent: [...name][0].toUpperCase() }));
    return el("div", { className: "tile" }, link, el("button", { textContent: "×", "aria-label": `Убрать ${site.title || site.url}`, onclick: act(async () => {
      if (own) await store.set({ links: links.filter(x => x.url !== site.url) }); else await store.set({ hiddenSites: [...hiddenSites, site.url] });
      tiles();
    }) }));
  };
  $("tiles").replaceChildren(...links.map(x => tile(x, true)), ...top.map(x => tile(x, false)), el("button", { id: "add", textContent: "+", title: "Добавить сайт", "aria-label": "Добавить сайт", onclick: act(addSite) }));
}
async function addSite() {
  const typed = prompt("Адрес сайта"); if (!typed) return;
  let url; try { url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`); } catch { throw new Error("Это не похоже на адрес сайта"); }
  const { links } = await store.get({ links: [] });
  await store.set({ links: [...links.filter(x => x.url !== url.href), { url: url.href, title: url.hostname.replace(/^www\./, "") }] });
  tiles();
}

function showTor() {
  const { tor } = state;
  $("torText").textContent = tor.state === "ready" ? "Tor подключён, можно открывать сайты"
    : tor.state === "error" ? `Tor не работает: ${tor.message}. Сайты не откроются, пока он не подключится.` : `Подключаюсь к Tor: ${tor.progress}%. ${tor.message}`;
  $("torBar").value = tor.progress; $("torBar").hidden = tor.state === "ready"; $("check").disabled = tor.state !== "ready";
}

async function dots() {
  const { theme } = await store.get({ theme: THEMES[0] });
  const quick = ["ember", "chrome-day", "aurora", "sakura", "synth", "ocean", "sunset", "graphite"].map(id => THEMES.find(t => t.id === id));
  $("dots").replaceChildren(...quick.map(t => el("button", { title: t.name, "aria-label": `Тема ${t.name}`, "aria-pressed": String(t.id === theme.id), style: `background:linear-gradient(135deg,${t.c[1]} 50%,${t.c[3]} 50%)`, onclick: act(() => pickTheme(t)) })));
}

(async () => {
  state = await browser.astra.state();
  tick(); await paint(); tiles(); dots();
  $("q").placeholder = `Искать в ${state.anon ? "DuckDuckGo через Tor" : "Google"} или ввести адрес`;
  const engine = (await browser.search.get()).find(x => x.isDefault);
  if (engine) $("q").placeholder = `Искать в ${engine.name} или ввести адрес`;
  $("anon").hidden = !state.anon;
  for (const id of ["openWalls", "openStore", "dots"]) $(id).hidden = state.anon;
  if (state.anon) { document.title = "Анонимное окно"; $("bridges").value = state.bridges; showTor(); }
  browser.astra.onChange.addListener(next => {
    const redraw = next.economy !== state.economy; state = next;
    if (state.anon) showTor(); if (redraw) paint();
  });
  browser.storage.onChanged.addListener(ch => {
    if ("theme" in ch) dots();
    if (["theme", "wall", "dim", "fps", "pauseBlur", "clock", "tilesOn"].some(k => k in ch)) paint();
  });
})().catch(ex => toast(ex.message));

calm.addEventListener("change", paint);
addEventListener("blur", () => motion(false)); addEventListener("focus", () => motion(true));
document.addEventListener("visibilitychange", () => motion(!document.hidden));
addEventListener("resize", () => { if (wall) { wall.size(); wall.frame(); } });
$("search").addEventListener("submit", act(async event => {
  event.preventDefault(); const text = $("q").value.trim(); if (!text) return;
  const { id } = await browser.tabs.getCurrent();
  if (/^https?:\/\/\S+$/i.test(text) || /^[^\s/@]+\.[a-zа-яё]{2,}(?:[:/]\S*)?$/i.test(text)) await browser.tabs.update(id, { url: /^https?:/i.test(text) ? text : `https://${text}` });
  else await browser.search.query({ text, tabId: id });
}));
const hub = part => act(() => browser.tabs.create({ url: `/ui/hub.html#${part}` }));
$("openWalls").onclick = hub("walls"); $("openStore").onclick = hub("themes"); $("openSettings").onclick = hub("settings");
$("identity").onclick = act(() => browser.astra.newIdentity());
$("retry").onclick = act(() => browser.astra.retryTor());
$("check").onclick = act(() => browser.tabs.create({ url: "https://check.torproject.org/?lang=ru" }));
$("saveBridges").onclick = act(() => browser.astra.setBridges($("bridges").value));
$("noBridges").onclick = act(async () => { $("bridges").value = ""; await browser.astra.setBridges(""); });
for (const b of document.querySelectorAll("[data-kind]")) b.onclick = act(async () => {
  const text = await browser.astra.builtinBridges(b.dataset.kind).catch(() => "");
  if (!text) throw new Error("В комплекте Tor нет таких мостов. Возьмите их у @GetBridgesBot.");
  $("bridges").value = text;
});
