#!/usr/bin/env python3
"""Собирает «Астру» для Windows: движок Firefox без марок Mozilla + всё из astra-browser/core.

  python3 pack.py            скачать движок и Tor, собрать папку dist/ и AstraSetup.exe
  python3 pack.py --version  напечатать номер сборки

Нужны: 7z, go (для значков), makensis.
"""
import hashlib, json, pathlib, re, shutil, struct, subprocess, sys, tarfile, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import omni

HERE = pathlib.Path(__file__).resolve().parent
CORE = HERE.parent / "astra-browser" / "core"
WORK, DIST = HERE / "work", HERE / "dist"
BRAND = CORE / "astra" / "branding"
ASTRA = "2.0"
REPO = "https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228"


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


def patch_browser(files):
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
    files["chrome/browser/content/browser/aboutDialog.css"] += \
        b"\n#contributeDesc,#contributeDescReferrals,#communityDesc,#submit-feedback,#currentChannelText,#aboutDialogHelpLink{display:none!important}\n"
    marks = "chrome/browser/content/browser/default-bookmarks.html"
    files[marks] = re.sub(rb"<dl>.*</dl>", b"<dl><p></p></dl>", files[marks], flags=re.S)
    swap(files, "defaults/preferences/firefox-branding.js",
         (r'"https://www\.(mozilla\.org|firefox\.com)/[^"]*"', f'"{REPO}/releases"'), (r'"about:welcome"', '""'))


def patch_engine(files):
    off = ("MOZ_UPDATER", "MOZ_DATA_REPORTING", "MOZ_CRASHREPORTER", "MOZ_NORMANDY", "MOZ_MAINTENANCE_SERVICE", "MOZ_UPDATE_AGENT", "MOZ_OFFICIAL_BRANDING", "HAVE_SHELL_SERVICE")
    swap(files, "modules/AppConstants.sys.mjs",
         *((rf"\b{name}: true,", f"{name}: false,") for name in off),
         (r'MOZ_APP_BASENAME: "Firefox"', 'MOZ_APP_BASENAME: "Astra"'),
         (r'MOZ_APP_DISPLAYNAME_DO_NOT_USE: "Firefox"', 'MOZ_APP_DISPLAYNAME_DO_NOT_USE: "Astra"'))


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


def patch_exe(source, target, icons=()):
    data = unsign(bytearray(source.read_bytes()))
    if target.name == "astra.exe":
        # Имя программы решает, где лежат данные: %APPDATA%\Astra вместо %APPDATA%\Mozilla.
        for old, new in ((b"\0Mozilla\0", b"\0Astra\0\0\0"), (b"\0Firefox\0", b"\0Astra\0\0\0"), (b"\0firefox\0", b"\0astra\0\0\0")):
            assert data.count(old) == 1, old
            data = data.replace(old, new)
    # Описание файла (его показывают свойства и диспетчер задач): та же длина, хвост — нули.
    start = data.index("VS_VERSION_INFO".encode("utf-16-le"))
    end = start + struct.unpack_from("<H", data, start - 6)[0]
    info = bytes(data[start:end])
    for old, new in (("Mozilla Corporation", "Astra"), ("Firefox", "Астра"), (source.name, target.name),
                     ("Firefox is a Trademark of The Mozilla Foundation.", ""),
                     ("©Firefox and Mozilla Developers; available under the MPL 2 license.", "Based on Mozilla code, MPL 2 license")):
        zero = "\0"
        info = info.replace(f"{zero}{old}{zero}".encode("utf-16-le"), f"{zero}{new.ljust(len(old), zero)}{zero}".encode("utf-16-le"))
    assert "Firefox".encode("utf-16-le") not in info
    data[start:end] = info
    source.unlink()
    target.write_bytes(data)
    if icons:
        shutil.copy(BRAND / "astra.ico", WORK / "astra.ico")
        (WORK / "winres.json").write_text(json.dumps({"RT_GROUP_ICON": {i: {"0409": "astra.ico"} for i in icons}}))
        subprocess.run(["go", "run", "github.com/tc-hib/go-winres@v0.3.3", "patch", "--no-backup", "--in", str(WORK / "winres.json"), str(target)], check=True, cwd=WORK)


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
                 "precomplete", "removed-files", "desktop-launcher", "uninstall", "installation_dir_layout", "InstallationDirLayout.dll"):
        path = DIST / item
        shutil.rmtree(path) if path.is_dir() else path.unlink(missing_ok=True)

    for jar, patch in (("omni.ja", patch_engine), ("browser/omni.ja", patch_browser)):
        files = omni.read(DIST / jar)
        patch(files)
        patch_text(files)
        omni.write(DIST / jar, files)

    patch_exe(DIST / "firefox.exe", DIST / "astra.exe", ["#1", "#2", "#3", "#4", "#5", "#6", "#32512"])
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

    subprocess.run(["makensis", "-V2", f"-DVERSION={ASTRA}", f"-DENGINE={version}", "installer.nsi"], check=True, cwd=HERE)
    print("Готово:", tag, (HERE / "AstraSetup.exe").stat().st_size >> 20, "МБ")


main()
