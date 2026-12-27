"""Сайт берёт темы, обои, шрифты и значок из самого браузера. Запускать после их изменения: python3 docs/build.py"""
import pathlib, shutil

DOCS = pathlib.Path(__file__).parent
CORE = DOCS.parent / "astra-browser/core/astra"
for name in ("data.js", "common.js"):
    shutil.copy(CORE / "addon/ui" / name, DOCS / name)
for font in (CORE / "addon/fonts").iterdir():
    shutil.copy(font, DOCS / "fonts" / font.name)
shutil.copy(CORE / "branding/astra.svg", DOCS / "astra.svg")
