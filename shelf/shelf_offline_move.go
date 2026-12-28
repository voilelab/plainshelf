package shelf

import (
	"encoding/json/v2"
	"errors"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/util"
)

var ErrOfflineOccupied = util.NewError("downloaded books are already kept for the new address")

const offlineMoveFile = "move.json"

type offlineMove struct {
	From   string   `json:"from"`
	To     string   `json:"to"`
	Owners []string `json:"owners"`
}

func (m offlineMove) concerns(dir, owner string) bool {
	name := filepath.Base(dir)
	return slices.Contains(m.Owners, owner) && (m.From == name || m.To == name)
}

func MoveOffline(from, to string, owners []string) error {
	if from == to {
		return nil
	}
	if offlineOccupied(to) {
		return util.Errorf("%w", ErrOfflineOccupied)
	}
	if _, err := os.Stat(from); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		return util.Errorf("%w", err)
	}

	move := offlineMove{From: filepath.Base(from), To: filepath.Base(to), Owners: owners}
	data, err := json.Marshal(move, jsonopt.Disk())
	if err != nil {
		return util.Errorf("%w", err)
	}
	if err := fsutil.WriteTextFileAtomic(filepath.Join(from, offlineMoveFile), "move-*.json", string(data)); err != nil {
		return util.Errorf("%w", err)
	}
	if err := replaceOfflineDir(from, to); err != nil {
		_ = os.Remove(filepath.Join(from, offlineMoveFile))
		return err
	}
	return nil
}

func SettleOfflineMove(dir, owner string) error {
	own := filepath.Join(dir, offlineMoveFile)
	if move, ok := readOfflineMove(own); ok && move.concerns(dir, owner) {
		return removeOfflineMove(own)
	}

	records, err := filepath.Glob(filepath.Join(filepath.Dir(dir), "*", offlineMoveFile))
	if err != nil {
		return util.Errorf("%w", err)
	}
	for _, record := range records {
		move, ok := readOfflineMove(record)
		if !ok || filepath.Dir(record) == dir || !move.concerns(dir, owner) {
			continue
		}
		if offlineOccupied(dir) {
			return util.Errorf("%w", ErrOfflineOccupied)
		}
		if err := replaceOfflineDir(filepath.Dir(record), dir); err != nil {
			return err
		}
		return removeOfflineMove(own)
	}
	return nil
}

func OfflineBookIDs(dir string) []string {
	var snapshot offlineSnapshotJSON
	if readOfflineJSON(filepath.Join(dir, offlineSnapshotFile), &snapshot) == nil &&
		snapshot.SchemaVersion == offlineSchemaVersion && snapshot.Listing != nil {
		return slices.Collect(maps.Keys(snapshot.Listing.Books))
	}
	var downloads offlineDownloadsJSON
	if readOfflineJSON(filepath.Join(dir, offlineDownloadsFile), &downloads) == nil &&
		downloads.SchemaVersion == offlineSchemaVersion {
		return slices.Collect(maps.Keys(downloads.Books))
	}
	return nil
}

func offlineOccupied(dir string) bool {
	var downloads offlineDownloadsJSON
	err := readOfflineJSON(filepath.Join(dir, offlineDownloadsFile), &downloads)
	if errors.Is(err, fs.ErrNotExist) {
		return false
	}
	return err != nil || downloads.SchemaVersion != offlineSchemaVersion || len(downloads.Books) > 0
}

func replaceOfflineDir(from, to string) error {
	if err := os.RemoveAll(to); err != nil {
		return util.Errorf("%w", err)
	}
	if err := os.Rename(from, to); err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}

func readOfflineMove(name string) (offlineMove, bool) {
	var move offlineMove
	err := readOfflineJSON(name, &move)
	return move, err == nil
}

func removeOfflineMove(name string) error {
	if err := os.Remove(name); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return util.Errorf("%w", err)
	}
	return nil
}

func readOfflineJSON(name string, v any) error {
	data, err := os.ReadFile(name)
	if err != nil {
		return util.Errorf("%w", err)
	}
	if err := json.Unmarshal(data, v, jsonopt.Disk()); err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}
