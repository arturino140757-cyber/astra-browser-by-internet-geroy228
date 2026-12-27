#!/bin/sh
# Сборка AstraSetup.exe. Нужны Go и NSIS; работает на Linux, macOS и Windows (Git Bash).
set -e
cd "$(dirname "$0")"
rm -rf core && cp -r ../astra-browser/core core
go run github.com/tc-hib/go-winres@v0.3.3 simply --arch amd64 --icon core/astra/branding/astra.ico --manifest cli \
  --product-name "Astra" --file-description "Установка браузера Астра" --product-version 1.0.0 --file-version 1.0.0 --original-filename AstraSetup.exe
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o AstraCore.exe .
makensis -V2 installer.nsi
