package bookpkg

import (
	"archive/zip"
	"fmt"
	"io"
	"io/fs"
	"path"
	"slices"
	"strconv"
	"strings"

	"github.com/voilelab/plainshelf/internal/util"
)

const (
	downloadZipBatch   = 16
	minPageNumberWidth = 3
)

type SourceDownload struct {
	Ext string

	source  *Source
	file    fs.File
	info    fs.FileInfo
	entries []assetEntry
}

func (r *Source) DownloadExt() (string, error) {
	switch r.meta.Format {
	case BookFormatMarkdown:
		return ".md", nil
	case BookFormatImages:
		return ".cbz", nil
	case BookFormatFile:
		name, err := r.OriginalFileName()
		if err != nil {
			return "", util.Errorf("%w", err)
		}
		return OriginalFileExt(name), nil
	}
	if ext, ok := fileFormatExts[r.meta.Format]; ok {
		return ext, nil
	}
	return ".txt", nil
}

func (r *Source) OpenDownload() (*SourceDownload, error) {
	ext, err := r.DownloadExt()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	d := &SourceDownload{Ext: ext, source: r}
	switch {
	case r.HoldsFile():
		name, err := r.OriginalFileName()
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
		asset, err := r.OpenAsset(name)
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
		d.file, d.info = asset.File, asset.Info
		return d, nil

	case r.HoldsPages():
		pages, err := r.Pages()
		if err != nil {
			return nil, util.Errorf("%w", err)
		}
		d.entries = pageEntries(pages.Pages)
		if len(d.entries) == 0 {
			return nil, util.Errorf("%w: no page of source %s has its image", ErrAssetNotFound, r.ID())
		}
		return d, nil
	}

	file, err := r.Open()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	info, err := file.Stat()
	if err != nil {
		file.Close()
		return nil, util.Errorf("%w", err)
	}
	d.file, d.info = file, info

	if r.meta.Format == BookFormatMarkdown {
		names, err := r.ListAssets()
		if err != nil {
			file.Close()
			return nil, util.Errorf("%w", err)
		}
		if len(names) > 0 {
			d.Ext = ".zip"
			for _, name := range names {
				d.entries = append(d.entries, assetEntry{asset: name, name: path.Join(SourceAssetsFolder, name)})
			}
		}
	}
	return d, nil
}

func pageEntries(pages []Page) []assetEntry {
	width := max(minPageNumberWidth, len(strconv.Itoa(len(pages))))
	entries := make([]assetEntry, 0, len(pages))
	for i, page := range pages {
		if page.Missing {
			continue
		}
		entries = append(entries, assetEntry{
			asset: page.Name,
			name:  fmt.Sprintf("%0*d%s", width, i+1, strings.ToLower(path.Ext(page.Name))),
		})
	}
	return entries
}

func (d *SourceDownload) Size() (size int64, known bool) {
	if len(d.entries) > 0 {
		return 0, false
	}
	return d.info.Size(), true
}

func (d *SourceDownload) Close() error {
	if d.file == nil {
		return nil
	}
	return d.file.Close()
}

func (d *SourceDownload) Write(w io.Writer, textName string) error {
	if len(d.entries) == 0 {
		_, err := io.Copy(w, d.file)
		return err
	}

	zw := zip.NewWriter(w)
	if d.file != nil {
		entry, err := zw.CreateHeader(&zip.FileHeader{
			Name: textName + ".md", Method: zip.Deflate, Modified: d.info.ModTime(),
		})
		if err != nil {
			return err
		}
		if _, err := io.Copy(entry, d.file); err != nil {
			return err
		}
	}
	for batch := range slices.Chunk(d.entries, downloadZipBatch) {
		if err := d.source.writeEntries(zw, batch, failOnMissingAsset); err != nil {
			return err
		}
	}
	return zw.Close()
}
