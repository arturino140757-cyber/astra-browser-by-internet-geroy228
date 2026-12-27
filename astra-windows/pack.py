#!/usr/bin/env python3
"""Собирает «Астру» для Windows: движок Firefox без марок Mozilla + всё из astra-browser/core.

  python3 pack.py            скачать движок и Tor, собрать папку dist/ и AstraSetup.exe
  python3 pack.py --version  напечатать номер сборки

Нужны: 7z и makensis.
"""
import hashlib, json, pathlib, re, shutil, struct, subprocess, sys, tarfile, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import omni, peres

HERE = pathlib.Path(__file__).resolve().parent
CORE = HERE.parent / "astra-browser" / "core"
WORK, DIST = HERE / "work", HERE / "dist"
BRAND = CORE / "astra" / "branding"
ASTRA = "2.0"
AUTHOR = "internet-geroy228"
REPO = "https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228"

ASTRA_SET_DEFAULT = """    if (AppConstants.platform == "win") {
      const handler = Cc["@mozilla.org/uriloader/external-protocol-service;1"]
        .getService(Ci.nsIExternalProtocolService)
        .getProtocolHandlerInfo("ms-settings");
      handler.preferredAction = Ci.nsIHandlerInfo.useSystemDefault;
      handler.launchWithURI(Services.io.newURI("ms-settings:defaultapps?registeredAppUser=Astra"));
      return;
    }
"""
ASTRA_IS_DEFAULT = r"""
function astraIsDefault() {
  try {
    const key = Cc["@mozilla.org/windows-registry-key;1"].createInstance(Ci.nsIWindowsRegKey);
    key.open(
      Ci.nsIWindowsRegKey.ROOT_KEY_CURRENT_USER,
      "Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice",
      Ci.nsIWindowsRegKey.ACCESS_READ
    );
    const id = key.readStringValue("ProgId");
    key.close();
    return id == "AstraHTML";
  } catch (_) {
    return false;
  }
}
"""


def get(url):
    return urllib.request.urlopen(url, timeout=300)


def fetch(url, sums, name):
    """Скачивает файл и сверяет SHA-256 со списком с того же официального сайта."""
    listing = get(sums).read().decode()
    want = next(l.split()[0] for l in listing.splitlines() if l.split(None, 1)[1:] and l.split(None, 1)[1].lstrip("*") == name)
    to = WORK / name.rsplit("/", 1)[-1].replace(" ", "_")
    if not to.exists() or hashlib.sha256(to.read_bytes()).hexdigest() != want:
        with get(url) as r, open(to, "wb") as f:
            shutil.copyfileobj(r, f)
    if hashlib.sha256(to.read_bytes()).hexdigest() != want:
        to.unlink()
        sys.exit(f"Контрольная сумма не совпала: {name}")
    return to


def engine_version():
    # Официальная ссылка «последняя версия» перенаправляет на адрес с номером.
    ask = urllib.request.Request("https://download.mozilla.org/?product=firefox-latest-ssl&os=win64&lang=ru", method="HEAD")
    return re.search(r"/releases/([\d.]+)/", urllib.request.urlopen(ask, timeout=60).url)[1]


def swap(files, name, *pairs):
    """Замена в файле движка. Если Mozilla изменила это место, сборка останавливается, а не портит браузер молча."""
    text = files[name].decode()
    for old, new in pairs:
        new_text, n = re.subn(old, lambda m: new, text)
        if not n:
            sys.exit(f"{name}: не найдено «{old}»")
        text = new_text
    files[name] = text.encode()


def patch_text(files):
    """Слово Firefox в сообщениях русского и английского интерфейса."""
    skip = re.compile(r"Firefox (Color|Alpenglow|для Android|for Android|Nightly)|https?://\S*|-brand|trademark", re.I)
    for name, data in files.items():
        if name.endswith("appstrings.properties"):
            word = "Браузер" if "chrome/ru/" in name else "Astra"
            text = re.sub(r"(?<=[ =])Firefox(?= )", lambda m: word if m.string[m.start() - 2:m.start()] in ("= ", ". ") or m.string[m.start() - 1] == "=" else word.lower() if word == "Браузер" else word, data.decode())
            files[name] = text.encode()
        elif name.endswith(("aboutAddons.ftl", "aboutDialog.ftl")):
            word = "Астра" if "/ru/" in name else "Astra"
            files[name] = "\n".join(l if skip.search(l) else re.sub(r"(?<![\w-])Firefox(?![\w-])", word, l) for l in data.decode().split("\n")).encode()


def patch_art(files):
    """Лисёнок и огонёк — фирменные знаки Mozilla. Вместо них звезда «Астры»."""
    fox = re.compile(r"(^|[-_])(fox|foxy|kit|firefox|flame)([-_.]|$)")
    mono = (CORE / "astra/addon/ui/icon-mono.svg").read_bytes()
    for name, data in files.items():
        file = name.rsplit("/", 1)[-1]
        if "/devtools/" in name or not fox.search(file):
            continue
        if file.endswith(".svg"):
            files[name] = mono if b"context-fill" in data and len(data) < 4000 else (BRAND / "astra.svg").read_bytes()
        elif file.endswith((".png", ".gif", ".webp")):
            files[name] = (BRAND / "icon128.png").read_bytes()


def patch_browser(files):
    patch_art(files)
    # Домашняя страница «Астры» — часть браузера, в настройках она без слова «Расширение».
    for lang, word in (("ru", "Расширение"), ("en-US", "Extension")):
        swap(files, f"localization/{lang}/browser/preferences/preferences.ftl", (word + r" \(\{ \$extension \}\)", "{ $extension }"))
    b = "chrome/browser/content/branding/"
    images = {"icon16.png": "icon16.png", "icon32.png": "icon32.png", "icon48.png": "icon48.png", "icon64.png": "icon64.png", "icon128.png": "icon128.png",
              "about.png": "icon256.png", "about-logo.png": "icon256.png", "about-logo@2x.png": "icon256.png", "about-logo-private.png": "icon256.png", "about-logo-private@2x.png": "icon256.png",
              "about-logo.svg": "astra.svg", "about-wordmark.svg": "wordmark.svg", "firefox-wordmark.svg": "wordmark.svg", "document.ico": "astra.ico", "document_pdf.svg": "astra.svg"}
    for name, ours in images.items():
        assert b + name in files, name
        files[b + name] = (BRAND / ours).read_bytes()
    for lang in ("ru", "en-US"):
        files[f"localization/{lang}/branding/brand.ftl"] = (CORE / "astra/l10n" / lang / "branding/brand.ftl").read_bytes()
    files["chrome/ru/locale/branding/brand.properties"] = (BRAND / "brand.properties").read_bytes()

    # Наши страницы — часть браузера, поэтому в адресной строке они выглядят как встроенные.
    ours = 'WebExtensionPolicy.getByURI(uri)?.id == "core@astra.browser"'
    swap(files, "chrome/browser/content/browser/browser-siteIdentity.js",
         (r"this\._pageExtensionPolicy = WebExtensionPolicy\.getByURI\(uri\);",
          "this._pageExtensionPolicy = WebExtensionPolicy.getByURI(uri);\n"
          '    if (this._pageExtensionPolicy?.id == "core@astra.browser") {\n'
          "      this._pageExtensionPolicy = null;\n      this._isSecureInternalUI = true;\n    }"))
    swap(files, "chrome/browser/content/browser/browser.js",
         (r"return gInitialPages\.includes\(nonQuery\) \|\| nonQuery == BROWSER_NEW_TAB_URL;",
          'return gInitialPages.includes(nonQuery) || nonQuery == BROWSER_NEW_TAB_URL ||\n    WebExtensionPolicy.getByURI(url)?.id == "core@astra.browser";'))
    swap(files, "chrome/browser/content/browser/aboutDialog.xhtml",
         (r'(?=<description class="text-blurb" id="communityDesc")', f'<description class="text-blurb" id="astraAuthor">Автор браузера: {AUTHOR}</description>\n          '),
         (r'<label is="text-link" class="bottom-link" href="https://www\.mozilla\.org/[^>]*/>\s*', ""))
    files["chrome/browser/content/browser/aboutDialog.css"] += \
        b"\n#contributeDesc,#contributeDescReferrals,#communityDesc,#submit-feedback,#currentChannelText,#aboutDialogHelpLink{display:none!important}\n"
    marks = "chrome/browser/content/browser/default-bookmarks.html"
    files[marks] = re.sub(rb"<dl>.*</dl>", b"<dl><p></p></dl>", files[marks], flags=re.S)
    swap(files, "defaults/preferences/firefox-branding.js",
         (r'"https://www\.(mozilla\.org|firefox\.com)/[^"]*"', f'"{REPO}/releases"'), (r'"about:welcome"', '""'))


def patch_engine(files):
    patch_art(files)
    for lang, old, new in (("ru", r"(?<=омашн)(\w+ страниц\w+) Firefox", None), ("en-US", "Firefox Home", "Standard Home")):
        name = f"localization/{lang}/toolkit/branding/brandings.ftl"
        text, n = re.subn(old, new or r"\1", files[name].decode())
        assert n, name
        files[name] = text.encode()
    off = ("MOZ_UPDATER", "MOZ_DATA_REPORTING", "MOZ_CRASHREPORTER", "MOZ_NORMANDY", "MOZ_MAINTENANCE_SERVICE", "MOZ_UPDATE_AGENT", "MOZ_OFFICIAL_BRANDING")
    swap(files, "modules/AppConstants.sys.mjs",
         *((rf"\b{name}: true,", f"{name}: false,") for name in off),
         (r'MOZ_APP_BASENAME: "Firefox"', 'MOZ_APP_BASENAME: "Astra"'),
         (r'MOZ_APP_DISPLAYNAME_DO_NOT_USE: "Firefox"', 'MOZ_APP_DISPLAYNAME_DO_NOT_USE: "Astra"'))
    # «Сделать браузером по умолчанию» открывает параметры Windows на странице «Астры» (её записал установщик).
    shell = "moz-src/browser/components/shell/ShellService.sys.mjs"
    swap(files, shell,
         (r"return this\.shellService\.isDefaultBrowser(Async)?\(forAllTypes\);", "return astraIsDefault();"),
         (r"(?<=_attemptedSetDefaultThisSession = true;\n)(?=\s+// On Windows, our best chance)", ASTRA_SET_DEFAULT))
    files[shell] += ASTRA_IS_DEFAULT.encode()


def unsign(data):
    """Убирает подпись Mozilla: файл изменён, она больше не действует."""
    pe = struct.unpack_from("<I", data, 60)[0]
    entry = pe + 24 + 112 + 8 * 4
    offset, size = struct.unpack_from("<II", data, entry)
    if offset:
        assert offset + size >= len(data) - 8
        data[entry:entry + 8] = bytes(8)
        del data[offset:]
    return data


def patch_exe(source, target, version):
    data = unsign(bytearray(source.read_bytes()))
    # Имя программы решает, где лежат данные: %APPDATA%\Astra вместо %APPDATA%\Mozilla.
    for old, new in ((b"\0Mozilla\0", b"\0Astra\0\0\0"), (b"\0Firefox\0", b"\0Astra\0\0\0"), (b"\0firefox\0", b"\0astra\0\0\0")):
        assert data.count(old) == 1, old
        data = data.replace(old, new)
    items = {k: v for k, v in peres.read(data).items() if k[0] != peres.RT_VERSION}
    peres.set_icon(items, (BRAND / "astra.ico").read_bytes(), {1, 2, 3, 4, 5, 6, 32512})
    numbers = [int(n) for n in (version.split(".") + ["0", "0", "0"])[:4]]
    items[peres.RT_VERSION, 1, 0x0419] = peres.version_info(numbers, {
        "CompanyName": AUTHOR, "FileDescription": "Астра", "FileVersion": version, "InternalName": "astra", "OriginalFilename": target.name,
        "LegalCopyright": f"{AUTHOR}. Based on Mozilla code, MPL 2.0", "ProductName": "Астра", "ProductVersion": version})
    source.unlink()
    target.write_bytes(peres.write(data, items))


def main():
    version = engine_version()
    tag = f"v{ASTRA}-{version}"
    if "--version" in sys.argv:
        return print(tag)
    WORK.mkdir(exist_ok=True)
    shutil.rmtree(DIST, ignore_errors=True)
    shutil.rmtree(WORK / "core", ignore_errors=True)

    base = f"https://archive.mozilla.org/pub/firefox/releases/{version}/"
    name = f"win64/ru/Firefox Setup {version}.exe"
    setup = fetch(base + name.replace(" ", "%20"), base + "SHA256SUMS", name)
    subprocess.run(["7z", "x", "-y", "-bso0", f"-o{WORK}", str(setup), "core"], check=True)
    (WORK / "core").rename(DIST)

    # Обновление, отчёты и служебные программы Mozilla «Астре» не нужны.
    for item in ("updater.exe", "updater.ini", "update-settings.ini", "maintenanceservice.exe", "maintenanceservice_installer.exe", "default-browser-agent.exe",
                 "pingsender.exe", "crashreporter.exe", "private_browsing.exe", "private_browsing.VisualElementsManifest.xml", "firefox.exe.sig", 
                 "precomplete", "removed-files", "desktop-launcher", "browser/confused_fox.pdf", "browser/components/shell/assets/kit.gif", "uninstall", "installation_dir_layout", "InstallationDirLayout.dll"):
        path = DIST / item
        shutil.rmtree(path) if path.is_dir() else path.unlink(missing_ok=True)

    for jar, patch in (("omni.ja", patch_engine), ("browser/omni.ja", patch_browser)):
        files = omni.read(DIST / jar)
        patch(files)
        patch_text(files)
        omni.write(DIST / jar, files)

    patch_exe(DIST / "firefox.exe", DIST / "astra.exe", version)
    for size in (70, 150):
        for kind in ("VisualElements", "PrivateBrowsing"):
            shutil.copy(BRAND / "icon128.png", DIST / f"browser/VisualElements/{kind}_{size}.png")
    (DIST / "firefox.VisualElementsManifest.xml").rename(DIST / "astra.VisualElementsManifest.xml")
    ini = (DIST / "application.ini").read_text()
    ini = ini.replace("Vendor=Mozilla", "Vendor=Astra").replace("Name=Firefox", "Name=Astra").replace("RemotingName=firefox", "RemotingName=astra")
    ini = re.sub(r"\[(Crash Reporter|AppUpdate)\]\n(?:.+\n)*", "", ini)
    (DIST / "application.ini").write_text(ini)

    shutil.copytree(CORE, DIST, dirs_exist_ok=True)
    (DIST / "astra/version.json").write_text(json.dumps({"tag": tag}))

    tor = "https://dist.torproject.org/torbrowser/"
    versions = re.findall(r'href="(\d+(?:\.\d+)+)/"', get(tor).read().decode())
    v = max(versions, key=lambda x: [int(n) for n in x.split(".")])
    name = f"tor-expert-bundle-windows-x86_64-{v}.tar.gz"
    with tarfile.open(fetch(f"{tor}{v}/{name}", f"{tor}{v}/sha256sums-signed-build.txt", name)) as t:
        t.extractall(DIST / "astra", members=[m for m in t if m.name.startswith("tor/")], filter="data")

    subprocess.run(["makensis", "-V2", f"-DVERSION={ASTRA}", f"-DAUTHOR={AUTHOR}", f"-DENGINE={version}", "installer.nsi"], check=True, cwd=HERE)
    print("Готово:", tag, (HERE / "AstraSetup.exe").stat().st_size >> 20, "МБ")


main()
