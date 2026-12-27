package main

import (
	"os"
	"path/filepath"
	"testing"
)

// Полная проверка загрузки с официальных сайтов: ASTRA_NET=1 go test -run Net
func TestNet(t *testing.T) {
	if os.Getenv("ASTRA_NET") == "" {
		t.Skip()
	}
	root := t.TempDir()
	if err := install(root, "", ""); err != nil {
		t.Fatal(err)
	}
	for _, f := range []string{"app/firefox.exe", "app/astra.cfg", "app/astra/tor/tor.exe", "app/defaults/pref/astra-prefs.js"} {
		if _, err := os.Stat(filepath.Join(root, filepath.FromSlash(f))); err != nil {
			t.Error(err)
		}
	}
}
