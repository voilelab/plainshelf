package bookpkg

import (
	"archive/zip"
	"errors"
	"io"
	"io/fs"
	"os"
	"path"
	"slices"
	"strings"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
)

var ErrPackageChanged = util.NewError("the book changed while it was being packed")

var ErrPackageLink = util.NewError("the book folder holds a link that does not lead to another place inside the book")

type packageEntry struct {
	relPath string
	isDir   bool
	stat    FileStat
}

func (e packageEntry) equal(other packageEntry) bool {
	return e.relPath == other.relPath && e.isDir == other.isDir && e.stat.Equal(&other.stat)
}

type PackageDownload struct {
	root    fsutil.ReadFS
	folder  string
	entries []packageEntry
}

func (b *Book) OpenPackageDownload() (*PackageDownload, error) {
	entries, err := listPackage(b.root, b.folderPath, "")
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	return &PackageDownload{root: b.root, folder: b.folderPath, entries: entries}, nil
}

func listPackage(root fsutil.ReadFS, folder, relDir string) ([]packageEntry, error) {
	children, err := root.ReadDir(path.Join(folder, relDir))
	if err != nil {
		return nil, util.Errorf("%w", err)
	}

	var entries []packageEntry
	for _, child := range children {
		if fsutil.IsTempName(child.Name()) {
			continue
		}
		relPath := path.Join(relDir, child.Name())
		info, err := child.Info()
		if err == nil && info.Mode()&fs.ModeSymlink != 0 {
			info, err = followPackageLink(root, folder, relPath)
		}
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
		switch {
		case info.IsDir():
			nested, err := listPackage(root, folder, relPath)
			if err != nil {
				return nil, err
			}
			entries = append(entries, packageEntry{relPath: relPath, isDir: true})
			entries = append(entries, nested...)
		case info.Mode().IsRegular():
			entries = append(entries, packageEntry{
				relPath: relPath,
				stat:    FileStat{ModTime: info.ModTime(), Size: info.Size()},
			})
		default:
			return nil, util.Errorf("%s is not a regular file", path.Join(folder, relPath))
		}
	}
	if relDir == "" {
		slices.SortFunc(entries, func(a, b packageEntry) int { return strings.Compare(a.relPath, b.relPath) })
	}
	return entries, nil
}

func followPackageLink(root fsutil.ReadFS, folder, relPath string) (fs.FileInfo, error) {
	within, ok := root.(fsutil.StatWithinFS)
	if !ok {
		return nil, util.Errorf("%w: %s", ErrPackageLink, relPath)
	}
	target, err := within.StatWithin(folder, relPath)
	if err != nil {
		return nil, util.Errorf("%w: %s: %w", ErrPackageLink, relPath, err)
	}
	if !target.IsDir() {
		return target, nil
	}
	for dir := path.Dir(relPath); ; dir = path.Dir(dir) {
		parent, err := within.StatWithin(folder, dir)
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
		if os.SameFile(target, parent) {
			return nil, util.Errorf("%w: %s leads back to a folder that holds it", ErrPackageLink, relPath)
		}
		if dir == "." {
			return target, nil
		}
	}
}

func (d *PackageDownload) Write(w io.Writer) error {
	zw := zip.NewWriter(w)
	if _, err := zw.Create(path.Base(d.folder) + "/"); err != nil {
		return util.Errorf("%w", err)
	}
	for rest := d.entries; len(rest) > 0; {
		n := batchLength(rest)
		if err := d.writeBatch(zw, rest[:n]); err != nil {
			return util.Errorf("%w", err)
		}
		rest = rest[n:]
	}

	current, err := listPackage(d.root, d.folder, "")
	if err != nil {
		return util.Errorf("%w: %w", ErrPackageChanged, err)
	}
	if !slices.EqualFunc(d.entries, current, packageEntry.equal) {
		return util.Errorf("%w", ErrPackageChanged)
	}
	if err := zw.Close(); err != nil {
		return util.Errorf("%w", err)
	}
	return nil
}

func batchLength(entries []packageEntry) int {
	n := 1
	for n < min(len(entries), downloadZipBatch) && !entries[0].isDir && !entries[n].isDir &&
		path.Dir(entries[n].relPath) == path.Dir(entries[0].relPath) {
		n++
	}
	return n
}

func (d *PackageDownload) writeBatch(zw *zip.Writer, batch []packageEntry) error {
	if batch[0].isDir {
		_, err := zw.Create(d.zipName(batch[0]) + "/")
		return err
	}
	if z, ok := d.root.(fsutil.ZipOpener); ok && len(batch) > 1 {
		paths := make([]string, len(batch))
		for i, entry := range batch {
			paths[i] = path.Join(d.folder, entry.relPath)
		}
		err := withBatchZip(z, paths, func(files map[string]*zip.File) error {
			for _, entry := range batch {
				name := path.Base(entry.relPath)
				file, ok := files[name]
				if !ok || !file.Mode().IsRegular() {
					return util.Errorf("%q missing from batch zip", name)
				}
				if err := d.writeFile(zw, entry, file.Open); err != nil {
					return err
				}
			}
			return nil
		})
		if !errors.Is(err, errors.ErrUnsupported) {
			return err
		}
	}
	for _, entry := range batch {
		err := d.writeFile(zw, entry, func() (io.ReadCloser, error) {
			return d.root.Open(path.Join(d.folder, entry.relPath))
		})
		if err != nil {
			return err
		}
	}
	return nil
}

func (d *PackageDownload) writeFile(zw *zip.Writer, entry packageEntry, open func() (io.ReadCloser, error)) error {
	file, err := open()
	if err != nil {
		return err
	}
	defer file.Close()

	method := zip.Deflate
	if path.Base(path.Dir(entry.relPath)) == SourceAssetsFolder {
		method = zip.Store
	}
	dst, err := zw.CreateHeader(&zip.FileHeader{
		Name: d.zipName(entry), Method: method, Modified: entry.stat.ModTime,
	})
	if err != nil {
		return err
	}
	n, err := io.Copy(dst, file)
	if err != nil {
		return err
	}
	// WebDAV (RFC 4918, 15.4) lets a server leave out the length, which lists as zero.
	if want := entry.stat.Size; want > 0 && n != want {
		return util.Errorf("%w: %s", ErrPackageChanged, entry.relPath)
	}
	return nil
}

func (d *PackageDownload) zipName(entry packageEntry) string {
	return path.Join(path.Base(d.folder), entry.relPath)
}
