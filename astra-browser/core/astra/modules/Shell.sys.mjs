/* Окно «Астры»: пространства, меню со звездой, пульт команд, лимит памяти. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  CustomizableUI: "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs",
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
});

const KEY = "astraSpace";
const COLORS = ["#ff7a33", "#4fa8ff", "#4fd68a", "#e86ad0", "#ffc93d", "#9a7bff", "#ff5470", "#38c8c8"];
const FIRST = [
  { id: "home", name: "Личное", color: COLORS[0] },
  { id: "work", name: "Работа", color: COLORS[1] },
];
const IDLE = 3 * 60000; // свежую вкладку лимит памяти не трогает

const lum = hex => {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const on = hex => (contrast(hex, "#ffffff") >= contrast(hex, "#111111") ? "#ffffff" : "#111111");
const readable = (color, back) => (contrast(color, back) >= 4.5 ? color : on(back));

export const Shell = {
  astra: null,
  windows: new Map(),
  theme: null,
  themes: [],

  init(astra) {
    this.astra = astra;
    // Список тем один на весь браузер: тот же файл, что читает магазин.
    const box = Cu.Sandbox(null, { wantComponents: false });
    Services.scriptloader.loadSubScript("resource://astra/addon/ui/data.js", box);
    this.themes = Cu.cloneInto(Cu.waiveXrays(Cu.evalInSandbox("THEMES", box)), {});
    try {
      this.theme = JSON.parse(Services.prefs.getStringPref("astra.theme", "null"));
    } catch (_) {}
    this.theme ||= this.themes[0];
    this._sheet(Services.io.newURI("resource://astra/css/shell.css"));
    this._pagesSheet();
    this._timer = Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer);
    this._timer.initWithCallback(() => this.guard().catch(console.error), 30000, Ci.nsITimer.TYPE_REPEATING_SLACK);
  },

  _sheet(uri) {
    const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
    sss.loadAndRegisterSheet(uri, sss.USER_SHEET);
  },

  paint(theme) {
    this.theme = { id: theme.id, name: theme.name, c: [...theme.c] };
    Services.prefs.setStringPref("astra.theme", JSON.stringify(this.theme));
    this._pagesSheet();
    for (const w of this.windows.values()) {
      w.paint();
    }
  },

  /* Встроенные страницы (настройки, дополнения…) в цветах темы вместо фиолетового Firefox. */
  _pagesSheet() {
    const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
    if (this._pages) {
      sss.unregisterSheet(this._pages, sss.USER_SHEET);
    }
    const [, bar, text, accent, field] = this.theme.c;
    const link = readable(accent, bar);
    const vars = {
      "--color-accent-primary": accent, "--color-accent-primary-hover": `color-mix(in srgb, ${accent} 86%, ${text})`, "--color-accent-primary-active": `color-mix(in srgb, ${accent} 74%, ${text})`,
      "--button-background-color-primary": accent, "--button-text-color-primary": on(accent), "--button-text-color-primary-hover": on(accent), "--button-text-color-primary-active": on(accent),
      "--color-accent-primary-selected": accent, "--text-color-accent-primary-selected": on(accent),
      "--background-color-canvas": bar, "--background-color-box": `color-mix(in srgb, ${text} 6%, ${bar})`, "--text-color": text, "--text-color-deemphasized": `color-mix(in srgb, ${text} 78%, ${bar})`,
      "--border-color": `color-mix(in srgb, ${text} 20%, ${bar})`, "--border-color-card": "transparent", "--border-color-deemphasized": `color-mix(in srgb, ${text} 14%, ${bar})`,
      "--link-color": link, "--link-color-hover": link, "--focus-outline-color": link, "--input-text-background-color": field, "--input-text-color": readable(text, field),
      "--in-content-page-background": bar, "--in-content-page-color": text, "--in-content-box-background": `color-mix(in srgb, ${text} 6%, ${bar})`,
      "--border-radius-medium": "14px", "--border-radius-small": "9px", "--button-border-radius": "12px",
    };
    const css = `@-moz-document url-prefix("about:preferences"), url-prefix("about:addons"), url-prefix("about:support"), url-prefix("about:config"), url-prefix("about:processes"), url-prefix("about:logins"), url-prefix("about:neterror"), url-prefix("about:certerror") {
      :root { color-scheme: ${lum(bar) < 0.3 ? "dark" : "light"} !important; ${Object.entries(vars).map(([k, v]) => `${k}: ${v} !important;`).join(" ")} }
      body { background-color: ${bar} !important; }
    }`;
    this._pages = Services.io.newURI(`data:text/css;charset=utf-8,${encodeURIComponent(css)}`);
    sss.loadAndRegisterSheet(this._pages, sss.USER_SHEET);
  },

  /* Тему включает встроенное дополнение: оно же меняет обои и помнит выбор. */
  async pick(id) {
    const { extension } = WebExtensionPolicy.getByID("core@astra.browser");
    await extension.wakeupBackground?.();
    this.astra.pickTheme(id);
  },

  // ---------- пространства ----------
  spaces() {
    try {
      const list = JSON.parse(Services.prefs.getStringPref("astra.spaces", ""));
      if (Array.isArray(list) && list.length) {
        return list;
      }
    } catch (_) {}
    return FIRST;
  },
  saveSpaces(list) {
    Services.prefs.setStringPref("astra.spaces", JSON.stringify(list));
    for (const w of this.windows.values()) {
      w.drawSpaces();
    }
  },

  attach(win) {
    if (this.windows.has(win) || !win.toolbar.visible) {
      return;
    }
    if (!Services.prefs.getBoolPref("astra.layoutDone", false)) {
      Services.prefs.setBoolPref("astra.layoutDone", true);
      for (const id of ["fxa-toolbar-menu-button", "alltabs-button", "firefox-view-button", "customizableui-special-spring1", "customizableui-special-spring2"]) {
        lazy.CustomizableUI.removeWidgetFromArea(id);
      }
      win.SidebarController.promiseInitialized.then(() => {
        win.SidebarController._state.launcherExpanded = true;
      });
    }
    this.windows.set(win, new Window(win));
    win.addEventListener("unload", () => {
      this.windows.get(win)?.close();
      this.windows.delete(win);
    }, { once: true });
  },

  // ---------- память ----------
  limit() {
    return Services.prefs.getIntPref("astra.memLimit", 1000);
  },

  _mayUnload(tab, now) {
    const b = tab.linkedBrowser;
    return tab.linkedPanel && !tab.selected && !tab.pinned && !tab.soundPlaying && !tab.pictureinpicture && !tab.hasAttribute("busy") &&
      !b.hasBeforeUnload && !b._sharingState?.webRTC?.sharing && /^https?:/.test(b.currentURI?.spec || "") && now - tab.lastAccessed > IDLE;
  },

  /* Держит память в пределах лимита: усыпляет вкладки, к которым дольше всего не возвращались. */
  async guard(force = false) {
    if (this._busy) {
      return 0;
    }
    this._busy = true;
    let slept = 0;
    try {
      const { bytes } = await this.astra.memory();
      this.bytes = bytes;
      const limit = this.limit() * 2 ** 20;
      if (force || (limit && bytes > limit)) {
        const now = Date.now() + (force ? IDLE : 0);
        const tabs = [...this.windows.keys()].flatMap(w => [...w.gBrowser.tabs]).filter(t => this._mayUnload(t, now)).sort((a, b) => a.lastAccessed - b.lastAccessed);
        for (const tab of force ? tabs : tabs.slice(0, 3)) {
          const { gBrowser } = tab.documentGlobal ?? tab.ownerGlobal;
          await gBrowser.prepareDiscardBrowser(tab);
          if (this._mayUnload(tab, now) && gBrowser.discardBrowser(tab)) {
            slept++;
          }
        }
        if (slept) {
          await this.astra.trim();
          this.bytes = (await this.astra.memory()).bytes;
        }
      }
      for (const w of this.windows.values()) {
        w.showMemory(this.bytes);
      }
    } finally {
      this._busy = false;
    }
    return slept;
  },
};

class Window {
  constructor(win) {
    this.win = win;
    this.doc = win.document;
    this.last = new Map();
    this.stop = new AbortController();
    const { signal } = this.stop;
    const bar = this.doc.getElementById("nav-bar");

    this.head = this.el("div", { id: "astra-head" });
    this.star = this.el("button", { id: "astra-star", title: "Меню «Астры»", "aria-label": "Меню «Астры»", "aria-haspopup": "menu", onclick: () => this.menu() });
    this.list = this.el("div", { id: "astra-spaces", role: "group", "aria-label": "Пространства" });
    this.head.append(this.star, this.list);
    bar.prepend(this.head);

    this.tail = this.el("div", { id: "astra-tail" });
    this.mem = this.el("button", { id: "astra-mem", title: "Сколько памяти браузер запросил у системы. Диспетчер задач показывает меньше. Нажми, чтобы усыпить лишние вкладки.", onclick: () => this.sleep() });
    this.tail.append(this.el("button", { id: "astra-palette-button", title: "Пульт (Ctrl+Пробел)", "aria-label": "Пульт", onclick: () => this.palette() }), this.mem);
    this.doc.getElementById("PanelUI-button").before(this.tail);

    win.addEventListener("keydown", e => {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && e.code === "Space") {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.palette();
      }
    }, { capture: true, signal });

    this.useSpaces = !Shell.astra.anon;
    this.list.hidden = !this.useSpaces;
    if (this.useSpaces) {
      const { tabContainer } = win.gBrowser;
      const saved = win.SessionStore.getCustomWindowValue(win, KEY);
      this.space = Shell.spaces().some(s => s.id === saved) ? saved : Shell.spaces()[0].id;
      tabContainer.addEventListener("TabOpen", e => this.adopt(e.target), { signal });
      tabContainer.addEventListener("SSTabRestoring", e => this.settle(e.target), { signal });
      tabContainer.addEventListener("TabUnpinned", e => this.assign(e.target, this.space), { signal });
      tabContainer.addEventListener("TabSelect", e => this.selected(e.target), { signal });
      for (const type of ["TabClose", "TabShow", "TabHide"]) {
        tabContainer.addEventListener(type, () => this.count(), { signal });
      }
      win.addEventListener("SSWindowRestored", () => {
        const id = win.SessionStore.getCustomWindowValue(win, KEY);
        this.go(Shell.spaces().some(s => s.id === id) ? id : this.space);
      }, { signal });
      for (const tab of win.gBrowser.tabs) {
        this.adopt(tab);
      }
      this.drawSpaces();
    }
    this.paint();
    win.setTimeout(() => Shell.guard().catch(console.error), 4000);
  }

  close() {
    this.stop.abort();
  }

  el(tag, props = {}, ...kids) {
    const node = this.doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
    for (const [k, v] of Object.entries(props)) {
      if (k.startsWith("on")) {
        node.addEventListener(k.slice(2), v);
      } else if (k in node && k !== "style") {
        node[k] = v;
      } else {
        node.setAttribute(k, v);
      }
    }
    node.append(...kids);
    return node;
  }

  paint() {
    const [frame, bar, text, accent, field] = Shell.theme.c;
    const s = this.doc.documentElement.style;
    const values = { frame, bar, text, accent, field, "on-accent": on(accent), "on-frame": readable(text, frame), "on-field": readable(text, field), link: readable(accent, bar) };
    for (const [k, v] of Object.entries(values)) {
      s.setProperty(`--astra-${k}`, v);
    }
  }

  // ---------- пространства ----------
  spaceOf(tab) {
    const id = this.win.SessionStore.getCustomTabValue(tab, KEY);
    return Shell.spaces().some(s => s.id === id) ? id : null;
  }
  assign(tab, id) {
    this.win.SessionStore.setCustomTabValue(tab, KEY, id);
  }
  special(tab) {
    return tab.pinned || tab === this.win.FirefoxViewHandler?.tab;
  }
  adopt(tab) {
    if (!this.spaceOf(tab)) {
      this.assign(tab, this.space);
    }
    this.count();
  }
  /* Вкладка восстановлена: место в пространстве она помнит сама. */
  settle(tab) {
    this.adopt(tab);
    if (this.special(tab) || tab.selected) {
      return;
    }
    if (this.spaceOf(tab) === this.space) {
      this.win.gBrowser.showTab(tab);
    } else {
      this.win.gBrowser.hideTab(tab);
    }
  }
  selected(tab) {
    if (this.moving || this.special(tab)) {
      return;
    }
    const id = this.spaceOf(tab) || this.space;
    if (id !== this.space) {
      this.go(id, tab);
    }
    this.last.set(id, tab);
  }

  go(id, want) {
    const { gBrowser } = this.win;
    const theme = Shell.spaces().find(s => s.id === id)?.theme;
    const changed = id !== this.space;
    if (changed && !this.special(gBrowser.selectedTab) && this.spaceOf(gBrowser.selectedTab) === this.space) {
      this.last.set(this.space, gBrowser.selectedTab);
    }
    this.space = id;
    this.moving = true;
    try {
      const mine = gBrowser.tabs.filter(t => !this.special(t) && !t.closing && this.spaceOf(t) === id);
      const old = this.last.get(id);
      const target = want || (gBrowser.selectedTab.pinned && !changed ? gBrowser.selectedTab : mine.includes(old) ? old : mine.at(-1)) || gBrowser.addTrustedTab(Shell.astra.newtab);
      mine.forEach(t => gBrowser.showTab(t));
      gBrowser.selectedTab = target;
      this.last.set(id, target);
      for (const tab of gBrowser.tabs) {
        if (!this.special(tab) && this.spaceOf(tab) !== id) {
          gBrowser.hideTab(tab);
        }
      }
    } finally {
      this.moving = false;
    }
    this.win.SessionStore.setCustomWindowValue(this.win, KEY, id);
    this.drawSpaces();
    if (changed && theme && theme !== Shell.theme.id) {
      Shell.pick(theme).catch(console.error);
    }
  }

  drawSpaces() {
    if (!this.useSpaces) {
      return;
    }
    const spaces = Shell.spaces();
    if (!spaces.some(s => s.id === this.space)) {
      this.go(spaces[0].id);
      return;
    }
    const pill = s => {
      const here = s.id === this.space;
      const b = this.el("button", { className: "space", title: `${s.name}. Правая кнопка: настроить`, "aria-pressed": String(here), style: `--c:${s.color};--o:${on(s.color)}`, onclick: () => !here && this.go(s.id), oncontextmenu: e => this.spaceMenu(e, s) },
        this.el("i", { textContent: [...s.name][0].toUpperCase() }), this.el("span", { textContent: s.name }), this.el("small"));
      b.dataset.id = s.id;
      return b;
    };
    this.list.replaceChildren(...spaces.map(pill), this.el("button", { className: "add", title: "Новое пространство", "aria-label": "Новое пространство", onclick: () => this.addSpace() }));
    this.count();
  }

  count() {
    const n = {};
    for (const tab of this.win.gBrowser.tabs) {
      if (!this.special(tab) && !tab.closing) {
        const id = this.spaceOf(tab);
        n[id] = (n[id] || 0) + 1;
      }
    }
    for (const b of this.list.querySelectorAll(".space")) {
      b.lastChild.textContent = n[b.dataset.id] || "";
    }
  }

  ask(title, value = "") {
    const out = { value };
    return Services.prompt.prompt(this.win, title, "Название", out, null, {}) ? out.value.trim().slice(0, 24) : "";
  }
  addSpace() {
    const name = this.ask("Новое пространство");
    if (!name) {
      return;
    }
    const list = Shell.spaces();
    const id = `s${Date.now()}`;
    Shell.saveSpaces([...list, { id, name, color: COLORS[list.length % COLORS.length] }]);
    this.go(id);
  }

  spaceMenu(event, space) {
    event.preventDefault();
    const change = patch => Shell.saveSpaces(Shell.spaces().map(s => (s.id === space.id ? { ...s, ...patch } : s)));
    const items = [
      ["Переименовать…", () => { const name = this.ask("Переименовать", space.name); if (name) { change({ name }); } }],
      ["Другой цвет", () => change({ color: COLORS[(COLORS.indexOf(space.color) + 1) % COLORS.length] })],
      space.theme ? ["Не менять тему", () => change({ theme: undefined })] : [`Всегда включать тему «${Shell.theme.name}»`, () => change({ theme: Shell.theme.id })],
    ];
    if (Shell.spaces().length > 1) {
      items.push(["Удалить пространство", () => {
        // Вкладки не закрываем: они переезжают в первое из оставшихся.
        const rest = Shell.spaces().filter(s => s.id !== space.id);
        for (const w of Shell.windows.values()) {
          for (const tab of w.win.gBrowser.tabs) {
            if (w.spaceOf(tab) === space.id) {
              w.assign(tab, rest[0].id);
            }
          }
        }
        Shell.saveSpaces(rest);
        for (const w of Shell.windows.values()) {
          w.go(w.space === space.id ? rest[0].id : w.space);
        }
      }]);
    }
    const popup = this.doc.createXULElement("menupopup");
    for (const [label, run] of items) {
      const item = this.doc.createXULElement("menuitem");
      item.setAttribute("label", label);
      item.addEventListener("command", run);
      popup.append(item);
    }
    popup.addEventListener("popuphidden", () => popup.remove());
    this.doc.getElementById("mainPopupSet").append(popup);
    popup.openPopupAtScreen(event.screenX, event.screenY, true);
  }

  // ---------- память ----------
  showMemory(bytes) {
    const mb = Math.round(bytes / 2 ** 20);
    const limit = Shell.limit();
    this.mem.textContent = mb >= 1000 ? `${(mb / 1024).toFixed(1).replace(".", ",")} ГБ` : `${mb} МБ`;
    this.mem.style.setProperty("--p", `${limit ? Math.min(100, (mb / limit) * 100) : 0}%`);
  }
  async sleep() {
    this.mem.textContent = "…";
    const n = await Shell.guard(true);
    this.mem.title = n ? `Усыплено вкладок: ${n}` : "Лишних вкладок нет";
  }

  // ---------- команды: общие для меню и пульта ----------
  commands() {
    const { win } = this;
    const page = url => () => win.switchToTabHavingURI(url, true, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    const hub = part => page(`${Shell.astra.base}ui/hub.html#${part}`);
    const cmd = id => () => this.doc.getElementById(id).doCommand();
    const tool = name => () => Shell.astra.openTool(win, name);
    const list = [
      ["Новая вкладка", "Ctrl+T", cmd("cmd_newNavigatorTab"), "main"],
      ["Новое окно", "Ctrl+N", cmd("cmd_newNavigator"), "main"],
      ["Приватное окно", "Ctrl+Shift+P", () => win.OpenBrowserWindow({ private: true }), "main"],
      ["Анонимное окно через Tor", "", () => Shell.astra.openAnon(), "main"],
      ["Темы", "", hub("themes"), "look"],
      ["Живые обои", "", hub("walls"), "look"],
      ["Мастерская тем", "", hub("studio"), "look"],
      ["Настроить кнопки", "", tool("customize"), "look"],
      ["ИИ-помощник", "", tool("ai"), "tools"],
      ["Инструменты «Астры»", "", tool("panel"), "tools"],
      ["Переводчик", "", tool("translate"), "tools"],
      ["Снимок страницы", "Ctrl+Shift+S", () => Services.obs.notifyObservers(win, "menuitem-screenshot", "QuickActions"), "tools"],
      ["Найти на странице", "Ctrl+F", cmd("cmd_find"), "tools"],
      ["Печать", "Ctrl+P", cmd("cmd_print"), "tools"],
      ["Закладки", "Ctrl+Shift+O", () => win.PlacesCommandHook.showPlacesOrganizer("AllBookmarks"), "data"],
      ["История", "Ctrl+Shift+H", () => win.PlacesCommandHook.showPlacesOrganizer("History"), "data"],
      ["Загрузки", "Ctrl+Shift+Y", () => win.DownloadsPanel.showDownloadsHistory(), "data"],
      ["Пароли", "", page("about:logins"), "data"],
      ["Расширения", "Ctrl+Shift+A", tool("addons"), "data"],
      ["Настройки «Астры»", "", hub("settings"), "end"],
      ["Все настройки", "", tool("settings"), "end"],
      ["Усыпить лишние вкладки", "", () => this.sleep(), ""],
      ["На весь экран", "F11", cmd("View:FullScreen"), ""],
      ["О браузере", "", () => win.openAboutDialog(), "end"],
      ["Выход", "Ctrl+Shift+Q", cmd("cmd_quitApplication"), "end"],
    ];
    return list.filter(x => !Shell.astra.anon || !["Анонимное окно через Tor", "ИИ-помощник", "Темы", "Живые обои", "Мастерская тем"].includes(x[0]));
  }

  menu() {
    this.panel?.remove();
    const panel = (this.panel = this.doc.createXULElement("panel"));
    panel.id = "astra-menu";
    panel.setAttribute("type", "arrow");
    panel.setAttribute("noautofocus", "false");
    const run = fn => () => {
      panel.hidePopup();
      fn();
    };
    const all = this.commands();
    const group = (key, title) => this.el("section", {}, ...(title ? [this.el("h2", { textContent: title })] : []),
      ...all.filter(c => c[3] === key).map(([label, keys, fn]) => this.el("button", { onclick: run(fn) }, label, this.el("kbd", { textContent: keys }))));
    const zoom = this.el("div", { className: "zoom" }, this.el("span", { textContent: "Масштаб" }),
      ...[["−", "cmd_fullZoomReduce", "Мельче"], ["100%", "cmd_fullZoomReset", "Обычный"], ["+", "cmd_fullZoomEnlarge", "Крупнее"]].map(([text, id, name]) => this.el("button", { textContent: text, title: name, onclick: () => this.doc.getElementById(id).doCommand() })));
    const dots = this.el("div", { className: "dots", role: "group", "aria-label": "Быстрый выбор темы" }, ...Shell.themes.slice(0, 14).map(t =>
      this.el("button", { title: t.name, "aria-label": t.name, "aria-pressed": String(t.id === Shell.theme.id), style: `background:linear-gradient(135deg,${t.c[1]} 50%,${t.c[3]} 50%)`, onclick: e => {
        Shell.pick(t.id).catch(console.error);
        for (const b of dots.children) {
          b.setAttribute("aria-pressed", String(b === e.currentTarget));
        }
      } })));
    const body = this.el("div", { className: "body" },
      this.el("div", {}, group("main"), zoom, group("end")),
      this.el("div", {}, ...(Shell.astra.anon ? [] : [this.el("h2", { textContent: "Оформление" }), dots]), group("look"), group("data", "Моё")),
      this.el("div", {}, group("tools", "Инструменты")));
    panel.append(body);
    panel.addEventListener("popuphidden", e => e.target === panel && panel.remove());
    this.doc.getElementById("mainPopupSet").append(panel);
    panel.openPopup(this.star, "bottomleft topleft", 0, 0);
  }

  // ---------- пульт ----------
  palette() {
    if (this.box) {
      this.box.hidePopover();
      return;
    }
    const { win } = this;
    const { gBrowser } = win;
    const input = this.el("input", { type: "text", placeholder: "Вкладка, команда, тема или поиск", "aria-label": "Пульт", spellcheck: false });
    const out = this.el("div", { className: "out", role: "listbox" });
    const box = (this.box = this.el("div", { id: "astra-palette", popover: "auto" }, input, out));
    let rows = [], at = 0, turn = 0;
    const open = url => gBrowser.selectedTab = gBrowser.addTrustedTab(url);
    const base = [
      ...gBrowser.tabs.filter(t => !t.selected && !t.closing && (t.pinned || this.useSpaces || !t.hidden)).sort((a, b) => b.lastAccessed - a.lastAccessed)
        .map(t => ({ kind: "Вкладка", text: t.label, icon: gBrowser.getIcon(t), run: () => { gBrowser.selectedTab = t; } })),
      ...(this.useSpaces ? Shell.spaces().filter(s => s.id !== this.space).map(s => ({ kind: "Пространство", text: s.name, color: s.color, run: () => this.go(s.id) })) : []),
      ...this.commands().map(([text, keys, run]) => ({ kind: keys || "Команда", text, run })),
      ...(Shell.astra.anon ? [] : Shell.themes.map(t => ({ kind: "Тема", text: t.name, color: t.c[3], run: () => Shell.pick(t.id) }))),
    ];
    const mark = () => [...out.children].forEach((n, i) => {
      n.setAttribute("aria-selected", String(i === at));
      if (i === at) {
        n.scrollIntoView({ block: "nearest" });
      }
    });
    const fire = i => {
      const row = rows[i];
      box.hidePopover();
      Promise.resolve().then(() => row?.run()).catch(console.error);
    };
    const draw = () => {
      out.replaceChildren(...rows.map((r, i) => this.el("button", { role: "option", tabIndex: -1, onclick: () => fire(i), onmousemove: () => { if (at !== i) { at = i; mark(); } } },
        r.icon ? this.el("img", { src: r.icon, alt: "" }) : this.el("i", { style: r.color ? `background:${r.color}` : "" }), this.el("span", { textContent: r.text }), this.el("small", { textContent: r.kind }))));
      mark();
    };
    const search = async () => {
      const mine = ++turn;
      const text = input.value.trim();
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      // Сначала совпадения с начала названия, потом внутри, потом по виду («тема», «вкладка»).
      const rank = r => {
        const name = r.text.toLowerCase();
        return name.startsWith(words[0]) ? 0 : words.every(w => name.includes(w)) ? 1 : words.every(w => (w.length > 2 && r.kind.toLowerCase().startsWith(w)) || name.includes(w)) ? 2 : 3;
      };
      at = 0;
      rows = text ? base.map(r => [rank(r), r]).filter(x => x[0] < 3).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 8) : base.slice(0, 9);
      if (text) {
        rows.push({ kind: "Поиск", text, run: async () => {
          if (/^(https?:\/\/\S+|[^\s/@]+\.[a-zа-яё]{2,}([:/]\S*)?)$/i.test(text)) {
            open(/^https?:/i.test(text) ? text : `https://${text}`);
          } else {
            await lazy.SearchService.init();
            const engine = await lazy.SearchService.getDefault();
            open(engine.getSubmission(text).uri.spec);
          }
        } });
      }
      draw();
      if (text.length > 1 && !Shell.astra.anon) {
        const found = (await lazy.PlacesUtils.bookmarks.search(text)).filter(b => b.url).slice(0, 4);
        if (mine === turn && found.length) {
          rows.splice(-1, 0, ...found.map(b => ({ kind: "Закладка", text: b.title || b.url.href, run: () => open(b.url.href) })));
          draw();
        }
      }
    };
    input.addEventListener("input", () => search().catch(console.error));
    box.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        at = (at + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
        mark();
      } else if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        fire(at);
      }
      e.stopPropagation();
    });
    box.addEventListener("toggle", e => {
      if (e.newState === "closed") {
        box.remove();
        this.box = null;
      }
    });
    this.doc.body.append(box);
    box.showPopover();
    input.focus();
    search();
  }
}
