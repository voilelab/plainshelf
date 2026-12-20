package server

import (
	"net/http"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

type skippedDirsResponse struct {
	Available bool `json:"available"`

	ScannedAt int64 `json:"scanned_at,omitzero"`

	SkippedDirs []skippedDirJSON `json:"skipped_dirs"`
}

type skippedDirJSON struct {
	Folder shelf.FolderPath `json:"folder"`
	Rule   string           `json:"rule"`
	Reason string           `json:"reason"`
	Books  *int             `json:"books"`
}

func (h *shelfHandlers) getSkippedDirs(w http.ResponseWriter, r *http.Request) {
	shelfData, ok := h.resolveShelf(w, r)
	if !ok {
		return
	}

	report, err := shelfData.SkippedDirs(r.Context())
	if err != nil {
		h.writeErr(w, r, err, "failed to report skipped directories")
		return
	}

	resp := skippedDirsResponse{Available: report.Available, SkippedDirs: []skippedDirJSON{}}
	if !report.Available {
		h.writeJSON(w, http.StatusOK, resp)
		return
	}
	resp.ScannedAt = report.ScannedAt.Unix()

	visibility := h.visibility(shelfData)
	visible, err := visibleFolderSet(shelfData, visibility)
	if err != nil {
		h.writeErr(w, r, err, "failed to report skipped directories")
		return
	}
	for _, dir := range report.Dirs {
		var parent shelf.FolderPath
		if len(dir.Folder) > 0 {
			parent = dir.Folder[:len(dir.Folder)-1]
		}
		if !visible[parent.String()] || (!visibility.showNSFW && shelfData.IsNSFWFolder(dir.Folder)) {
			continue
		}
		entry := skippedDirJSON{Folder: dir.Folder, Rule: string(dir.Rule), Reason: dir.Reason}
		if dir.Books != shelf.UnknownBookCount {
			books := dir.Books
			entry.Books = &books
		}
		resp.SkippedDirs = append(resp.SkippedDirs, entry)
	}
	h.writeJSON(w, http.StatusOK, resp)
}

func visibleFolderSet(shelfData *shelf.ShelfData, visibility bookVisibility) (map[string]bool, error) {
	folders, err := shelfData.GetAllFolders()
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	folders, err = visibility.filterFolders(folders)
	if err != nil {
		return nil, util.Errorf("%w", err)
	}
	visible := map[string]bool{shelf.FolderPath{}.String(): true}
	for _, folder := range folders {
		visible[folder.String()] = true
	}
	return visible, nil
}
