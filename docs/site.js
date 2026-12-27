"use strict";
{
  /* Если рядом с index.html лежит AstraSetup.exe, кнопка скачивает его. Если нет, ведёт на сборку в GitHub. */
  const LOCAL = "AstraSetup.exe";
  const GITHUB = "https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228/actions/runs/52137428432/artifacts/17987617064";
  const $ = id => document.getElementById(id), root = document.documentElement.style;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const readable = (color, back, min) => (contrast(color, back) >= min ? color : onColor(back));
  const big = new Wall($("wall"), { still, maxWidth: 960 }), mini = new Wall($("mini"), { still: true });
  let theme, tag = "все";

  const memory = { get() { try { return localStorage.getItem("astra-theme"); } catch { return null; } }, set(id) { try { localStorage.setItem("astra-theme", id); } catch { /* хранилище закрыто */ } } };

  function use(next) {
    theme = next;
    const [frame, bar, text, accent, field] = theme.c;
    paintPage(theme);
    root.setProperty("--on-frame", readable(text, frame, 4.5));
    root.setProperty("--field-text", readable(text, field, 4.5));
    root.setProperty("--link", readable(accent, frame, 4.5));
    root.setProperty("--link-bar", readable(accent, bar, 4.5));
    $("now").textContent = `Тема: ${theme.name}`;
    big.show(theme.wall, theme.p); mini.show(theme.wall, theme.p);
    for (const b of document.querySelectorAll("[data-theme-id]")) b.setAttribute("aria-pressed", String(b.dataset.themeId === theme.id));
  }
  const choose = t => { use(t); memory.set(t.id); };
  const button = (t, props, ...kids) => { const b = el("button", { type: "button", onclick: () => choose(t), ...props }, ...kids); b.dataset.themeId = t.id; b.setAttribute("aria-pressed", String(theme?.id === t.id)); return b; };

  const seen = new IntersectionObserver(list => list.forEach(x => {
    if (!x.isIntersecting) return;
    seen.unobserve(x.target); new Wall(x.target, { still: true }).show(...x.target.view);
  }), { rootMargin: "300px" });

  function cards() {
    $("tags").replaceChildren(...["все", ...new Set(THEMES.map(t => t.tag))].map(x => el("button", { type: "button", textContent: x[0].toUpperCase() + x.slice(1), "aria-pressed": String(x === tag), onclick: () => { tag = x; cards(); } })));
    $("list").replaceChildren(...THEMES.filter(t => tag === "все" || t.tag === tag).map(t => {
      const canvas = el("canvas"); canvas.view = [t.wall, t.p]; seen.observe(canvas);
      const paint = (name, color, ...kids) => el("i", { className: name, style: `background:${color}` }, ...kids);
      const mock = el("span", { className: "mock", style: `background:${t.c[0]}` }, paint("t", t.c[1]), paint("b", t.c[1], paint("u", t.c[4]), paint("d", t.c[3])));
      return button(t, { className: "card" }, el("span", { className: "shot" }, canvas, mock), el("strong", { textContent: t.name }));
    }));
  }

  const quick = ["ember", "chrome-day", "aurora", "sakura", "synth", "matrix", "ocean", "sunset", "lavender"].map(id => THEMES.find(t => t.id === id));
  $("dots").append(...quick.map(t => button(t, { title: t.name, "aria-label": `Тема ${t.name}` }, el("i", { style: `background:linear-gradient(135deg,${t.c[1]} 50%,${t.c[3]} 50%)` }))));
  const rows = [["Firefox", 1785], ["Астра", 1651], ["Астра, вкладки уснули", 352]];
  $("bars").append(...rows.map(([name, value], i) => el("div", { className: i === 2 ? "best" : "" }, el("p", {}, el("span", { textContent: name }), el("b", { textContent: `${value} МБ` })), el("i", { style: `width:${value / 17.85}%` }))));
  const main = $("get"); main.href = GITHUB;
  fetch(LOCAL, { method: "HEAD" }).then(r => {
    if (!r.ok || /html/.test(r.headers.get("content-type") || "")) return; // некоторые хостинги вместо 404 отдают страницу
    for (const a of document.querySelectorAll("[data-download]")) { a.href = LOCAL; a.download = LOCAL; }
    $("step1").textContent = "Скачай установщик"; $("step1more").textContent = "107 МБ. Сохрани файл на компьютер с Windows.";
    $("step2more").textContent = "Он появится в папке «Загрузки». Интернет для установки не нужен.";
  }).catch(() => { /* страница открыта без сервера */ });
  const now = new Date();
  $("time").textContent = now.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" });
  $("date").textContent = now.toLocaleDateString("ru", { weekday: "long", day: "numeric", month: "long" });

  cards();
  use(THEMES.find(t => t.id === memory.get()) || THEMES[0]);
  const resize = new ResizeObserver(() => { for (const w of [big, mini]) { w.size(); w.frame(); } });
  resize.observe($("wall")); resize.observe($("mini"));
  const visible = new IntersectionObserver(([x]) => { if (!still) x.isIntersecting ? big.play() : big.stop(); });
  visible.observe($("wall"));
}
