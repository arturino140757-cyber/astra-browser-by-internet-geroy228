package main

import "testing"

func TestNewestVersion(t *testing.T) {
	if v := newestVersion(`href="15.0.9/" href="15.0.10/" href="16.0a2/" href="14.5/"`); v != "15.0.10" {
		t.Fatal(v)
	}
}

func TestInside(t *testing.T) {
	for _, bad := range []string{"../x", `..\x`, "/etc/x", "a/../../x"} {
		if _, err := inside("d", bad); err == nil {
			t.Error("пропущен путь", bad)
		}
	}
	if _, err := inside("d", "a/b"); err != nil {
		t.Error(err)
	}
}

func TestFindSum(t *testing.T) {
	sum := "a604c095282582fb7a466a47c945715f0ea148cbe8bbfe71a070970c702dbbd9"
	if findSum(sum+"  win64/ru/Firefox Setup 1.exe\n", "win64/ru/Firefox Setup 1.exe") != sum || findSum(sum+" *a", "b") != "" {
		t.Error("сумма разобрана неверно")
	}
}
