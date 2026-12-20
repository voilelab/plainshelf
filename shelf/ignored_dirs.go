package shelf

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json/v2"
	"errors"
	"slices"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
)

type IgnoredDir = shelfutil.IgnoredDir

var ErrInvalidIgnoredDir = util.NewError("invalid ignored directory name")

var ErrShelfConfigConflict = util.NewError("shelf.json changed since it was read")

var ErrShelfConfigNotWritable = util.NewError("shelf.json cannot be updated by this build")

const (
	shelfConfigSchemaVersionKey = "schema_version"
	shelfConfigScanKey          = "scan"
	shelfConfigIgnoredDirsKey   = "ignored_dirs"
)

type IgnoredDirs struct {
	Dirs []IgnoredDir

	FromShelfConfig bool

	Version string
}

func DefaultIgnoredDirs() []IgnoredDir {
	return shelfutil.DefaultIgnoredDirs()
}

func (s *Shelf) ignoreRules() shelfutil.IgnoreRules {
	return s.ignore.Load().rules
}

func (s *Shelf) IgnoredDirs() (IgnoredDirs, error) {
	s.structMu.RLock()
	defer s.structMu.RUnlock()

	data, err := readShelfConfigBytes(s.dbRoot)
	if err != nil && !errors.Is(err, ErrShelfConfigTooLarge) {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}
	return s.ignoredDirsAt(shelfConfigVersion(data)), nil
}

func (s *Shelf) ignoredDirsAt(version string) IgnoredDirs {
	state := s.ignore.Load()
	return IgnoredDirs{
		Dirs:            slices.Clone(state.dirs),
		FromShelfConfig: state.fromConfig,
		Version:         version,
	}
}

func (s *Shelf) SetIgnoredDirs(dirs []IgnoredDir, version string) (IgnoredDirs, error) {
	entries := make([]ignoredDirJSON, 0, len(dirs))
	for _, dir := range dirs {
		if err := shelfutil.ValidatePathSegment(dir.Name); err != nil {
			return IgnoredDirs{}, util.Errorf("%w %q: %w", ErrInvalidIgnoredDir, dir.Name, err)
		}
		entries = append(entries, ignoredDirJSON(dir))
	}
	return s.updateIgnoredDirs(version, func(scan jsonopt.Object) error {
		return scan.Set(shelfConfigIgnoredDirsKey, entries)
	})
}

func (s *Shelf) ResetIgnoredDirs(version string) (IgnoredDirs, error) {
	return s.updateIgnoredDirs(version, func(scan jsonopt.Object) error {
		scan.Delete(shelfConfigIgnoredDirsKey)
		return nil
	})
}

func (s *Shelf) updateIgnoredDirs(version string, mutate func(scan jsonopt.Object) error) (IgnoredDirs, error) {
	root, err := s.writeRoot()
	if err != nil {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}

	s.structMu.Lock()
	defer s.structMu.Unlock()

	data, err := readShelfConfigBytes(s.dbRoot)
	if err != nil {
		if errors.Is(err, ErrShelfConfigTooLarge) {
			return IgnoredDirs{}, util.Errorf("%w: %w", ErrShelfConfigNotWritable, err)
		}
		return IgnoredDirs{}, util.Errorf("%w", err)
	}
	if shelfConfigVersion(data) != version {
		return IgnoredDirs{}, util.Errorf("%w", ErrShelfConfigConflict)
	}

	obj, scan, err := parseShelfConfigForUpdate(data)
	if err != nil {
		return IgnoredDirs{}, util.Errorf("%w: %w", ErrShelfConfigNotWritable, err)
	}
	if err := mutate(scan); err != nil {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}
	if data == nil && len(scan) == 0 {
		return s.ignoredDirsAt(""), nil
	}

	if len(scan) == 0 {
		obj.Delete(shelfConfigScanKey)
	} else if err := obj.Set(shelfConfigScanKey, scan); err != nil {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}
	if _, ok := obj[shelfConfigSchemaVersionKey]; !ok {
		if err := obj.Set(shelfConfigSchemaVersionKey, shelfConfigSchemaVersion); err != nil {
			return IgnoredDirs{}, util.Errorf("%w", err)
		}
	}
	payload, err := obj.MarshalDisk()
	if err != nil {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}
	if len(payload) > maxShelfConfigBytes {
		return IgnoredDirs{}, util.Errorf("%w", ErrShelfConfigTooLarge)
	}
	var conf shelfConfigJSON
	if err := json.Unmarshal(payload, &conf); err != nil {
		return IgnoredDirs{}, util.Errorf("%w: %w", ErrShelfConfigNotWritable, err)
	}
	if err := fsutil.WriteFileAtomic(root, shelfConfigFile, payload); err != nil {
		return IgnoredDirs{}, util.Errorf("%w", err)
	}

	state := ignoreRulesFrom(conf, true, s.Logger)
	s.ignore.Store(&state)
	s.markBookCacheTreeDirty()
	return s.ignoredDirsAt(shelfConfigVersion(payload)), nil
}

func parseShelfConfigForUpdate(data []byte) (obj, scan jsonopt.Object, err error) {
	if data == nil {
		return jsonopt.Object{}, jsonopt.Object{}, nil
	}
	if obj, err = jsonopt.ParseObject(data); err != nil {
		return nil, nil, util.Errorf("%w", err)
	}
	raw, ok := obj[shelfConfigScanKey]
	if !ok {
		return obj, jsonopt.Object{}, nil
	}
	if scan, err = jsonopt.ParseObject(raw); err != nil {
		return nil, nil, util.Errorf("member %q: %w", shelfConfigScanKey, err)
	}
	return obj, scan, nil
}

func shelfConfigVersion(data []byte) string {
	if data == nil {
		return ""
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
