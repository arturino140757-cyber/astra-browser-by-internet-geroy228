"use strict";
const $ = id => document.getElementById(id);
let state, s, tag = "все";
const LABELS = ["Рамка окна", "Панель и вкладка", "Текст", "Акцент", "Поле адреса"], WLABELS = ["Обои: верх", "Обои: низ", "Обои: цвет 1", "Обои: цвет 2", "Обои: цвет 3"];
const mock = t => el("span", { className: "mock", style: `background:${t.c[0]}` }, el("i", { className: "t", style: `background:${t.c[1]}` }),
  el("i", { className: "b", style: `background:${t.c[1]}` }, el("i", { className: "u", style: `background:${t.c[4]}` }), el("i", { className: "d", style: `background:${t.c[3]}` }), el("i", { className: "d", style: `background:${t.c[2]}` })));

/* Миниатюры рисуются, когда видны, и двигаются только под курсором. */
const seen = new IntersectionObserver(list => list.forEach(x => { if (x.isIntersecting) { seen.unobserve(x.target); const { id, p } = x.target.view; const w = x.target.wall = new Wall(x.target, { still: true, maxWidth: 320 }); w.show(id, p); } }), { rootMargin: "200px" });
function thumb(id, p) { const c = el("canvas"); c.view = { id, p }; seen.observe(c); return c; }
function hover(node) { const c = () => node.querySelector("canvas")?.wall; node.addEventListener("pointerenter", () => { if (!state.economy && !matchMedia("(prefers-reduced-motion: reduce)").matches) c()?.play(); }); node.addEventListener("pointerleave", () => c()?.stop()); }

function route() {
  const now = location.hash.slice(1) || "themes";
  for (const sec of document.querySelectorAll("main > section")) sec.hidden = sec.id !== `s-${now}`;
  for (const a of document.querySelectorAll("#rail a")) a.hash === `#${now}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  scrollTo(0, 0);
}
async function load() { s = await store.get({ theme: THEMES[0], wall: null, mine: [], favs: [], dim: .35, fps: 30, pauseBlur: true, clock: true, tilesOn: true, sleepMin: 10 }); paintPage(s.theme); }

function save(name, data) { const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: `${name}.astra.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }

function themes() {
  const all = [...s.mine, ...THEMES], tags = ["все", ...new Set(all.map(t => t.tag)), "избранное"], need = $("query").value.trim().toLowerCase();
  $("tags").replaceChildren(...tags.map(x => el("button", { textContent: x[0].toUpperCase() + x.slice(1), "aria-pressed": String(x === tag), onclick: () => { tag = x; themes(); } })));
  const list = all.filter(t => (tag === "все" || t.tag === tag || (tag === "избранное" && s.favs.includes(t.id))) && t.name.toLowerCase().includes(need));
  $("nothing").hidden = !!list.length;
  $("themeList").replaceChildren(...list.map(t => {
    const shot = el("button", { className: "shot", "aria-label": `Включить тему ${t.name}`, onclick: act(() => pickTheme(t)) }, thumb(t.wall, t.p), mock(t)); hover(shot);
    const liked = s.favs.includes(t.id), foot = el("footer", {}, el("strong", { textContent: t.name }));
    if (t.tag === "мои") foot.append(el("button", { textContent: "Файл", title: "Сохранить, чтобы поделиться", onclick: () => save(t.name, t) }), el("button", { textContent: "Удалить", onclick: act(() => store.set({ mine: s.mine.filter(x => x.id !== t.id) })) }));
    foot.append(el("button", { className: "fav", textContent: liked ? "★" : "☆", "aria-label": "Избранное", "aria-pressed": String(liked), onclick: act(() => store.set({ favs: liked ? s.favs.filter(x => x !== t.id) : [...s.favs, t.id] })) }));
    return el("article", { className: `card${t.id === s.theme.id ? " on" : ""}` }, shot, foot);
  }));
}

let urls = [];
async function walls() {
  const current = s.wall || { id: s.theme.wall }, own = await files.all().catch(() => []);
  const cards = Object.entries(WALLS).map(([id, w]) => { const shot = el("button", { className: "shot", "aria-label": `Включить обои ${w.name}`, onclick: act(() => store.set({ wall: { id, p: s.theme.p } })) }, thumb(id, s.theme.p)); hover(shot);
    return el("article", { className: `card${!current.file && current.id === id ? " on" : ""}` }, shot, el("footer", {}, el("strong", { textContent: w.name }))); });
  urls.forEach(URL.revokeObjectURL); urls = [];
  const mine = own.map(f => { const src = URL.createObjectURL(f.blob); urls.push(src); const v = f.blob.type.startsWith("video/");
    return el("article", { className: `card${current.file === f.id ? " on" : ""}` }, el("button", { className: "shot", "aria-label": `Включить обои ${f.name}`, onclick: act(() => store.set({ wall: { file: f.id } })) }, el(v ? "video" : "img", v ? { src, muted: true, preload: "metadata" } : { src, alt: "" })),
      el("footer", {}, el("strong", { textContent: f.name }), el("button", { textContent: "Удалить", onclick: act(async () => { await files.del(f.id); if (current.file === f.id) await store.set({ wall: null }); else walls(); }) }))); });
  $("wallList").replaceChildren(...mine, ...cards); $("dim").value = s.dim;
}

let draft;
function studio() {
  draft ??= { ...s.theme, c: [...s.theme.c], p: [...s.theme.p], id: undefined, name: "Моя тема" };
  const show = () => { const box = el("div", { className: "shot" }, thumb(draft.wall, draft.p), mock(draft)); $("preview").replaceChildren(box); };
  const color = (list, i, text) => el("label", {}, el("span", { textContent: text }), el("input", { type: "color", value: list[i], oninput: e => { list[i] = e.target.value; show(); } }));
  $("editor").replaceChildren(el("label", {}, el("span", { textContent: "Название" }), el("input", { type: "text", maxLength: 40, value: draft.name, oninput: e => { draft.name = e.target.value; } })),
    ...LABELS.map((x, i) => color(draft.c, i, x)),
    el("label", {}, el("span", { textContent: "Живые обои" }), (() => { const sel = el("select", { onchange: e => { draft.wall = e.target.value; show(); } }, ...Object.entries(WALLS).map(([id, w]) => el("option", { value: id, textContent: w.name }))); sel.value = draft.wall; return sel; })()),
    ...WLABELS.map((x, i) => color(draft.p, i, x)),
    el("div", { className: "tools" }, el("button", { className: "main", type: "submit", textContent: "Сохранить и включить" }), el("button", { type: "button", textContent: "Открыть файл темы", onclick: () => pick.click() })));
  show();
}
const pick = $("pick");
pick.onchange = act(async () => { const f = pick.files[0]; pick.value = ""; if (!f) return; let raw; try { raw = JSON.parse(await f.text()); } catch { throw new Error("Файл повреждён или это не тема"); } const n = await adopt([raw].flat()); toast(`Добавлено тем: ${n}`); });
$("editor").onsubmit = act(async e => { e.preventDefault(); const t = cleanTheme({ ...draft, id: `my-${Date.now()}` }); await store.set({ mine: [t, ...s.mine] }); await pickTheme(t); toast("Тема сохранена во вкладке «Темы»"); });
async function adopt(list) {
  if (!Array.isArray(list)) throw new Error("По ссылке нет списка тем");
  const good = [], errors = []; for (const raw of list.slice(0, 200)) { try { const t = cleanTheme(raw); if (THEMES.some(x => x.id === t.id)) t.id = `my-${t.id}`; good.push(t); } catch (ex) { errors.push(ex); } }
  if (!good.length) throw errors[0] || new Error("Список тем пуст");
  const unique = [...new Map(good.map(t => [t.id, t])).values()];
  await store.set({ mine: [...unique, ...s.mine.filter(x => !unique.some(g => g.id === x.id))] }); return unique.length;
}
$("catalog").onsubmit = act(async e => { e.preventDefault(); const url = new URL($("catalogUrl").value); if (url.protocol !== "https:") throw new Error("Нужна ссылка https://");
  let list; try { const r = await fetch(url, { credentials: "omit" }); if (!r.ok) throw 0; list = await r.json(); } catch { throw new Error("Не удалось скачать каталог. Проверьте ссылку."); } toast(`Добавлено тем: ${await adopt(list)}`); });

$("extraList").append(...EXTRAS.map(x => el("div", { className: "item" }, el("div", {}, el("strong", { textContent: x.name }), el("p", { className: "soft", textContent: x.text })), el("button", { textContent: "Открыть", "aria-label": `Открыть страницу ${x.name}`, onclick: act(() => browser.tabs.create({ url: `https://addons.mozilla.org/ru/firefox/addon/${x.slug}/` })) }))));

function settings() {
  const row = (name, hint, input, cls = "") => el("label", { className: cls }, el("span", {}, name, ...(hint ? [el("small", { textContent: hint })] : [])), input);
  const flag = (name, hint, on, fn) => row(name, hint, el("input", { type: "checkbox", checked: on, onchange: act(e => fn(e.target.checked)) }), "switch");
  const choice = (name, hint, value, options, fn) => { const sel = el("select", { onchange: act(e => fn(e.target.value)) }, ...options.map(([v, x]) => el("option", { value: v, textContent: x }))); sel.value = String(value); return row(name, hint, sel); };
  const ui = browser.astra.setUi;
  $("form").replaceChildren(
    flag("Экономия памяти", "Меньше процессов, вкладки засыпают через 5 минут, обои замирают. Страницы могут открываться чуть медленнее.", state.economy, v => browser.astra.setEconomy(v)),
    choice("Усыплять вкладки", "Спящая вкладка не занимает память и загрузится, когда вы её откроете.", s.sleepMin, [[5, "Через 5 минут"], [10, "Через 10 минут"], [15, "Через 15 минут"], [30, "Через 30 минут"], [120, "Через 2 часа"], [0, "Никогда"]], v => store.set({ sleepMin: Number(v) })),
    choice("Лимит памяти", "Когда браузер занимает больше, «Астра» усыпляет вкладки, которые ты давно не открывал. Открытую страницу и вкладки со звуком не трогает.", state.memLimit, [[700, "700 МБ"], [1000, "1 ГБ"], [1500, "1,5 ГБ"], [2500, "2,5 ГБ"], [0, "Без лимита"]], v => ui({ memLimit: Number(v) })),
    choice("Форма вкладок", "Для вкладок сверху. Вкладки сбоку всегда в стиле «Астры».", state.tabs, [["astra", "Астра"], ["chrome", "Как в Chrome"], ["firefox", "Как в Firefox"], ["pill", "Круглые"], ["square", "Прямые углы"]], v => ui({ tabs: v })),
    flag("Вкладки столбиком сбоку", "", state.vertical, v => ui({ vertical: v })),
    choice("Боковая панель", "", state.left, [["true", "Слева"], ["false", "Справа"]], v => ui({ left: v === "true" })),
    flag("Компактные панели", "", state.compact, v => ui({ compact: v })),
    choice("Панель закладок", "", state.bookmarksBar, [["always", "Всегда"], ["newtab", "На новой вкладке"], ["never", "Скрыта"]], v => ui({ bookmarksBar: v })),
    choice("Плавность обоев", "Больше кадров — выше нагрузка на процессор.", s.fps, [[15, "15 кадров"], [30, "30 кадров"], [60, "60 кадров"]], v => store.set({ fps: Number(v) })),
    flag("Останавливать обои, когда окно не активно", "", s.pauseBlur, v => store.set({ pauseBlur: v })),
    flag("Часы на новой вкладке", "", s.clock, v => store.set({ clock: v })),
    flag("Сайты на новой вкладке", "", s.tilesOn, v => store.set({ tilesOn: v })));
  $("ver").textContent = `Астра. Автор: internet-geroy228. Движок Firefox ${state.engine}. Tor ${state.torInstalled ? "установлен" : "не установлен"}.`;
}
(async () => {
  state = await browser.astra.state(); await load(); route(); themes(); walls(); studio(); settings();
  browser.astra.onChange.addListener(next => { state = next; settings(); });
  browser.storage.onChanged.addListener(async ch => { await load(); if ("theme" in ch || "mine" in ch || "favs" in ch) themes(); if ("theme" in ch || "wall" in ch) walls(); });
})().catch(ex => toast(ex.message));
addEventListener("hashchange", route); $("query").addEventListener("input", themes);
$("dim").addEventListener("input", () => store.set({ dim: Number($("dim").value) }));
$("upload").onclick = () => $("file").click();
$("file").onchange = act(async () => { const f = $("file").files[0]; $("file").value = ""; if (!f) return;
  if (!/^(video|image)\//.test(f.type)) throw new Error("Нужен видеофайл, GIF или картинка"); if (f.size > 300 * 2 ** 20) throw new Error("Файл больше 300 МБ: он будет тормозить браузер");
  const id = `f${Date.now()}`; await files.put({ id, name: f.name.replace(/\.[^.]+$/, "").slice(0, 60), blob: new Blob([f], { type: f.type }) }); await store.set({ wall: { file: id } }); toast("Обои включены"); });
$("amo").onclick = act(() => browser.tabs.create({ url: "https://addons.mozilla.org/ru/firefox/" }));
for (const b of document.querySelectorAll("[data-tool]")) b.onclick = act(() => browser.astra.openTool(b.dataset.tool));
