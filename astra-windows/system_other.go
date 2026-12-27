//go:build !windows

package main

// Заглушки, чтобы общую часть можно было проверять тестами на Linux.
func rootDir() (string, error)    { return "astra-test", nil }
func integrate(root string) error { return nil }
func uninstall(root string) error { return nil }
func launch(root string)          {}
