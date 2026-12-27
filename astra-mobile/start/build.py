#!/usr/bin/env python3
"""Собирает start.html одним файлом из общих тем браузера и кладёт его в проект iOS."""
import base64, pathlib, re
here = pathlib.Path(__file__).parent; ui = here.parent.parent / "astra-browser/core/astra/addon"
fonts = "".join(f"@font-face{{font-family:{n};src:url(data:font/woff2;base64,{base64.b64encode((ui/'fonts'/f'{f}.woff2').read_bytes()).decode()});font-weight:200 900{r}}}\n"
  for n, b in (("Golos", "golos-text"), ("Unbounded", "unbounded")) for f, r in ((b + "-latin", ""), (b + "-cyrillic", ";unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116")))
data = (ui / "ui/data.js").read_text().split("const EXTRAS")[0]
calc = re.search(r"function calculate\(.*?\n}\n", (ui / "ui/panel.js").read_text(), re.S)[0]
html = (here / "page.html").read_text()
for mark, value in (("/*FONTS*/", fonts), ("/*DATA*/", data), ("/*APP*/", (here / "app.js").read_text().replace("/*CALC*/", calc))):
    assert mark in html; html = html.replace(mark, value)
for out in ("ios/Astra.swiftpm/Resources",):
    d = here.parent / out; d.mkdir(parents=True, exist_ok=True); (d / "start.html").write_text(html)
print(len(html))
