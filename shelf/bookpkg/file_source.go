package bookpkg

import (
	"io"
	"path"
	"strings"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
)

var ErrFileSourceReadOnly = util.NewError("a source that stores an original file keeps it unchanged")

var ErrArchiveNotCurrent = util.NewError("an epub or cbz source keeps the imported original and is read through a source made from it")

var ErrFileNotCurrent = util.NewError("a file source is current only in a book with no readable source")

var fileFormatExts = map[string]string{
	BookFormatPDF:  ".pdf",
	BookFormatEPUB: ".epub",
	BookFormatCBZ:  ".cbz",
}

const zippedFB2Ext = ".fb2.zip"

func OriginalFileExt(name string) string {
	if start := len(name) - len(zippedFB2Ext); start >= 0 && strings.EqualFold(name[start:], zippedFB2Ext) {
		return name[start:]
	}
	return path.Ext(name)
}

func IsFileFormat(format string) bool {
	_, ok := fileFormatExts[format]
	return ok || format == BookFormatFile
}

func IsArchiveFormat(format string) bool {
	return format == BookFormatEPUB || format == BookFormatCBZ
}

func (r *Source) HoldsArchive() bool {
	return IsArchiveFormat(r.meta.Format)
}

func (r *Source) HoldsAnyFile() bool {
	return r.meta.Format == BookFormatFile
}

func (r *Source) isReadable() bool {
	return !r.HoldsArchive() && !r.HoldsAnyFile()
}

func (r *Source) HoldsText() bool {
	return shelfutil.FormatHoldsText(r.meta.Format)
}

func (r *Source) HoldsFile() bool {
	return IsFileFormat(r.meta.Format)
}

func (r *Source) isOriginalFileName(name string) bool {
	if r.HoldsAnyFile() {
		return true
	}
	ext, ok := fileFormatExts[r.meta.Format]
	return ok && strings.EqualFold(path.Ext(name), ext)
}

func (b *Book) NewFileSource(name string, file io.Reader, options NewSourceOptions) (*Source, error) {
	if !IsFileFormat(options.Format) {
		return nil, util.Errorf("%w: got %q", ErrInvalidBookFormat, options.Format)
	}
	if err := validateAssetSegment(name); err != nil {
		return nil, util.Errorf("%w", err)
	}
	if ext, fixed := fileFormatExts[options.Format]; fixed && !strings.EqualFold(path.Ext(name), ext) {
		return nil, util.Errorf("%w %q: a %s source holds a %s file", ErrInvalidAssetName, name, options.Format, ext)
	}
	if strings.ContainsAny(name, "\r\n") || strings.TrimSpace(name) != name {
		return nil, util.Errorf("%w %q: would not read back as one line", ErrInvalidAssetName, name)
	}
	return b.addSource(strings.NewReader(name+"\n"), options, func(root fsutil.FS, sourcePath string) error {
		assetsPath := path.Join(sourcePath, SourceAssetsFolder)
		if err := root.MkdirAll(assetsPath); err != nil {
			return util.Errorf("%w", err)
		}
		return fsutil.WriteAtomic(root, path.Join(assetsPath, name), file)
	})
}

func (r *Source) OriginalFileName() (string, error) {
	if !r.HoldsFile() {
		return "", util.Errorf("%w: a %q source keeps no original file", ErrInvalidBookFormat, r.meta.Format)
	}
	content, err := r.ReadContent()
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	name := strings.TrimSpace(strings.TrimPrefix(string(content), "\xef\xbb\xbf"))
	if !r.isOriginalFileName(name) {
		return "", util.Errorf("%w %q: not this source's original file", ErrInvalidAssetName, name)
	}
	if err := validateAssetSegment(name); err != nil {
		return "", err
	}
	return name, nil
}
