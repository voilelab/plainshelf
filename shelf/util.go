package shelf

import (
	"fmt"
	"io"
	"io/fs"
	"path"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
	"uuid"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
	"go.rtnl.ai/x/slugify"
)

const MaxTempDirCreationAttempts = 10

const MaxBookIDCreationAttempts = 10

func createTempDir(root fsutil.FS, prefix string) (string, error) {
	for range MaxTempDirCreationAttempts {
		tmpDirName := fmt.Sprintf("%s-%s-%s", prefix, time.Now().Format("20060102-150405"), fsutil.RandomString(6))
		err := root.Mkdir(tmpDirName)
		if err == nil {
			return tmpDirName, nil
		}
	}

	return "", util.NewError("failed to create temp directory after multiple attempts")
}

func copyTree(from fsutil.ReadFS, to fsutil.FS, src, dst string) (int64, error) {
	if err := to.MkdirAll(dst); err != nil {
		return 0, util.Errorf("%w", err)
	}
	entries, err := from.ReadDir(src)
	if err != nil {
		return 0, util.Errorf("%w", err)
	}

	var total int64
	for _, entry := range entries {
		srcPath, dstPath := path.Join(src, entry.Name()), path.Join(dst, entry.Name())
		isDir := entry.IsDir()
		if entry.Type()&fs.ModeSymlink != 0 {
			info, err := from.Stat(srcPath)
			if err != nil {
				return 0, util.Errorf("%w", err)
			}
			isDir = info.IsDir()
		}
		if isDir {
			n, err := copyTree(from, to, srcPath, dstPath)
			if err != nil {
				return 0, err
			}
			total += n
			continue
		}

		n, err := copyFile(from, to, srcPath, dstPath)
		if err != nil {
			return 0, err
		}
		total += n
	}
	return total, nil
}

func copyFile(from fsutil.ReadFS, to fsutil.FS, src, dst string) (int64, error) {
	in, err := from.Open(src)
	if err != nil {
		return 0, util.Errorf("%w", err)
	}
	defer in.Close()

	out, err := to.OpenWriter(dst)
	if err != nil {
		return 0, util.Errorf("%w", err)
	}
	n, copyErr := io.Copy(out, in)
	closeErr := out.Close()
	if copyErr != nil {
		return 0, util.Errorf("%w", copyErr)
	}
	if closeErr != nil {
		return 0, util.Errorf("%w", closeErr)
	}
	return n, nil
}

var ErrInvalidFolder = util.NewError("invalid folder name")

var ErrIgnoredFolderName = util.Errorf("%w: directory name the shelf scanners skip", ErrInvalidFolder)

type IgnoredFolderNameError struct {
	Folder string
	Reason string
}

func (e *IgnoredFolderNameError) Error() string {
	if e.Reason == "" {
		return fmt.Sprintf("%s %q", ErrIgnoredFolderName, e.Folder)
	}
	return fmt.Sprintf("%s %q: %s", ErrIgnoredFolderName, e.Folder, e.Reason)
}

func (e *IgnoredFolderNameError) Unwrap() error { return ErrIgnoredFolderName }

func validateFolderPath(folders FolderPath) error {
	for _, folder := range folders {
		if err := shelfutil.ValidateFolderSegment(folder); err != nil {
			return util.Errorf("%w %q: %w", ErrInvalidFolder, folder, err)
		}
		if strings.Contains(folder, bookExtension) {
			return util.Errorf("%w %q: must not contain %q", ErrInvalidFolder, folder, bookExtension)
		}
	}
	return nil
}

func newBookID() string {
	return uuid.NewV4().String()
}

func validateBookID(bookID string) error {
	if err := shelfutil.ValidatePathSegment(bookID); err != nil {
		return util.Errorf("invalid book id %q: %w", bookID, err)
	}
	return nil
}

const untitledFolderName = "untitled"

const maxFolderNameBytes = 255

func titleToFolderName(title string, collision int) string {
	stem := slugifyTitle(title)
	if stem == "" {
		stem = untitledFolderName
	}
	return bookFolderName(stem, collision)
}

func bookFolderName(stem string, collision int) string {
	suffix := bookExtension
	if collision > 0 {
		suffix = "-" + strconv.Itoa(collision) + suffix
	}
	return truncateStem(stem, maxFolderNameBytes-len(suffix)) + suffix
}

func truncateStem(stem string, maxBytes int) string {
	if len(stem) <= maxBytes {
		return stem
	}
	end := maxBytes
	for end > 0 && !utf8.RuneStart(stem[end]) {
		end--
	}
	return strings.TrimRight(stem[:end], "-")
}

func slugifyTitle(title string) string {
	return slugify.Slugify(strings.ReplaceAll(title, " ", "-"))
}
