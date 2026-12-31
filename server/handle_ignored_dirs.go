package server

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"net/http"
	"strings"

	"github.com/voilelab/plainshelf/shelf"
)

const (
	ignoredDirsSourceDefault     = "default"
	ignoredDirsSourceShelfConfig = "shelf_json"
)

type ignoredDirsResponse struct {
	Source string `json:"source"`

	IgnoredDirs []ignoredDirJSON `json:"ignored_dirs"`

	Defaults []ignoredDirJSON `json:"defaults"`

	Version string `json:"version"`

	ReadOnly bool `json:"read_only"`
}

type ignoredDirJSON struct {
	Name   string `json:"name"`
	Reason string `json:"reason"`
}

type setIgnoredDirsRequest struct {
	IgnoredDirs jsontext.Value `json:"ignored_dirs"`

	Version string `json:"version"`
}

func newIgnoredDirsResponse(dirs shelf.IgnoredDirs, readOnly bool) ignoredDirsResponse {
	resp := ignoredDirsResponse{
		Source:      ignoredDirsSourceDefault,
		IgnoredDirs: ignoredDirsJSON(dirs.Dirs),
		Defaults:    ignoredDirsJSON(shelf.DefaultIgnoredDirs()),
		Version:     dirs.Version,
		ReadOnly:    readOnly,
	}
	if dirs.FromShelfConfig {
		resp.Source = ignoredDirsSourceShelfConfig
	}
	return resp
}

func ignoredDirsJSON(dirs []shelf.IgnoredDir) []ignoredDirJSON {
	out := make([]ignoredDirJSON, 0, len(dirs))
	for _, dir := range dirs {
		out = append(out, ignoredDirJSON(dir))
	}
	return out
}

func (h *shelfHandlers) getIgnoredDirs(w http.ResponseWriter, r *http.Request) {
	shelfData, ok := h.resolveShelf(w, r)
	if !ok {
		return
	}

	dirs, err := shelfData.IgnoredDirs()
	if err != nil {
		h.writeErr(w, r, err, "failed to get ignored directories")
		return
	}
	h.writeJSON(w, http.StatusOK, newIgnoredDirsResponse(dirs, shelfData.ReadOnly()))
}

func (h *shelfHandlers) setIgnoredDirs(w http.ResponseWriter, r *http.Request) {
	shelfData, ok := h.resolveShelf(w, r)
	if !ok {
		return
	}

	var req setIgnoredDirsRequest
	if !decodeStrictJSON(w, r, &req) {
		return
	}
	if len(req.IgnoredDirs) == 0 {
		http.Error(w, "invalid request body: send ignored_dirs as a list, or null for the defaults, with version", http.StatusBadRequest)
		return
	}

	var entries []ignoredDirJSON
	useDefaults := strings.TrimSpace(string(req.IgnoredDirs)) == "null"
	if !useDefaults {
		if err := json.Unmarshal(req.IgnoredDirs, &entries, jsonRequestOptions); err != nil {
			http.Error(w, "invalid ignored_dirs: each entry is a {name, reason} object", http.StatusBadRequest)
			return
		}
	}

	if h.rejectReadOnlyShelf(w, r, shelfData) {
		return
	}

	var dirs shelf.IgnoredDirs
	var err error
	if useDefaults {
		dirs, err = shelfData.ResetIgnoredDirs(req.Version)
	} else {
		list := make([]shelf.IgnoredDir, 0, len(entries))
		for _, entry := range entries {
			list = append(list, shelf.IgnoredDir(entry))
		}
		dirs, err = shelfData.SetIgnoredDirs(list, req.Version)
	}
	if err != nil {
		h.writeErr(w, r, err, "failed to set ignored directories")
		return
	}

	h.Info("updated the directories this shelf skips", "shelf_id", shelfData.ID, "from_shelf_json", dirs.FromShelfConfig, "count", len(dirs.Dirs))
	h.writeJSON(w, http.StatusOK, newIgnoredDirsResponse(dirs, false))
}
