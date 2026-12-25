package shelf

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

type offlineMoveFixture struct {
	offlineFixture
	from, to string
}

func seedOfflineMove(t *testing.T) offlineMoveFixture {
	t.Helper()
	root := t.TempDir()
	f := offlineMoveFixture{seedOfflineSource(t), filepath.Join(root, "from"), filepath.Join(root, "to")}
	f.downloadInto(t, f.from)
	return f
}

func (f offlineMoveFixture) downloadInto(t *testing.T, dir string) {
	t.Helper()
	s, _, _ := openOffline(t, f.libRoot, dir, false)
	if _, err := s.DownloadBook(f.ids["Dune"]); err != nil {
		t.Fatalf("DownloadBook: %v", err)
	}
	if err := s.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
}

func (f offlineMoveFixture) assertReadable(t *testing.T, dir string) {
	t.Helper()
	s, _, _ := openOffline(t, f.libRoot, dir, true)
	defer s.Close()
	if text, err := readCurrentText(t, s, f.ids["Dune"]); err != nil || text != "Dune text" {
		t.Errorf("offline read from %s = %q, %v", filepath.Base(dir), text, err)
	}
}

func assertMissing(t *testing.T, name string) {
	t.Helper()
	if _, err := os.Stat(name); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("%s still exists: %v", name, err)
	}
}

func TestMoveOfflineKeepsDownloads(t *testing.T) {
	f := seedOfflineMove(t)
	if err := os.MkdirAll(filepath.Join(f.to, offlineStagingFolder), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := MoveOffline(f.from, f.to, []string{"a", "b"}); err != nil {
		t.Fatalf("MoveOffline: %v", err)
	}
	assertMissing(t, f.from)
	if err := SettleOfflineMove(f.to, "a"); err != nil {
		t.Fatalf("SettleOfflineMove: %v", err)
	}
	assertMissing(t, filepath.Join(f.to, offlineMoveFile))
	f.assertReadable(t, f.to)
}

func TestMoveOfflineRefusesOccupied(t *testing.T) {
	for name, occupy := range map[string]func(*testing.T, offlineMoveFixture){
		"downloads": func(t *testing.T, f offlineMoveFixture) { f.downloadInto(t, f.to) },
		"unreadable list": func(t *testing.T, f offlineMoveFixture) {
			if err := os.MkdirAll(f.to, 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(f.to, offlineDownloadsFile), []byte("{"), 0o600); err != nil {
				t.Fatal(err)
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := seedOfflineMove(t)
			occupy(t, f)
			before, err := os.ReadFile(filepath.Join(f.to, offlineDownloadsFile))
			if err != nil {
				t.Fatal(err)
			}
			if err := MoveOffline(f.from, f.to, []string{"a"}); !errors.Is(err, ErrOfflineOccupied) {
				t.Fatalf("MoveOffline = %v, want %v", err, ErrOfflineOccupied)
			}
			f.assertReadable(t, f.from)
			if after, err := os.ReadFile(filepath.Join(f.to, offlineDownloadsFile)); err != nil || string(after) != string(before) {
				t.Errorf("destination changed: %s, %v", after, err)
			}
		})
	}
}

func TestMoveOfflineFailureKeepsSource(t *testing.T) {
	f := seedOfflineMove(t)
	unreachable := filepath.Join(filepath.Dir(f.to), "missing", "to")
	if err := MoveOffline(f.from, unreachable, []string{"a"}); err == nil {
		t.Fatal("MoveOffline into a missing parent succeeded")
	}
	assertMissing(t, filepath.Join(f.from, offlineMoveFile))
	f.assertReadable(t, f.from)
}

func TestMoveOfflineWithoutSource(t *testing.T) {
	root := t.TempDir()
	if err := MoveOffline(filepath.Join(root, "from"), filepath.Join(root, "to"), []string{"a"}); err != nil {
		t.Fatalf("MoveOffline: %v", err)
	}
	assertMissing(t, filepath.Join(root, "to"))
}

func TestSettleReturnsUnfinishedMove(t *testing.T) {
	f := seedOfflineMove(t)
	if err := MoveOffline(f.from, f.to, []string{"a"}); err != nil {
		t.Fatalf("MoveOffline: %v", err)
	}
	if err := SettleOfflineMove(f.from, "stranger"); err != nil {
		t.Fatalf("SettleOfflineMove: %v", err)
	}
	assertMissing(t, f.from)

	f.downloadlessOpen(t, f.from)
	if err := SettleOfflineMove(f.from, "a"); err != nil {
		t.Fatalf("SettleOfflineMove: %v", err)
	}
	assertMissing(t, f.to)
	assertMissing(t, filepath.Join(f.from, offlineMoveFile))
	f.assertReadable(t, f.from)
}

func (f offlineMoveFixture) downloadlessOpen(t *testing.T, dir string) {
	t.Helper()
	s, _, _ := openOffline(t, f.libRoot, dir, false)
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestOfflineBookIDs(t *testing.T) {
	f := seedOfflineMove(t)
	got := OfflineBookIDs(f.from)
	slices.Sort(got)
	want := []string{f.ids["Dune"], f.ids["Solaris"]}
	slices.Sort(want)
	if !slices.Equal(got, want) {
		t.Errorf("listed books = %v, want %v", got, want)
	}

	if err := os.Remove(filepath.Join(f.from, offlineSnapshotFile)); err != nil {
		t.Fatal(err)
	}
	if got := OfflineBookIDs(f.from); !slices.Equal(got, []string{f.ids["Dune"]}) {
		t.Errorf("without a listing = %v, want only the download", got)
	}
	if got := OfflineBookIDs(f.to); len(got) != 0 {
		t.Errorf("without offline copies = %v", got)
	}
}
