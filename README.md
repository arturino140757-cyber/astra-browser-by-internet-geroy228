# Астра

Автор: **internet-geroy228**

Самостоятельный браузер на движке Firefox (Gecko): своё окно с вкладками сбоку, пространства для разных дел, пульт команд (Ctrl+Пробел), лимит памяти, живые обои, бесплатные темы, боковая панель с ИИ и анонимное окно через Tor.

## Скачать для Windows

**[AstraSetup.exe](https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228/actions/runs/52164178315/artifacts/17998290352)** — для 64-битной Windows 10 и 11. Интернет при установке не нужен.

Файл без цифровой подписи, поэтому Windows может показать предупреждение: «Подробнее → Выполнить в любом случае».

## iPhone и iPad

`Astra.ipa` собирается во вкладке [Actions](https://github.com/arturino140757-cyber/astra-browser-by-internet-geroy228/actions): откройте последнюю удачную сборку и скачайте `Astra-ipa`. Файл без подписи, перед установкой его нужно подписать своим Apple ID через Sideloadly или AltStore. Движок там WebKit, а не Firefox, и Tor нет.

## Что где лежит

- `astra-browser` — сам браузер и установка на Linux
- `astra-windows` — сборка браузера и установщика: `python3 astra-windows/pack.py`
- `astra-mobile` — версия для iPhone и iPad

Проект не связан с Mozilla и Tor Project. Firefox — товарный знак Mozilla. Движок распространяется по лицензии [MPL 2.0](https://www.mozilla.org/MPL/2.0/), его исходный код: https://github.com/mozilla-firefox/firefox. Все изменения движка описаны в `astra-windows/pack.py`.
