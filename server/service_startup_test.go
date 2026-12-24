package server

import (
	"bufio"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"syscall"
	"testing"
)

func TestBrowserURL(t *testing.T) {
	bound := &net.TCPAddr{IP: net.IPv4zero, Port: 20000}
	cases := map[string]string{
		"127.0.0.1:20000":    "http://127.0.0.1:20000",
		"localhost:20000":    "http://localhost:20000",
		"192.168.1.10:20000": "http://192.168.1.10:20000",
		"[::1]:20000":        "http://[::1]:20000",
		"0.0.0.0:20000":      "http://127.0.0.1:20000",
		"[::]:20000":         "http://127.0.0.1:20000",
		":20000":             "http://127.0.0.1:20000",
		"127.0.0.1:0":        "http://127.0.0.1:20000",
	}
	for addr, want := range cases {
		if got := browserURL(addr, bound); got != want {
			t.Errorf("browserURL(%q) = %q, want %q", addr, got, want)
		}
	}
}

func TestMainServicePrintsBrowserURL(t *testing.T) {
	dir := t.TempDir()
	confPath := filepath.Join(dir, "config.yaml")
	conf := strings.ReplaceAll(`
logger:
  log_file:
    type: none
server_conf:
  addr: "127.0.0.1:0"
  read_timeout: 5s
  write_timeout: 5s
app_conf:
  logger:
    log_file:
      type: none
  store_path: "DIR/store"
  shelves:
    - id: default_shelf
      lib_root: "DIR/shelf"
      logger:
        log_file:
          type: none
`, "DIR", filepath.ToSlash(dir))
	if err := os.WriteFile(confPath, []byte(conf), 0o600); err != nil {
		t.Fatal(err)
	}

	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = r.Close() }()
	stdout := os.Stdout
	os.Stdout = w
	defer func() { os.Stdout = stdout }()

	served := make(chan error, 1)
	go func() {
		err := MainService(confPath)
		_ = w.Close()
		served <- err
	}()

	line, err := bufio.NewReader(r).ReadString('\n')
	if err != nil {
		t.Fatalf("read stdout: %v; MainService = %v", err, <-served)
	}
	match := regexp.MustCompile(`^Open (http://127\.0\.0\.1:[1-9]\d*) in your browser\n$`).FindStringSubmatch(line)
	if match == nil {
		t.Errorf("startup line = %q, want the address to open", line)
	} else if resp, err := http.Get(match[1] + "/health"); err != nil {
		t.Errorf("GET the printed address: %v", err)
	} else {
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Errorf("GET the printed address = %d, want 200", resp.StatusCode)
		}
	}

	self, err := os.FindProcess(os.Getpid())
	if err != nil {
		t.Fatal(err)
	}
	if err := self.Signal(syscall.SIGINT); err != nil {
		t.Fatal(err)
	}
	if err := <-served; err != nil {
		t.Fatalf("MainService = %v, want nil after SIGINT", err)
	}
}
