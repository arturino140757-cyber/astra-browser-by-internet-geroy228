#!/usr/bin/env bash
# Установка «Астры» для Linux x86_64. Права root не нужны. Повторный запуск = обновление, профиль сохраняется.
# Необязательно: --firefox ФАЙЛ.tar.xz и --tor ФАЙЛ.tar.gz (уже скачанные архивы), --uninstall
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root="${XDG_DATA_HOME:-$HOME/.local/share}/astra"; app="$root/app"; profile="$root/profile"
desktop="${XDG_DATA_HOME:-$HOME/.local/share}/applications/astra.desktop"
firefox=""; tor=""
while [ $# -gt 0 ]; do case "$1" in
  --firefox) firefox=$(realpath "$2"); shift 2;;
  --tor) tor=$(realpath "$2"); shift 2;;
  --uninstall) rm -rf "$app"; rm -f "$desktop" "$HOME/.local/bin/astra"; echo "Астра удалена. Ваши данные остались в $profile"; exit 0;;
  *) echo "Неизвестный параметр: $1" >&2; exit 2;; esac; done
[ "$(uname -m)" = x86_64 ] || { echo "Нужен 64-битный процессор x86_64" >&2; exit 1; }
if [ -e "$app/firefox" ] && pgrep -f "^$app/firefox" >/dev/null; then echo "Сначала закройте Астру" >&2; exit 1; fi
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
get() { curl -fL --proto '=https' --retry 3 --progress-bar "$1" -o "$2"; }

if [ -z "$firefox" ]; then
  echo "Скачиваю Firefox с сайта Mozilla"
  url=$(curl -fsI --proto '=https' "https://download.mozilla.org/?product=firefox-latest-ssl&os=linux64&lang=ru" | tr -d '\r' | awk 'tolower($1)=="location:"{print $2}')
  version=$(sed -nE 's#.*/releases/([0-9.]+)/.*#\1#p' <<<"$url")
  [ -n "$version" ] || { echo "Не удалось узнать версию Firefox" >&2; exit 1; }
  firefox="$tmp/firefox.tar.xz"; name="firefox-$version.tar.xz"
  get "https://archive.mozilla.org/pub/firefox/releases/$version/linux-x86_64/ru/$name" "$firefox"
  sum=$(curl -fsS "https://archive.mozilla.org/pub/firefox/releases/$version/SHA256SUMS" | awk -v f="linux-x86_64/ru/$name" '$2==f{print $1}')
  echo "${sum:?нет контрольной суммы}  $firefox" | sha256sum -c --quiet
fi
mkdir "$tmp/ff"; tar -xf "$firefox" -C "$tmp/ff"
[ -x "$tmp/ff/firefox/firefox" ] || { echo "В архиве нет Firefox" >&2; exit 1; }

torok=1
if [ -z "$tor" ]; then
  echo "Скачиваю Tor"
  if version=$(curl -fsS -m 30 https://dist.torproject.org/torbrowser/ | grep -oE 'href="[0-9]+(\.[0-9]+)+/"' | tr -dc '0-9.\n' | sort -V | tail -1) && [ -n "$version" ]; then
    name="tor-expert-bundle-linux-x86_64-$version.tar.gz"; base="https://dist.torproject.org/torbrowser/$version"; tor="$tmp/tor.tar.gz"
    get "$base/$name" "$tor" && sum=$(curl -fsS "$base/sha256sums-signed-build.txt" | awk -v f="$name" '$2==f{print $1}') && echo "${sum:-нет}  $tor" | sha256sum -c --quiet || torok=0
  else torok=0; fi
fi
if [ $torok = 1 ]; then mkdir "$tmp/tor"; tar -xf "$tor" -C "$tmp/tor"; [ -f "$tmp/tor/tor/tor" ] || torok=0; fi

cp -r "$here/core/." "$tmp/ff/firefox/"
if [ $torok = 1 ]; then rm -rf "$tmp/ff/firefox/astra/tor"; cp -r "$tmp/tor/tor" "$tmp/ff/firefox/astra/tor"; chmod +x "$tmp/ff/firefox/astra/tor/tor"
elif [ -d "$app/astra/tor" ]; then cp -r "$app/astra/tor" "$tmp/ff/firefox/astra/tor"; fi
mkdir -p "$profile" "$(dirname "$desktop")" "$HOME/.local/bin"; chmod 700 "$profile"
rm -rf "$app"; mv "$tmp/ff/firefox" "$app"
for n in 16 32 48 64 128; do cp "$app/astra/branding/icon$n.png" "$app/browser/chrome/icons/default/default$n.png" 2>/dev/null || true; done
cat > "$HOME/.local/bin/astra" <<L
#!/bin/sh
exec "$app/firefox" --name astra --class astra -profile "$profile" "\$@"
L
chmod +x "$HOME/.local/bin/astra"
cat > "$desktop" <<L
[Desktop Entry]
Type=Application
Name=Астра
Comment=Браузер
Exec="$HOME/.local/bin/astra" %u
Icon=$app/astra/branding/icon256.png
Categories=Network;WebBrowser;
MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;
StartupWMClass=astra
L
echo "Готово. Астра появилась в меню программ, команда для запуска: $HOME/.local/bin/astra"
[ -e "$app/astra/tor/tor" ] || echo "Tor скачать не удалось, поэтому анонимное окно пока недоступно. Скачайте Tor Expert Bundle и запустите: ./install.sh --tor файл.tar.gz"
