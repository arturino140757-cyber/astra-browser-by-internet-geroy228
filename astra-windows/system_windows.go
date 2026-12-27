package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const uninstallKey = `Software\Microsoft\Windows\CurrentVersion\Uninstall\AstraBrowser`

func rootDir() (string, error) {
	dir, err := windows.KnownFolderPath(windows.FOLDERID_LocalAppData, 0)
	return filepath.Join(dir, "Astra"), err
}

func args(root string) string { return `-profile "` + filepath.Join(root, "profile") + `"` }

func links() ([]string, error) {
	desktop, err := windows.KnownFolderPath(windows.FOLDERID_Desktop, 0)
	if err != nil {
		return nil, err
	}
	menu, err := windows.KnownFolderPath(windows.FOLDERID_Programs, 0)
	return []string{filepath.Join(desktop, "Астра.lnk"), filepath.Join(menu, "Астра.lnk")}, err
}

func launch(root string) {
	cmd := exec.Command(filepath.Join(root, "app", "firefox.exe"), "-profile", filepath.Join(root, "profile"))
	if err := cmd.Start(); err != nil {
		fmt.Println("Не удалось запустить:", err)
	}
}

func integrate(root string) error {
	app := filepath.Join(root, "app")
	icon := filepath.Join(app, "astra", "branding", "astra.ico")
	list, err := links()
	if err != nil {
		return err
	}
	for _, link := range list {
		os.MkdirAll(filepath.Dir(link), 0o755)
		if err := shortcut(link, filepath.Join(app, "firefox.exe"), args(root), app, icon); err != nil {
			return fmt.Errorf("ярлык: %w", err)
		}
	}
	// Копия рабочей части нужна, чтобы Астру можно было удалить из «Параметры → Приложения».
	setup := filepath.Join(root, "AstraCore.exe")
	if self, err := os.Executable(); err == nil && self != setup {
		if f, err := os.Open(self); err == nil {
			err = save(setup, io.Reader(f))
			f.Close()
			if err != nil {
				return err
			}
		}
	}
	k, _, err := registry.CreateKey(registry.CURRENT_USER, uninstallKey, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer k.Close()
	return errors.Join(
		k.SetStringValue("DisplayName", "Астра"), k.SetStringValue("DisplayIcon", icon),
		k.SetStringValue("InstallLocation", app), k.SetStringValue("DisplayVersion", "1.0.0"),
		k.SetStringValue("UninstallString", `"`+filepath.Join(root, "Uninstall.exe")+`"`),
		k.SetDWordValue("NoModify", 1), k.SetDWordValue("NoRepair", 1),
	)
}

func uninstall(root string) error {
	app := filepath.Join(root, "app")
	if _, err := os.Stat(app); err == nil {
		gone := app + ".old"
		os.RemoveAll(gone)
		if err := os.Rename(app, gone); err != nil {
			return errors.New("закройте все окна Астры и повторите удаление")
		}
		if err := os.RemoveAll(gone); err != nil {
			return err
		}
	}
	list, err := links()
	if err != nil {
		return err
	}
	for _, link := range list {
		os.Remove(link)
	}
	if err := registry.DeleteKey(registry.CURRENT_USER, uninstallKey); err != nil && err != registry.ErrNotExist {
		return err
	}
	return nil
}

// shortcut создаёт ярлык через IShellLinkW: так кириллица в путях работает при любом языке Windows.
func shortcut(link, target, arguments, dir, icon string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err := windows.CoInitializeEx(0, windows.COINIT_APARTMENTTHREADED); err != nil && err != syscall.Errno(1) {
		return err
	}
	defer windows.CoUninitialize()
	class := windows.GUID{Data1: 0x00021401, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	shellLink := windows.GUID{Data1: 0x000214F9, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	persist := windows.GUID{Data1: 0x0000010B, Data4: [8]byte{0xC0, 0, 0, 0, 0, 0, 0, 0x46}}
	type object struct{ vtable *[32]uintptr }
	var obj, file *object
	call := func(o *object, method int, a ...uintptr) error {
		r, _, _ := syscall.SyscallN(o.vtable[method], append([]uintptr{uintptr(unsafe.Pointer(o))}, a...)...)
		if int32(r) < 0 {
			return syscall.Errno(r)
		}
		return nil
	}
	str := func(s string) uintptr { return uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(s))) }
	create := windows.NewLazySystemDLL("ole32.dll").NewProc("CoCreateInstance")
	if r, _, _ := create.Call(uintptr(unsafe.Pointer(&class)), 0, 1, uintptr(unsafe.Pointer(&shellLink)), uintptr(unsafe.Pointer(&obj))); int32(r) < 0 {
		return syscall.Errno(r)
	}
	defer call(obj, 2)
	// Номера методов по порядку в интерфейсе: SetWorkingDirectory 9, SetArguments 11, SetIconLocation 17, SetPath 20.
	if err := errors.Join(call(obj, 20, str(target)), call(obj, 11, str(arguments)), call(obj, 9, str(dir)), call(obj, 17, str(icon), 0)); err != nil {
		return err
	}
	if err := call(obj, 0, uintptr(unsafe.Pointer(&persist)), uintptr(unsafe.Pointer(&file))); err != nil {
		return err
	}
	defer call(file, 2)
	return call(file, 6, str(link), 1) // IPersistFile::Save
}
