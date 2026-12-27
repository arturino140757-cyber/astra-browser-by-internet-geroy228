"use strict";
const $ = id => document.getElementById(id);
let state;
/* Арифметика своим разбором: без eval. */
function calculate(source) {
  const tokens = source.replace(/,/g, ".").replace(/[×х]/g, "*").replace(/[÷:]/g, "/").replace(/−/g, "-").match(/\d+\.?\d*|\.\d+|[-+*/^%()]|\S/g) || [];
  let i = 0;
  const atom = () => {
    const x = tokens[i++];
    if (x === "(") { const v = sum(); if (tokens[i++] !== ")") throw new Error("Не закрыта скобка"); return v; }
    if (!/^[\d.]+$/.test(x || "")) throw new Error("Не понимаю выражение"); return Number(x);
  };
  const post = () => { let v = atom(); while (tokens[i] === "%") { i++; v /= 100; } return v; };
  const unary = () => { if (tokens[i] === "-") { i++; return -unary(); } if (tokens[i] === "+") { i++; return unary(); } const v = post(); if (tokens[i] === "^") { i++; return v ** unary(); } return v; };
  const product = () => { let v = unary(); while (tokens[i] === "*" || tokens[i] === "/") { if (tokens[i++] === "*") v *= unary(); else { const d = unary(); if (d === 0) throw new Error("На ноль делить нельзя"); v /= d; } } return v; };
  const sum = () => { let v = product(); while (tokens[i] === "+" || tokens[i] === "-") v = tokens[i++] === "+" ? v + product() : v - product(); return v; };
  const v = sum(); if (i < tokens.length) throw new Error("Не понимаю выражение"); return Number(v.toPrecision(12));
}
function password(length) {
  const sets = ["abcdefghijkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!#$%&*+-=?@_"], all = sets.join("");
  const rnd = n => { const max = 2 ** 32 - (2 ** 32 % n), b = new Uint32Array(1); do crypto.getRandomValues(b); while (b[0] >= max); return b[0] % n; };
  const out = sets.map(s => s[rnd(s.length)]); while (out.length < length) out.push(all[rnd(all.length)]);
  for (let i = out.length - 1; i > 0; i--) { const j = rnd(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join("");
}
async function memory() { if (!document.hidden) $("mem").textContent = mb((await browser.astra.memory()).bytes); }
function show() { $("economy").checked = state.economy; $("anonBtn").disabled = state.anon || !state.torInstalled; $("anonBtn").title = state.torInstalled ? "" : "Tor не установлен: запустите установщик ещё раз"; }
async function listTabs() {
  if (!$("tabs").closest("details").open) return;
  const need = $("find").value.toLowerCase(), tabs = (await browser.tabs.query({})).filter(x => `${x.title} ${x.url}`.toLowerCase().includes(need));
  $("tabs").replaceChildren(...tabs.map(x => el("li", {}, el("button", { textContent: x.title, title: x.discarded ? "Спит и не занимает память" : x.url, className: x.discarded ? "asleep" : "",
    onclick: act(async () => { await browser.tabs.update(x.id, { active: true }); await browser.windows.update(x.windowId, { focused: true }); }) }))));
}
(async () => {
  state = await browser.astra.state(); show(); memory(); setInterval(memory, 5000);
  const area = state.anon ? browser.storage.session : browser.storage.local; // анонимные заметки на диск не пишутся
  const s = await store.get({ theme: THEMES[0] }); paintPage(s.theme);
  $("notes").value = (await area.get("notes")).notes || "";
  $("notes").addEventListener("input", () => area.set({ notes: $("notes").value }));
  browser.astra.onChange.addListener(next => { state = next; show(); memory(); });
  browser.storage.onChanged.addListener((ch, where) => {
    if (ch.theme?.newValue) paintPage(ch.theme.newValue);
    if (ch.notes && document.activeElement !== $("notes")) $("notes").value = ch.notes.newValue || "";
  });
  showTimer();
})().catch(ex => toast(ex.message));

for (const b of document.querySelectorAll("[data-tool]")) b.onclick = act(() => browser.astra.openTool(b.dataset.tool));
$("store").onclick = act(() => browser.tabs.create({ url: "/ui/hub.html#themes" }));
$("anonBtn").onclick = act(async () => { await browser.astra.openAnon(); toast("Открываю окно через Tor"); });
$("economy").onchange = act(() => browser.astra.setEconomy($("economy").checked));
$("sleep").onclick = act(async () => {
  $("sleep").disabled = true;
  try {
    const before = (await browser.astra.memory()).bytes, n = await browser.runtime.sendMessage("sleep-now");
    await browser.astra.trim(); await new Promise(ok => setTimeout(ok, 1500));
    const saved = before - (await browser.astra.memory()).bytes;
    toast(`${saved > 2 ** 20 ? `Освобождено ${mb(saved)}` : "Лишнего в памяти не нашлось"}, усыплено вкладок: ${n}`); memory();
  } finally { $("sleep").disabled = false; }
});
let answer;
$("expr").addEventListener("input", () => { answer = undefined; try { if ($("expr").value.trim()) { answer = calculate($("expr").value); $("result").textContent = answer.toLocaleString("ru", { maximumFractionDigits: 10 }); $("result").className = "big"; } else $("result").textContent = ""; } catch (ex) { $("result").textContent = ex.message; $("result").className = ""; } });
$("calc").onsubmit = act(async e => { e.preventDefault(); if (answer !== undefined) { await navigator.clipboard.writeText(String(answer)); toast("Ответ скопирован"); } });
$("gen").onclick = act(async () => { const n = Math.min(64, Math.max(8, Number($("len").value) || 20)); $("pass").textContent = password(n); $("pass").className = "big"; await navigator.clipboard.writeText($("pass").textContent); toast("Пароль скопирован"); });
$("find").addEventListener("input", listTabs); $("tabs").closest("details").addEventListener("toggle", listTabs);
for (const ev of ["onCreated", "onRemoved", "onUpdated"]) browser.tabs[ev].addListener(listTabs);

let clock;
async function showTimer() {
  clearInterval(clock);
  const { timerEnd } = await browser.storage.session.get("timerEnd");
  const draw = async () => {
    const left = Math.round((timerEnd - Date.now()) / 1000);
    if (!timerEnd || left <= 0) {
      clearInterval(clock); $("timerBtn").textContent = "Пуск";
      if (timerEnd) { await browser.storage.session.remove("timerEnd"); $("left").textContent = "Время вышло"; beep(); }
      return;
    }
    $("timerBtn").textContent = "Стоп"; $("left").className = "big"; $("left").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  };
  await draw(); if (timerEnd > Date.now()) clock = setInterval(draw, 500);
}
function beep() { const a = new AudioContext(); [0, .35, .7].forEach(at => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 740; g.gain.setValueAtTime(.15, a.currentTime + at); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + at + .3); o.connect(g).connect(a.destination); o.start(a.currentTime + at); o.stop(a.currentTime + at + .3); }); setTimeout(() => a.close(), 1500); }
$("timer").onsubmit = act(async e => { e.preventDefault(); const { timerEnd } = await browser.storage.session.get("timerEnd");
  if (timerEnd) { await browser.storage.session.remove("timerEnd"); $("left").textContent = ""; } else await browser.storage.session.set({ timerEnd: Date.now() + Math.max(1, Number($("minutes").value) || 1) * 60000 });
  showTimer(); });
