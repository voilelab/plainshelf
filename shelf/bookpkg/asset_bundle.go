package bookpkg

import (
	"archive/zip"
	"errors"
	"io"
	"io/fs"
	"os"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

type assetEntry struct {
	asset string
	name  string
}

type missingAssetPolicy bool

const (
	skipMissingAsset   missingAssetPolicy = false
	failOnMissingAsset missingAssetPolicy = true
)

func (r *Source) WriteAssetsToZip(zw *zip.Writer, names []string) error {
	entries := make([]assetEntry, 0, len(names))
	for _, name := range names {
		entries = append(entries, assetEntry{asset: name, name: name})
	}
	return r.writeEntries(zw, entries, skipMissingAsset)
}

func (r *Source) writeEntries(zw *zip.Writer, entries []assetEntry, missing missingAssetPolicy) error {
	if len(entries) == 0 {
		return nil
	}
	if z, ok := r.root.(fsutil.ZipOpener); ok {
		err := r.writeBatchAssets(zw, z, entries, missing)
		if !errors.Is(err, errors.ErrUnsupported) {
			return err
		}
	}
	for _, entry := range entries {
		asset, err := r.OpenAsset(entry.asset)
		if errors.Is(err, ErrAssetNotFound) && missing == skipMissingAsset {
			continue
		}
		if err != nil {
			return err
		}
		err = writeBundleEntry(zw, entry.name, asset.Info, asset.File)
		closeErr := asset.File.Close()
		if err != nil {
			return err
		}
		if closeErr != nil {
			return closeErr
		}
	}
	return nil
}

func (r *Source) writeBatchAssets(zw *zip.Writer, z fsutil.ZipOpener, wanted []assetEntry, missing missingAssetPolicy) error {
	paths := make([]string, 0, len(wanted))
	infos := make(map[string]fs.FileInfo, len(wanted))
	for _, want := range wanted {
		name := want.asset
		p, err := r.AssetPath(name)
		if err != nil {
			return err
		}
		info, err := r.root.Stat(p)
		if errors.Is(err, fs.ErrNotExist) || (err == nil && !info.Mode().IsRegular()) {
			if missing == failOnMissingAsset {
				return util.Errorf("%w: %s", ErrAssetNotFound, name)
			}
			continue
		}
		if err != nil {
			return err
		}
		if _, exists := infos[name]; !exists {
			paths = append(paths, p)
			infos[name] = info
		}
	}
	if len(paths) == 0 {
		return nil
	}
	return withBatchZip(z, paths, func(entries map[string]*zip.File) error {
		for _, want := range wanted {
			name := want.asset
			info, exists := infos[name]
			if !exists {
				continue
			}
			entry, exists := entries[name]
			if !exists || !entry.Mode().IsRegular() {
				return util.Errorf("asset %q missing from batch zip", name)
			}
			file, err := entry.Open()
			if err != nil {
				return err
			}
			err = writeBundleEntry(zw, want.name, info, file)
			closeErr := file.Close()
			if err != nil {
				return err
			}
			if closeErr != nil {
				return closeErr
			}
		}
		return nil
	})
}

func withBatchZip(z fsutil.ZipOpener, paths []string, read func(entries map[string]*zip.File) error) error {
	body, err := z.OpenZip(paths...)
	if err != nil {
		return err
	}
	defer body.Close()

	// zip.Reader needs ReaderAt. Spool the compressed archive to disk rather
	// than retaining every illustration in memory; no files are extracted.
	tmp, err := os.CreateTemp("", "plainshelf-assets-*.zip")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	defer tmp.Close()
	size, err := io.Copy(tmp, body)
	if err != nil {
		return err
	}
	zr, err := zip.NewReader(tmp, size)
	if err != nil {
		return err
	}
	entries := make(map[string]*zip.File, len(zr.File))
	for _, entry := range zr.File {
		entries[entry.Name] = entry
	}
	return read(entries)
}

func writeBundleEntry(zw *zip.Writer, name string, info fs.FileInfo, file io.Reader) error {
	entry, err := zw.CreateHeader(&zip.FileHeader{
		Name: name, Method: zip.Store, Modified: info.ModTime(),
	})
	if err != nil {
		return err
	}
	_, err = io.Copy(entry, file)
	return err
}
