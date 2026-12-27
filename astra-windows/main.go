// Рабочая часть установщика «Астры»; окно с кнопками — installer.nsi.
// Скачивает официальный Firefox и Tor, сверяет SHA-256 и кладёт поверх слой «Астры».
package main

import (
	"archive/tar"
	"bufio"
	"compress/gzip"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/bodgit/sevenzip"
)

//go:embed all:core
var core embed.FS

var client = &http.Client{Timeout: 30 * time.Minute}

func open(url string) (*http.Response, error) {
	if !strings.HasPrefix(url, "https://") {
		return nil, errors.New("нужна ссылка https")
	}
	r, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	if r.StatusCode != 200 {
		r.Body.Close()
		return nil, fmt.Errorf("%s: ответ %s", url, r.Status)
	}
	return r, nil
}

func text(url string) (string, error) {
	r, err := open(url)
	if err != nil {
		return "", err
	}
	defer r.Body.Close()
	b, err := io.ReadAll(io.LimitReader(r.Body, 32<<20))
	return string(b), err
}

type progress struct {
	total, done int64
	last        int
	from, to    int // какую часть общей полосы занимает эта загрузка
}

func (p *progress) Write(b []byte) (int, error) {
	p.done += int64(len(b))
	if p.total > 0 {
		if n := int(p.done * 100 / p.total); n != p.last {
			p.last = n
			fmt.Printf("\r  %3d%%", n)
			report("", p.from+(p.to-p.from)*n/100)
		}
	}
	return len(b), nil
}

var (
	statusFile string // сюда пишем ход работы для окна установщика (installer.nsi)
	statusText string
	statusPart int
	warning    string
)

func report(text string, percent int) {
	if text != "" {
		fmt.Println(text)
		statusText = text
	}
	statusPart = percent
	writeStatus("")
}

// writeStatus пишет ini в UTF-16: так окно установщика видит кириллицу при любом языке Windows.
func writeStatus(failure string) {
	if statusFile == "" {
		return
	}
	clean := strings.NewReplacer("\r", " ", "\n", " ")
	body := fmt.Sprintf("[s]\r\ntext=%s\r\npercent=%d\r\nwarning=%s\r\nerror=%s\r\n", clean.Replace(statusText), statusPart, clean.Replace(warning), clean.Replace(failure))
	out := []byte{0xFF, 0xFE}
	for _, u := range utf16.Encode([]rune(body)) {
		out = append(out, byte(u), byte(u>>8))
	}
	if os.WriteFile(statusFile+".new", out, 0o644) == nil {
		os.Rename(statusFile+".new", statusFile)
	}
}

// download сохраняет файл и сверяет его с суммой из списка sums (формат sha256sum).
func download(url, sums, name, to string, bar progress) error {
	list, err := text(sums)
	if err != nil {
		return err
	}
	want := findSum(list, name)
	if want == "" {
		return errors.New("нет контрольной суммы для " + name)
	}
	r, err := open(url)
	if err != nil {
		return err
	}
	defer r.Body.Close()
	f, err := os.Create(to)
	if err != nil {
		return err
	}
	h := sha256.New()
	bar.total, bar.last = r.ContentLength, -1
	_, err = io.Copy(io.MultiWriter(f, h, &bar), r.Body)
	fmt.Println()
	if e := f.Close(); err == nil {
		err = e
	}
	if err == nil && hex.EncodeToString(h.Sum(nil)) != want {
		err = errors.New("контрольная сумма не совпала, файл повреждён или подменён")
	}
	return err
}

func findSum(list, name string) string {
	for _, line := range strings.Split(list, "\n") {
		sum, file, ok := strings.Cut(strings.TrimSpace(line), " ")
		if ok && len(sum) == 64 && strings.TrimLeft(file, " *") == name {
			return strings.ToLower(sum)
		}
	}
	return ""
}

var releasePath = regexp.MustCompile(`/releases/([0-9.]+)/`)

func getFirefox(to string) error {
	r, err := client.Head("https://download.mozilla.org/?product=firefox-latest-ssl&os=win64&lang=ru")
	if err != nil {
		return err
	}
	r.Body.Close()
	m := releasePath.FindStringSubmatch(r.Request.URL.Path)
	if m == nil {
		return errors.New("не удалось узнать версию Firefox")
	}
	report("Скачиваю Firefox "+m[1]+" с сайта Mozilla", 2)
	name := "win64/ru/Firefox Setup " + m[1] + ".exe"
	base := "https://archive.mozilla.org/pub/firefox/releases/" + m[1] + "/"
	return download(base+strings.ReplaceAll(name, " ", "%20"), base+"SHA256SUMS", name, to, progress{from: 2, to: 60})
}

func newestVersion(html string) string {
	var all []string
	for _, m := range regexp.MustCompile(`href="(\d+(?:\.\d+)+)/"`).FindAllStringSubmatch(html, -1) {
		all = append(all, m[1])
	}
	sort.Slice(all, func(i, j int) bool {
		a, b := strings.Split(all[i], "."), strings.Split(all[j], ".")
		for k := 0; k < len(a) && k < len(b); k++ {
			x, _ := strconv.Atoi(a[k])
			y, _ := strconv.Atoi(b[k])
			if x != y {
				return x < y
			}
		}
		return len(a) < len(b)
	})
	if len(all) == 0 {
		return ""
	}
	return all[len(all)-1]
}

func getTor(to string) error {
	base := "https://dist.torproject.org/torbrowser/"
	html, err := text(base)
	if err != nil {
		return err
	}
	v := newestVersion(html)
	if v == "" {
		return errors.New("не найдена версия Tor")
	}
	report("Скачиваю Tor "+v, 80)
	name := "tor-expert-bundle-windows-x86_64-" + v + ".tar.gz"
	return download(base+v+"/"+name, base+v+"/sha256sums-signed-build.txt", name, to, progress{from: 80, to: 92})
}

// inside не выпускает пути из архива за пределы папки dir.
func inside(dir, name string) (string, error) {
	name = path.Clean(strings.ReplaceAll(name, `\`, "/"))
	if !filepath.IsLocal(filepath.FromSlash(name)) {
		return "", errors.New("подозрительный путь в архиве: " + name)
	}
	return filepath.Join(dir, filepath.FromSlash(name)), nil
}

func save(to string, r io.Reader) error {
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	f, err := os.Create(to)
	if err != nil {
		return err
	}
	_, err = io.Copy(f, r)
	if e := f.Close(); err == nil {
		err = e
	}
	return err
}

// unpackFirefox достаёт папку core из установщика Mozilla (это самораспаковывающийся 7z).
func unpackFirefox(exe, dir string) error {
	z, err := sevenzip.OpenReader(exe)
	if err != nil {
		return err
	}
	defer z.Close()
	for _, f := range z.File {
		name, ok := strings.CutPrefix(strings.ReplaceAll(f.Name, `\`, "/"), "core/")
		if !ok || f.FileInfo().IsDir() {
			continue
		}
		to, err := inside(dir, name)
		if err != nil {
			return err
		}
		r, err := f.Open()
		if err != nil {
			return err
		}
		err = save(to, r)
		r.Close()
		if err != nil {
			return err
		}
	}
	_, err = os.Stat(filepath.Join(dir, "firefox.exe"))
	return err
}

func unpackTor(file, dir string) error {
	f, err := os.Open(file)
	if err != nil {
		return err
	}
	defer f.Close()
	g, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	t := tar.NewReader(g)
	for {
		h, err := t.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		name, ok := strings.CutPrefix(h.Name, "tor/")
		if !ok || h.Typeflag != tar.TypeReg {
			continue
		}
		to, err := inside(dir, name)
		if err != nil {
			return err
		}
		if err := save(to, t); err != nil {
			return err
		}
	}
	_, err = os.Stat(filepath.Join(dir, "tor.exe"))
	return err
}

func overlay(dir string) error {
	return fs.WalkDir(core, "core", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		b, err := core.ReadFile(p)
		if err != nil {
			return err
		}
		to := filepath.Join(dir, filepath.FromSlash(strings.TrimPrefix(p, "core/")))
		if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
			return err
		}
		return os.WriteFile(to, b, 0o644)
	})
}

func install(root, firefox, tor string) error {
	app, profile, work := filepath.Join(root, "app"), filepath.Join(root, "profile"), filepath.Join(root, "setup.tmp")
	if err := os.RemoveAll(work); err != nil {
		return err
	}
	if err := os.MkdirAll(work, 0o755); err != nil {
		return err
	}
	defer os.RemoveAll(work)

	if firefox == "" {
		firefox = filepath.Join(work, "firefox.exe")
		if err := getFirefox(firefox); err != nil {
			return fmt.Errorf("Firefox: %w", err)
		}
	}
	report("Распаковываю файлы", 62)
	fresh := filepath.Join(work, "app")
	if err := unpackFirefox(firefox, fresh); err != nil {
		return fmt.Errorf("распаковка Firefox: %w", err)
	}
	if err := overlay(fresh); err != nil {
		return err
	}

	torDir, torOld := filepath.Join(fresh, "astra", "tor"), filepath.Join(app, "astra", "tor")
	var torErr error
	if tor == "" {
		tor = filepath.Join(work, "tor.tar.gz")
		torErr = getTor(tor)
	}
	if torErr == nil {
		torErr = unpackTor(tor, torDir)
	}
	if torErr != nil {
		os.RemoveAll(torDir)
		if _, err := os.Stat(torOld); err == nil {
			torErr = os.CopyFS(torDir, os.DirFS(torOld))
		}
	}

	report("Завершаю установку", 94)
	// Старую версию убираем только когда новая полностью готова.
	old := app + ".old"
	os.RemoveAll(old)
	if _, err := os.Stat(app); err == nil {
		if err := os.Rename(app, old); err != nil {
			return errors.New("закройте все окна Астры и запустите установку снова")
		}
	}
	if err := os.Rename(fresh, app); err != nil {
		os.Rename(old, app)
		return err
	}
	os.RemoveAll(old)
	if err := os.MkdirAll(profile, 0o700); err != nil {
		return err
	}
	if torErr != nil {
		warning = "Браузер установлен, но Tor скачать не удалось, поэтому анонимное окно пока не работает. Запустите установку ещё раз позже."
		fmt.Println("\n"+warning, torErr)
	}
	return integrate(root)
}

func main() {
	firefox := flag.String("firefox", "", "уже скачанный установщик Firefox")
	tor := flag.String("tor", "", "уже скачанный Tor Expert Bundle")
	remove := flag.Bool("uninstall", false, "удалить Астру")
	quiet := flag.Bool("quiet", false, "не ждать Enter и не запускать браузер")
	flag.StringVar(&statusFile, "status", "", "файл для окна установщика")
	flag.Parse()
	root, err := rootDir()
	if err == nil {
		if *remove {
			err = uninstall(root)
		} else {
			fmt.Print("Установка браузера «Астра»\nПапка: ", root, "\n\n")
			err = install(root, *firefox, *tor)
		}
	}
	if err != nil {
		fmt.Println("\nНе получилось:", err)
		writeStatus(err.Error())
	} else if *remove {
		fmt.Println("Астра удалена. Закладки и настройки остались в папке", filepath.Join(root, "profile"))
	} else {
		fmt.Println("\nГотово. Ярлык «Астра» на рабочем столе.")
		if !*quiet {
			launch(root)
		}
	}
	if !*quiet {
		fmt.Print("Нажмите Enter, чтобы закрыть окно ")
		bufio.NewReader(os.Stdin).ReadString('\n')
	}
	if err != nil {
		os.Exit(1)
	}
}
