/* Ядро «Астры»: настройки, брендинг, режим экономии памяти, анонимное окно через Tor. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  AppConstants: "resource://gre/modules/AppConstants.sys.mjs",
  Shell: "resource://astra/modules/Shell.sys.mjs",
  SearchService: "moz-src:///toolkit/components/search/SearchService.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

const ADDON_ID = "core@astra.browser";
const ADDON_VERSION = "1.1.0"; // держать равной версии в addon/manifest.json
const ANON_MARK = "astra-anon";
const SITE = "https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228/releases/latest/download/";
const DEAD_PORT = 9; // пока Tor не готов, трафик упирается в закрытый порт, а не идёт напрямую

// Значения по умолчанию: всё можно поменять в настройках или about:config.
const DEFAULTS = {
  "browser.aboutwelcome.enabled": false,
  "browser.preonboarding.enabled": false,
  "browser.startup.homepage_override.mstone": "ignore",
  "startup.homepage_welcome_url": "",
  "general.useragent.compatMode.firefox": true, // сайты узнают движок и работают как в Firefox
  "browser.shell.checkDefaultBrowser": false,
  "browser.newtabpage.activity-stream.showSponsored": false,
  "browser.newtabpage.activity-stream.showSponsoredTopSites": false,
  "browser.newtabpage.activity-stream.feeds.section.topstories": false,
  "browser.urlbar.suggest.quicksuggest.sponsored": false,
  "browser.urlbar.quicksuggest.enabled": false,
  "browser.newtab.preload": false,
  "browser.discovery.enabled": false,
  "browser.preferences.moreFromMozilla": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "datareporting.healthreport.uploadEnabled": false,
  "datareporting.usage.uploadEnabled": false,
  "toolkit.telemetry.enabled": false,
  "toolkit.telemetry.unified": false,
  "app.shield.optoutstudies.enabled": false,
  "app.normandy.enabled": false,
  // Боковая панель слева, как в новом Firefox
  "sidebar.revamp": true,
  "sidebar.position_start": true,
  "sidebar.verticalTabs.dragToPinPromo.dismissed": true,
  "sidebar.main.tools": `${ADDON_ID},aichat,history,bookmarks,syncedtabs`,
  "sidebar.installed.extensions": ADDON_ID,
  "browser.ml.chat.enabled": true,
  "browser.ml.chat.sidebar": true,
  // Умеренная экономия, включённая всегда
  "browser.tabs.unloadOnLowMemory": true,
  "dom.ipc.processCount": 2,
  "dom.ipc.processCount.webIsolated": 1,
  "dom.ipc.processPrelaunch.enabled": false, // Firefox держит до трёх пустых процессов про запас
  "browser.sessionhistory.max_total_viewers": 1,
  "browser.cache.memory.capacity": 32768,
  "browser.pagethumbnails.capturing_disabled": true,
  "browser.tabs.hoverPreview.showThumbnails": false,
  "browser.newtabpage.activity-stream.feeds.system.topstories": false,
  "browser.newtabpage.activity-stream.system.showWeather": false,
  "browser.tabs.closeWindowWithLastTab": false, // иначе с последней вкладкой закрылись бы и другие пространства
  "sidebar.verticalTabs": true,
  "browser.toolbars.bookmarks.visibility": "never",
  "astra.memLimit": 1000,
  "astra.economy": false,
  "astra.tabs": "astra",
};

// Режим «Экономия памяти». Изоляция сайтов (Fission) намеренно НЕ отключается: это защита.
const ECONOMY = {
  "dom.ipc.processCount": 1,
  "dom.ipc.processCount.webIsolated": 1,
  "browser.sessionhistory.max_total_viewers": 0,
  "browser.cache.memory.capacity": 16384,
  "media.memory_cache_max_size": 2048,
  "image.mem.surfacecache.max_size_kb": 131072,
  "browser.ml.linkPreview.enabled": false,
  "browser.tabs.groups.smart.enabled": false,
};

// Анонимное окно: фиксируется (lockPref) и не может быть ослаблено сайтом или дополнением.
const ANON = {
  "network.proxy.type": 1,
  "network.proxy.socks": "127.0.0.1",
  "network.proxy.socks_port": DEAD_PORT,
  "network.proxy.socks_version": 5,
  "network.proxy.socks_remote_dns": true,
  "network.proxy.socks5_remote_dns": true,
  "network.proxy.http": "",
  "network.proxy.http_port": 0,
  "network.proxy.ssl": "",
  "network.proxy.ssl_port": 0,
  "network.proxy.no_proxies_on": "",
  "network.proxy.failover_direct": false,
  "network.proxy.allow_bypass": false,
  "network.proxy.allow_hijacking_localhost": true,
  "network.dns.disabled": true,
  "network.trr.mode": 5,
  "network.dns.disablePrefetch": true,
  "network.dns.disablePrefetchFromHTTPS": true,
  "network.predictor.enabled": false,
  "network.prefetch-next": false,
  "network.http.speculative-parallel-limit": 0,
  "browser.urlbar.speculativeConnect.enabled": false,
  "browser.places.speculativeConnect.enabled": false,
  "network.http.http3.enable": false,
  "network.webtransport.enabled": false,
  "network.captive-portal-service.enabled": false,
  "network.connectivity-service.enabled": false,
  "network.file.disable_unc_paths": true,
  "network.gio.supported-protocols": "",
  "network.http.referer.XOriginTrimmingPolicy": 2,
  "media.peerconnection.enabled": false,
  "media.gmp-manager.updateEnabled": false,
  "media.gmp-provider.enabled": false,
  "media.navigator.enabled": false,
  "geo.enabled": false,
  "webgl.disabled": true,
  "privacy.resistFingerprinting": true,
  "privacy.resistFingerprinting.letterboxing": true,
  "privacy.firstparty.isolate": true,
  "browser.privatebrowsing.autostart": true,
  "browser.cache.disk.enable": false,
  "browser.formfill.enable": false,
  "signon.rememberSignons": false,
  "dom.security.https_only_mode": true,
  "dom.push.enabled": false,
  "dom.push.connection.enabled": false,
  "browser.search.suggest.enabled": false,
  "browser.search.update": false,
  "browser.region.update.enabled": false,
  "browser.region.network.url": "",
  "browser.safebrowsing.malware.enabled": false,
  "browser.safebrowsing.phishing.enabled": false,
  "browser.safebrowsing.downloads.remote.enabled": false,
  "browser.ml.chat.enabled": false,
  "browser.ml.enable": false,
  "browser.ipProtection.enabled": false,
  "identity.fxaccounts.enabled": false,
  "app.update.auto": false,
  "app.update.background.enabled": false,
  "extensions.update.enabled": false,
  "extensions.systemAddon.update.enabled": false,
  "extensions.getAddons.cache.enabled": false,
  "services.settings.server": "data:,",
  "sidebar.main.tools": ADDON_ID,
};

function setPref(branch, name, value) {
  switch (typeof value) {
    case "boolean":
      return branch.setBoolPref(name, value);
    case "number":
      return branch.setIntPref(name, value);
    default:
      return branch.setStringPref(name, value);
  }
}

function lockPref(name, value) {
  if (Services.prefs.prefIsLocked(name)) {
    Services.prefs.unlockPref(name);
  }
  try {
    Services.prefs.clearUserPref(name);
    setPref(Services.prefs.getDefaultBranch(""), name, value);
  } finally {
    Services.prefs.lockPref(name);
  }
}

export const Astra = {
  dir: null,
  anon: false,
  tor: { state: "off", progress: 0, message: "" },
  _torProc: null,
  _torGen: 0,
  _listeners: new Set(),
  _sheet: null,

  init(dir) {
    this.dir = dir;
    const profile = Services.dirsvc.get("ProfD", Ci.nsIFile);
    const mark = profile.clone();
    mark.append(ANON_MARK);
    this.anon = mark.exists();

    const defaults = Services.prefs.getDefaultBranch("");
    for (const [name, value] of Object.entries(DEFAULTS)) {
      setPref(defaults, name, value);
    }
    if (this.anon) {
      // Сначала сеть, затем всё остальное.
      for (const [name, value] of Object.entries(ANON)) {
        lockPref(name, value);
      }
    }
    this._guard("branding", () => this._brand());
    this._guard("pages", () => this._pages());
    this._guard("shell", () => lazy.Shell.init(this));
    Services.obs.addObserver(this, "final-ui-startup");
    Services.obs.addObserver(this, "browser-delayed-startup-finished");
    Services.obs.addObserver(this, "quit-application");
  },

  _guard(what, fn) {
    try {
      return fn();
    } catch (ex) {
      console.error(`Астра: ${what}`, ex);
      return undefined;
    }
  },

  _brand() {
    const manifest = this.dir.clone();
    manifest.append("chrome.manifest");
    Components.manager.QueryInterface(Ci.nsIComponentRegistrar).autoRegister(manifest);
    L10nRegistry.getInstance().registerSources([
      new L10nFileSource("astra-brand", "app", ["ru", "en-US"], "resource://astra/l10n/{locale}/"),
    ]);
  },

  /* Стартовая страница и новая вкладка — страница нашего встроенного дополнения. */
  _pages() {
    const pref = "extensions.webextensions.uuids";
    let map = {};
    try {
      map = JSON.parse(Services.prefs.getStringPref(pref, "{}"));
    } catch (_) {}
    if (!map[ADDON_ID]) {
      map[ADDON_ID] = Services.uuid.generateUUID().toString().slice(1, -1);
      Services.prefs.setStringPref(pref, JSON.stringify(map));
    }
    this.base = `moz-extension://${map[ADDON_ID]}/`;
    this.newtab = `${this.base}ui/newtab.html`;
    Services.prefs.getDefaultBranch("").setStringPref("browser.startup.homepage", this.newtab);
  },

  observe(subject, topic) {
    if (topic === "final-ui-startup") {
      this._guard("newtab", () => {
        lazy.AboutNewTab.newTabURL = this.newtab;
      });
      this._guard("addon", () => this._installAddon());
      this._guard("tabs", () => this.setTabs(Services.prefs.getStringPref("astra.tabs")));
      if (this.anon) {
        this.startTor();
      }
    } else if (topic === "browser-delayed-startup-finished") {
      this._guard("shell window", () => lazy.Shell.attach(subject));
      this._guard("window icon", () => this._windowIcon(subject));
      this._showLauncher(subject).catch(ex => console.error("Астра: панель", ex));
      if (!this._searchDone) {
        this._searchDone = true;
        this._search().catch(ex => console.error("Астра: поиск", ex));
        this._checkUpdate(subject).catch(ex => console.error("Астра: обновление", ex));
      }
    } else if (topic === "quit-application") {
      this._torGen++;
      this._torProc?.kill(0);
    }
  },

  _installAddon() {
    let done = false;
    const base = "resource://astra/addon/";
    lazy.AddonManager.maybeInstallBuiltinAddon(ADDON_ID, ADDON_VERSION, base)
      .catch(ex => console.error("Астра: дополнение", ex))
      .finally(() => {
        done = true;
      });
    // Ждём, чтобы первая вкладка не открылась раньше, чем появится её страница.
    const deadline = Date.now() + 8000;
    Services.tm.spinEventLoopUntil("Astra: addon", () => done || Date.now() > deadline);
  },

  async _search() {
    // Один раз при первом запуске; дальше выбор пользователя не трогаем.
    if (Services.prefs.getBoolPref("astra.searchSet", false)) {
      return;
    }
    await lazy.SearchService.init();
    const wanted = this.anon ? "ddg" : "google";
    const engine =
      lazy.SearchService.getEngineById(wanted) ||
      lazy.SearchService.getEngineByName(this.anon ? "DuckDuckGo" : "Google");
    if (engine) {
      await lazy.SearchService.setDefault(engine, lazy.SearchService.CHANGE_REASON.USER);
      Services.prefs.setBoolPref("astra.searchSet", true);
    }
  },

  /* Раз в сутки смотрим на GitHub, нет ли новой сборки. Ничего не ставим сами, только показываем кнопку. */
  async _checkUpdate(win) {
    const own = this.dir.clone();
    own.append("version.json");
    const day = Math.floor(Date.now() / 86400000);
    if (this.anon || !own.exists() || Services.prefs.getIntPref("astra.updateDay", 0) === day) {
      return;
    }
    const { tag } = await IOUtils.readJSON(own.path);
    const reply = await fetch(`${SITE}latest.json`, { credentials: "omit", cache: "no-store" });
    if (!reply.ok) {
      return;
    }
    Services.prefs.setIntPref("astra.updateDay", day);
    const latest = (await reply.json()).tag;
    if (!latest || Services.vc.compare(latest.replace(/^v/, ""), tag.replace(/^v/, "")) <= 0 || win.closed) {
      return;
    }
    await win.gNotificationBox.appendNotification(
      "astra-update",
      { label: "Вышла новая версия «Астры» с обновлениями безопасности.", priority: win.gNotificationBox.PRIORITY_INFO_HIGH },
      [
        {
          label: "Скачать",
          accessKey: "С",
          callback: () => {
            win.openTrustedLinkIn(`${SITE}AstraSetup.exe`, "tab");
          },
        },
      ]
    );
  },

  /* При первом запуске показываем полоску инструментов слева; дальше решает пользователь. */
  async _showLauncher(win) {
    if (Services.prefs.getBoolPref("astra.launcherShown", false) || !win.toolbar.visible) {
      return;
    }
    await win.SidebarController.promiseInitialized;
    win.SidebarController._state.userLauncherVisible = true;
    Services.prefs.setBoolPref("astra.launcherShown", true);
  },

  _windowIcon(win) {
    if (lazy.AppConstants.platform !== "win") {
      return;
    }
    const tools = Cc["@mozilla.org/image/tools;1"].getService(Ci.imgITools);
    const load = async size => {
      const res = await fetch(`resource://astra/branding/icon${size}.png`);
      return tools.decodeImageFromArrayBuffer(await res.arrayBuffer(), "image/png");
    };
    Promise.all([load(16), load(32)])
      .then(([small, big]) => {
        Cc["@mozilla.org/windows-ui-utils;1"]
          .getService(Ci.nsIWindowsUIUtils)
          .setWindowIcon(win, small, big);
      })
      .catch(ex => console.error("Астра: значок", ex));
  },

  // ---------- состояние ----------
  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },

  /* Просьба из окна (меню, пульт) включить тему: её выполняет встроенное дополнение. */
  _picks: new Set(),
  onPick(fn) {
    this._picks.add(fn);
    return () => this._picks.delete(fn);
  },
  pickTheme(id) {
    for (const fn of this._picks) {
      fn(id);
    }
  },
  paint(theme) {
    lazy.Shell.paint(theme);
  },

  _emit() {
    const state = this.state();
    for (const fn of this._listeners) {
      this._guard("listener", () => fn(state));
    }
  },

  state() {
    return {
      anon: this.anon,
      economy: Services.prefs.getBoolPref("astra.economy", false),
      tabs: Services.prefs.getStringPref("astra.tabs", "astra"),
      vertical: Services.prefs.getBoolPref("sidebar.verticalTabs", false),
      left: Services.prefs.getBoolPref("sidebar.position_start", true),
      memLimit: Services.prefs.getIntPref("astra.memLimit", 1000),
      compact: Services.prefs.getIntPref("browser.uidensity", 0) === 1,
      bookmarksBar: Services.prefs.getStringPref("browser.toolbars.bookmarks.visibility", "newtab"),
      torInstalled: this._torBinary().exists(),
      tor: { ...this.tor },
      bridges: Services.prefs.getStringPref("astra.bridges", ""),
      engine: Services.appinfo.version,
    };
  },

  setUi(changes) {
    const p = Services.prefs;
    if ("tabs" in changes) {
      p.setStringPref("astra.tabs", changes.tabs);
      this.setTabs(changes.tabs);
    }
    if ("vertical" in changes) {
      p.setBoolPref("sidebar.verticalTabs", changes.vertical);
    }
    if ("left" in changes) {
      p.setBoolPref("sidebar.position_start", changes.left);
    }
    if ("memLimit" in changes) {
      p.setIntPref("astra.memLimit", changes.memLimit);
    }
    if ("compact" in changes) {
      p.setIntPref("browser.uidensity", changes.compact ? 1 : 0);
    }
    if ("bookmarksBar" in changes) {
      p.setStringPref("browser.toolbars.bookmarks.visibility", changes.bookmarksBar);
    }
    this._emit();
  },

  setTabs(style) {
    const sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
    if (this._sheet) {
      sss.unregisterSheet(this._sheet, sss.USER_SHEET);
      this._sheet = null;
    }
    if (["chrome", "square", "pill"].includes(style)) {
      this._sheet = Services.io.newURI(`resource://astra/css/tabs-${style}.css`);
      sss.loadAndRegisterSheet(this._sheet, sss.USER_SHEET);
    }
  },

  // ---------- память ----------
  setEconomy(on) {
    for (const [name, value] of Object.entries(ECONOMY)) {
      if (on) {
        setPref(Services.prefs, name, value);
      } else {
        Services.prefs.clearUserPref(name);
      }
    }
    Services.prefs.setBoolPref("astra.economy", on);
    this._emit();
    if (on) {
      this.trim();
    }
  },

  async memory() {
    const info = await ChromeUtils.requestProcInfo();
    const all = [info, ...info.children];
    return { bytes: all.reduce((sum, p) => sum + p.memory, 0), processes: all.length };
  },

  trim() {
    return new Promise(resolve => {
      Cc["@mozilla.org/memory-reporter-manager;1"]
        .getService(Ci.nsIMemoryReporterManager)
        .minimizeMemoryUsage(resolve);
    });
  },

  // ---------- анонимное окно ----------
  _torBinary() {
    const f = this.dir.clone();
    f.append("tor");
    f.append(lazy.AppConstants.platform === "win" ? "tor.exe" : "tor");
    return f;
  },

  openAnon() {
    if (this.anon) {
      throw new Error("Уже в анонимном режиме");
    }
    if (!this._torBinary().exists()) {
      throw new Error("Tor не установлен");
    }
    const profile = Services.dirsvc.get("ProfD", Ci.nsIFile);
    profile.append(ANON_MARK + "-profile");
    if (!profile.exists()) {
      profile.create(Ci.nsIFile.DIRECTORY_TYPE, 0o700);
    }
    // Режим привязан к профилю: открыть его без Tor невозможно, даже вручную.
    const mark = profile.clone();
    mark.append(ANON_MARK);
    if (!mark.exists()) {
      mark.create(Ci.nsIFile.NORMAL_FILE_TYPE, 0o600);
    }
    const args = ["-profile", profile.path];
    const proc = Cc["@mozilla.org/process/util;1"].createInstance(Ci.nsIProcess);
    proc.init(Services.dirsvc.get("XREExeF", Ci.nsIFile));
    proc.startHidden = false;
    proc.runwAsync(args, args.length);
  },

  setBridges(text) {
    if (!this.anon) {
      throw new Error("Мосты настраиваются в анонимном окне");
    }
    const lines = String(text)
      .split(/\r?\n/)
      .map(line => line.trim().replace(/^Bridge\s+/i, ""))
      .filter(Boolean);
    for (const line of lines) {
      // Только «[транспорт] адрес:порт …»: строка попадает в аргументы Tor.
      if (!/^(?:[a-z0-9_]+ )?(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:]+\]):\d{1,5}(?: [\x21-\x7e]+)*$/i.test(line)) {
        throw new Error(`Не похоже на мост: ${line.slice(0, 60)}`);
      }
    }
    Services.prefs.setStringPref("astra.bridges", lines.join("\n"));
    Services.prefs.savePrefFile(null);
    return this.startTor();
  },

  /* Готовые мосты, которые проект Tor кладёт в свой комплект. */
  async builtinBridges(kind) {
    const f = this.dir.clone();
    ["tor", "pluggable_transports", "pt_config.json"].forEach(part => f.append(part));
    const config = JSON.parse(await IOUtils.readUTF8(f.path));
    return (config.bridges?.[kind] || []).join("\n");
  },

  _setTor(state, progress, message) {
    this.tor = { state, progress, message };
    this._emit();
  },

  async startTor() {
    const gen = ++this._torGen;
    lockPref("network.proxy.socks_port", DEAD_PORT);
    this._setTor("starting", 0, "Запускаю Tor");
    try {
      if (this._torProc) {
        const old = this._torProc;
        this._torProc = null;
        await old.kill(1000);
      }
      const bin = this._torBinary();
      const home = bin.parent.path;
      const data = PathUtils.join(PathUtils.profileDir, "tor-data");
      await IOUtils.makeDirectory(data, { permissions: 0o700 });
      // Пути от общей папки: Tor делит часть строк по пробелам и плохо переносит кириллицу в имени пользователя.
      const [a, b] = [PathUtils.split(home), PathUtils.split(data)];
      let common = 0;
      while (common < a.length && a[common] === b[common]) {
        common++;
      }
      const root = common ? PathUtils.join(...a.slice(0, common)) : home;
      const sep = lazy.AppConstants.platform === "win" ? "\\" : "/";
      const homeRel = common ? a.slice(common).join(sep) : home;
      const dataRel = common ? b.slice(common).join(sep) : data;
      const rc = dataRel + sep + "torrc";
      const args = [
        "-f", rc, "--defaults-torrc", rc, "--ignore-missing-torrc",
        "--DataDirectory", dataRel,
        "--ClientOnly", "1",
        "--SocksPort", "auto IsolateDestAddr",
        "--Log", "notice stdout",
        "--__OwningControllerProcess", String(Services.appinfo.processID),
      ];
      const config = [];
      const bridges = Services.prefs.getStringPref("astra.bridges", "").split("\n").filter(Boolean);
      if (bridges.length) {
        config.push("UseBridges 1");
        const exe = lazy.AppConstants.platform === "win" ? "lyrebird.exe" : "lyrebird";
        if (await IOUtils.exists(PathUtils.join(home, "pluggable_transports", exe))) {
          const pt = [homeRel, "pluggable_transports", exe].join(sep);
          config.push(`ClientTransportPlugin meek_lite,obfs4,webtunnel exec ${pt}`);
          config.push(`ClientTransportPlugin snowflake exec ${pt}`);
        }
        config.push(...bridges.map(bridge => `Bridge ${bridge}`));
      }
      await IOUtils.writeUTF8(PathUtils.join(data, "torrc"), config.join("\n") + "\n");
      const proc = await lazy.Subprocess.call({
        command: bin.path,
        arguments: args,
        workdir: root,
        environmentAppend: true,
        environment: lazy.AppConstants.platform === "linux" ? { LD_LIBRARY_PATH: home } : {},
        stderr: "stdout",
      });
      if (gen !== this._torGen) {
        proc.kill(0);
        return;
      }
      this._torProc = proc;
      this._readTor(proc, gen);
    } catch (ex) {
      console.error(ex);
      if (gen === this._torGen) {
        this._setTor("error", 0, String(ex.message || ex));
      }
    }
  },

  async _readTor(proc, gen) {
    let buffer = "";
    let last = "";
    for (let chunk; (chunk = await proc.stdout.readString()); ) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (gen !== this._torGen) {
          continue;
        }
        const port = line.match(/Socks listener listening on port (\d+)/);
        if (port) {
          lockPref("network.proxy.socks_port", Number(port[1]));
        }
        const boot = line.match(/Bootstrapped (\d+)%[^:]*: (.*)/);
        if (boot) {
          const n = Number(boot[1]);
          this._setTor(n === 100 ? "ready" : "starting", n, boot[2].trim());
        }
        if (/\[(warn|err)\]/.test(line)) {
          last = line.replace(/^.*\[(warn|err)\]\s*/, "");
          if (this.tor.state !== "ready") {
            this._setTor(this.tor.state, this.tor.progress, last);
          }
        }
      }
    }
    if (gen === this._torGen) {
      lockPref("network.proxy.socks_port", DEAD_PORT);
      this._setTor("error", 0, last || "Tor завершился");
    }
  },

  /* «Новая личность»: закрыть вкладки, стереть данные, построить новые цепочки. */
  async newIdentity() {
    if (!this.anon) {
      return;
    }
    for (const win of Services.wm.getEnumerator("navigator:browser")) {
      const old = [...win.gBrowser.tabs];
      win.gBrowser.selectedTab = win.gBrowser.addTrustedTab(this.newtab);
      old.forEach(tab => win.gBrowser.removeTab(tab, { skipPermitUnload: true }));
      for (let n = win.SessionStore.getClosedTabCount(win); n > 0; n--) {
        win.SessionStore.forgetClosedTab(win, 0);
      }
    }
    const { CLEAR_COOKIES_AND_SITE_DATA, CLEAR_ALL_CACHES, CLEAR_AUTH_CACHE, CLEAR_AUTH_TOKENS } =
      Ci.nsIClearDataService;
    await new Promise(resolve =>
      Services.clearData.deleteData(
        CLEAR_COOKIES_AND_SITE_DATA | CLEAR_ALL_CACHES | CLEAR_AUTH_CACHE | CLEAR_AUTH_TOKENS,
        { onDataDeleted: resolve }
      )
    );
    await this.startTor();
  },

  // ---------- открыть штатные инструменты ----------
  openTool(win, tool) {
    switch (tool) {
      case "ai":
        return win.SidebarController.show("viewGenaiChatSidebar");
      case "panel":
        return win.SidebarController.show("core_astra_browser-sidebar-action");
      case "translate":
        return win.gBrowser.selectedTab = win.gBrowser.addTrustedTab("about:translations");
      case "addons":
        return win.BrowserAddonUI.openAddonsMgr("addons://list/extension");
      case "settings":
        return win.openPreferences();
      case "customize":
        return win.gCustomizeMode.enter();
    }
    throw new Error("Неизвестный инструмент");
  },
};
