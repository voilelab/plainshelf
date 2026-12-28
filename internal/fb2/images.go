package fb2

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"path"
	"strings"

	"github.com/voilelab/plainshelf/internal/epub"
)

var imageExts = map[string]string{
	"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
}

type imageStore struct {
	binaries   map[string]string
	keepImages bool
	kept       map[string]string
	dropped    map[string]struct{}
	images     []epub.Image
	totalBytes int
}

func newImageStore(binaries map[string]string, keepImages bool) *imageStore {
	return &imageStore{
		binaries:   binaries,
		keepImages: keepImages,
		kept:       make(map[string]string),
		dropped:    make(map[string]struct{}),
	}
}

func (s *imageStore) keep(id string) string {
	if target, ok := s.kept[id]; ok {
		return target
	}
	if _, exists := s.binaries[id]; !exists {
		return ""
	}
	if _, dropped := s.dropped[id]; dropped {
		return ""
	}

	var data []byte
	var ext string
	if s.keepImages {
		data, ext = s.decode(id)
	}
	if len(data) == 0 || s.totalBytes+len(data) > epub.MaxTotalImageBytes {
		s.dropped[id] = struct{}{}
		return ""
	}
	s.totalBytes += len(data)

	name := fmt.Sprintf("img-%04d%s", len(s.images)+1, ext)
	s.images = append(s.images, epub.Image{Name: name, Data: data})
	s.kept[id] = path.Join(epub.ImageFolder, name)
	return s.kept[id]
}

func (s *imageStore) decode(id string) ([]byte, string) {
	encoded := strings.TrimRight(strings.Join(strings.Fields(s.binaries[id]), ""), "=")
	if base64.RawStdEncoding.DecodedLen(len(encoded)) > epub.MaxImageBytes {
		return nil, ""
	}
	data, err := base64.RawStdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, ""
	}
	ext, ok := imageExts[http.DetectContentType(data)]
	if !ok {
		return nil, ""
	}
	return data, ext
}
