package server

import (
	"errors"
	"fmt"
	"net/http"

	"github.com/voilelab/plainshelf/internal/fsutil"
	"github.com/voilelab/plainshelf/internal/logutil"
	"github.com/voilelab/plainshelf/internal/remoteimage"
	"github.com/voilelab/plainshelf/internal/taskutil"
	"github.com/voilelab/plainshelf/shelf"
)

const RequestIDHeader = "X-Request-Id"

type apiError struct {
	status  int
	message string

	code string

	retryAfter string

	entries []string
}

const codeIgnoredFolderName = "IGNORED_FOLDER_NAME"

const codeMalformedMetadata = "MALFORMED_METADATA"

const codeFolderNotEmpty = "FOLDER_NOT_EMPTY"

const (
	codeShelfLocked          = "SHELF_LOCKED"
	codeShelfLockUnsupported = "SHELF_LOCK_UNSUPPORTED"
)

var apiErrorTable = []struct {
	sentinel error
	response apiError
}{
	{shelf.ErrInvalidIdentifierKey, apiError{
		code:    "INVALID_IDENTIFIER_KEY",
		status:  http.StatusBadRequest,
		message: "identifier key cannot be empty",
	}},
	{shelf.ErrInvalidStar, apiError{
		code:    "INVALID_STAR",
		status:  http.StatusBadRequest,
		message: "star must be between 0 and 5",
	}},
	{shelf.ErrInvalidLanguageTag, apiError{
		code:    "INVALID_LANGUAGE_TAG",
		status:  http.StatusBadRequest,
		message: "language must be a BCP 47 tag",
	}},
	{shelf.ErrInvalidSeries, apiError{
		code:    "INVALID_SERIES",
		status:  http.StatusBadRequest,
		message: "series needs a non-blank name and a finite, non-negative index",
	}},
	{shelf.ErrInvalidBookFormat, apiError{
		code:    "INVALID_BOOK_FORMAT",
		status:  http.StatusBadRequest,
		message: `format must be "txt", "md" or "images"`,
	}},
	{errBookFormatReadOnly, apiError{
		code:    "BOOK_FORMAT_READ_ONLY",
		status:  http.StatusBadRequest,
		message: "format follows the current source; switch the current source to change it",
	}},
	{shelf.ErrIgnoredFolderName, apiError{
		code:    codeIgnoredFolderName,
		status:  http.StatusBadRequest,
		message: "invalid folder name: this name is skipped by the shelf scanner, so a folder named this way would not stay visible",
	}},
	{shelf.ErrInvalidFolder, apiError{
		code:    "INVALID_FOLDER",
		status:  http.StatusBadRequest,
		message: "invalid folder name",
	}},
	{shelf.ErrFolderNotFound, apiError{
		code:    "FOLDER_NOT_FOUND",
		status:  http.StatusNotFound,
		message: "folder not found",
	}},
	{shelf.ErrInvalidFolderIcon, apiError{
		code:    "INVALID_FOLDER_ICON",
		status:  http.StatusBadRequest,
		message: "folder icon is not one this server offers; see icons in GET .../folder-meta",
	}},
	{shelf.ErrFolderMetaConflict, apiError{
		code:    "FOLDER_META_CONFLICT",
		status:  http.StatusConflict,
		message: "folder.json changed since it was read; read it again and retry",
	}},
	{shelf.ErrFolderMetaNotWritable, apiError{
		code:    "FOLDER_META_NOT_WRITABLE",
		status:  http.StatusConflict,
		message: "folder.json cannot be read safely by this server, so it was left unchanged; repair or remove the file",
	}},
	{shelf.ErrInvalidIgnoredDir, apiError{
		code:    "INVALID_IGNORED_DIR",
		status:  http.StatusBadRequest,
		message: "invalid ignored directory: each name is one directory name, not a path, and cannot start with a dot",
	}},
	{shelf.ErrShelfConfigConflict, apiError{
		code:    "SHELF_CONFIG_CONFLICT",
		status:  http.StatusConflict,
		message: "shelf.json changed since it was read; read it again and retry",
	}},
	{shelf.ErrShelfConfigNotWritable, apiError{
		code:    "SHELF_CONFIG_NOT_WRITABLE",
		status:  http.StatusConflict,
		message: "shelf.json cannot be read safely by this server, so it was left unchanged; repair or remove the file",
	}},
	{shelf.ErrShelfConfigTooLarge, apiError{
		code:    "SHELF_CONFIG_TOO_LARGE",
		status:  http.StatusRequestEntityTooLarge,
		message: "this list would make shelf.json larger than PlainShelf reads, so it was not written",
	}},
	{shelf.ErrShelfInitializing, apiError{
		code:       "SHELF_INITIALIZING",
		status:     http.StatusServiceUnavailable,
		message:    "shelf is initializing, please retry shortly",
		retryAfter: "3",
	}},
	{shelf.ErrShelfLocked, apiError{
		code:    codeShelfLocked,
		status:  http.StatusConflict,
		message: "the shelf is open in another process; close it there, then open the shelf again",
	}},
	{shelf.ErrShelfLockUnsupported, apiError{
		code:    codeShelfLockUnsupported,
		status:  http.StatusServiceUnavailable,
		message: "the shelf's filesystem does not support file locks; mount it with lock support, or set lock_mode: none",
	}},
	{shelf.ErrBookNotFound, apiError{
		code:    "BOOK_NOT_FOUND",
		status:  http.StatusNotFound,
		message: "book not found",
	}},
	{shelf.ErrBookIDConflict, apiError{
		code:    "BOOK_ID_CONFLICT",
		status:  http.StatusConflict,
		message: "the target shelf already holds a book with this ID; the move would overwrite it",
	}},
	{shelf.ErrTrashedBookNotFound, apiError{
		code:    "TRASHED_BOOK_NOT_FOUND",
		status:  http.StatusNotFound,
		message: "trashed book not found",
	}},
	{shelf.ErrSourceNotFound, apiError{
		code:    "SOURCE_NOT_FOUND",
		status:  http.StatusNotFound,
		message: "source not found",
	}},
	{shelf.ErrInvalidPageList, apiError{
		code:    "INVALID_PAGE_LIST",
		status:  http.StatusBadRequest,
		message: "every page must name an image file directly inside assets/",
	}},
	{shelf.ErrInvalidPageDirection, apiError{
		code:    "INVALID_PAGE_DIRECTION",
		status:  http.StatusBadRequest,
		message: `page_direction must be "ltr", "rtl" or "ttb", and "rtl" or "ttb" only on an images source`,
	}},
	{shelf.ErrNotImageSource, apiError{
		code:    "NOT_IMAGE_SOURCE",
		status:  http.StatusConflict,
		message: "source is not an images source",
	}},
	{shelf.ErrPageListConflict, apiError{
		code:    "PAGE_LIST_CONFLICT",
		status:  http.StatusConflict,
		message: "the page list changed since it was read; reload it and try again",
	}},
	{shelf.ErrBookMetaConflict, apiError{
		code:    "BOOK_META_CONFLICT",
		status:  http.StatusConflict,
		message: "the book's details changed since they were read; reload them and try again",
	}},
	{shelf.ErrInvalidPagePosition, apiError{
		code:    "INVALID_PAGE_POSITION",
		status:  http.StatusBadRequest,
		message: "page position is outside the page list",
	}},
	{shelf.ErrInvalidAssetName, apiError{
		code:    "INVALID_ASSET_NAME",
		status:  http.StatusBadRequest,
		message: "invalid asset name",
	}},
	{shelf.ErrAssetNotFound, apiError{
		code:    "ASSET_NOT_FOUND",
		status:  http.StatusNotFound,
		message: "asset not found",
	}},
	{shelf.ErrFileSourceReadOnly, apiError{
		code:    "FILE_SOURCE_READ_ONLY",
		status:  http.StatusConflict,
		message: "a pdf, epub or cbz source keeps its original file; its content cannot be changed",
	}},
	{errNotArchiveSource, apiError{
		code:    "NOT_ARCHIVE_SOURCE",
		status:  http.StatusBadRequest,
		message: "only an epub, cbz or fb2 original can be converted",
	}},
	{shelf.ErrArchiveNotCurrent, apiError{
		code:    "ARCHIVE_NOT_CURRENT",
		status:  http.StatusConflict,
		message: "an epub or cbz source keeps the imported original; read the source made from it instead",
	}},
	{shelf.ErrFileNotCurrent, apiError{
		code:    "FILE_NOT_CURRENT",
		status:  http.StatusConflict,
		message: "a file source can only be downloaded; it is current only in a book with no readable source",
	}},
	{shelf.ErrPackageLink, apiError{
		code:    "BOOK_LINK_NOT_INSIDE",
		status:  http.StatusConflict,
		message: "the book's folder holds a symbolic link that does not lead to another place inside the book; replace or remove the link, then download again",
	}},

	{fsutil.ErrSourceUnauthorized, apiError{
		code:    "SOURCE_UNAUTHORIZED",
		status:  http.StatusServiceUnavailable,
		message: "the shelf source refused the credential",
	}},

	{shelf.ErrNotAShelf, apiError{
		code:    SourceCheckNotAShelf,
		status:  http.StatusServiceUnavailable,
		message: "the shelf source is not a shelf: it has no books/ directory",
	}},

	{shelf.ErrBookNotDownloaded, apiError{
		code:    "BOOK_NOT_DOWNLOADED",
		status:  http.StatusServiceUnavailable,
		message: "the shelf source is unavailable and this book has not been downloaded",
	}},
	{fsutil.ErrSourceUnavailable, apiError{
		code:    "SOURCE_UNAVAILABLE",
		status:  http.StatusServiceUnavailable,
		message: "the shelf source is unavailable",
	}},
	{shelf.ErrDownloadUnsupported, apiError{
		code:    "DOWNLOAD_UNSUPPORTED",
		status:  http.StatusConflict,
		message: "this shelf is already local; only a virtual shelf keeps offline copies",
	}},
	{fsutil.ErrReadOnly, apiError{
		code:    "SHELF_READ_ONLY",
		status:  http.StatusConflict,
		message: "shelf is opened read-only; this PlainShelf instance cannot modify it",
	}},
	{shelf.ErrUnsupportedBookSchemaVersion, apiError{
		code:    "UNSUPPORTED_BOOK_SCHEMA_VERSION",
		status:  http.StatusConflict,
		message: "book uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it",
	}},
	{shelf.ErrUnsupportedSourceSchemaVersion, apiError{
		code:    "UNSUPPORTED_SOURCE_SCHEMA_VERSION",
		status:  http.StatusConflict,
		message: "source uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it",
	}},
	{shelf.ErrUnsupportedTrashSchemaVersion, apiError{
		code:    "UNSUPPORTED_TRASH_SCHEMA_VERSION",
		status:  http.StatusConflict,
		message: "trashed book uses a newer on-disk format than this PlainShelf build supports; upgrade PlainShelf to modify it",
	}},
	{shelf.ErrMalformedMetadata, apiError{
		code:    codeMalformedMetadata,
		status:  http.StatusConflict,
		message: "a metadata file on the shelf is not valid JSON; repair the file and try again",
	}},
	{errImageNotInSource, apiError{
		code:    "EXTERNAL_IMAGE_NOT_IN_SOURCE",
		status:  http.StatusBadRequest,
		message: "the image url does not appear in this source",
	}},
	{remoteimage.ErrInvalidURL, apiError{
		code:    "EXTERNAL_IMAGE_INVALID_URL",
		status:  http.StatusUnprocessableEntity,
		message: "only http and https image urls can be downloaded",
	}},
	{remoteimage.ErrBlockedAddress, apiError{
		code:    "EXTERNAL_IMAGE_BLOCKED",
		status:  http.StatusUnprocessableEntity,
		message: "the image is on a private or reserved network address",
	}},
	{remoteimage.ErrNotFound, apiError{
		code:    "EXTERNAL_IMAGE_NOT_FOUND",
		status:  http.StatusUnprocessableEntity,
		message: "the image no longer exists on that site",
	}},
	{remoteimage.ErrRefused, apiError{
		code:    "EXTERNAL_IMAGE_REFUSED",
		status:  http.StatusUnprocessableEntity,
		message: "the site refused to send the image",
	}},
	{remoteimage.ErrTimeout, apiError{
		code:    "EXTERNAL_IMAGE_TIMEOUT",
		status:  http.StatusUnprocessableEntity,
		message: "the site took too long to respond",
	}},
	{remoteimage.ErrUnreachable, apiError{
		code:    "EXTERNAL_IMAGE_UNREACHABLE",
		status:  http.StatusUnprocessableEntity,
		message: "the site cannot be reached",
	}},
	{remoteimage.ErrTooLarge, apiError{
		code:    "EXTERNAL_IMAGE_TOO_LARGE",
		status:  http.StatusUnprocessableEntity,
		message: "the image is larger than 20 MB",
	}},
	{remoteimage.ErrUnsupportedType, apiError{
		code:    "EXTERNAL_IMAGE_UNSUPPORTED_TYPE",
		status:  http.StatusUnprocessableEntity,
		message: "the file is not a JPG, PNG, WebP or GIF image",
	}},
	{taskutil.ErrWorkerBusy, apiError{
		code:       "WORKER_BUSY",
		status:     http.StatusServiceUnavailable,
		message:    "background worker is busy",
		retryAfter: "5",
	}},
}

const (
	codeInternal = "INTERNAL"
	codeUnknown  = "UNKNOWN"
)

type apiErrorBody struct {
	Error apiErrorDetail `json:"error"`
}

type apiErrorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`

	Incident string `json:"incident,omitempty"`

	Entries []string `json:"entries,omitzero"`

	Params map[string]string `json:"params,omitzero"`
}

func apiErrorFor(err error) (apiError, bool) {

	if ignored, ok := errors.AsType[*shelf.IgnoredFolderNameError](err); ok {
		return apiError{
			code:    codeIgnoredFolderName,
			status:  http.StatusBadRequest,
			message: ignoredFolderMessage(ignored),
		}, true
	}

	if malformed, ok := errors.AsType[*shelf.MalformedMetadataError](err); ok {
		return apiError{
			code:    codeMalformedMetadata,
			status:  http.StatusConflict,
			message: malformedMetadataMessage(malformed),
		}, true
	}

	if notEmpty, ok := errors.AsType[*shelf.FolderNotEmptyError](err); ok {
		return apiError{
			code:    codeFolderNotEmpty,
			status:  http.StatusConflict,
			message: "folder is not empty; remove what it still holds first",
			entries: notEmpty.Entries,
		}, true
	}

	if locked, ok := errors.AsType[*shelf.ShelfLockedError](err); ok {
		return apiError{code: codeShelfLocked, status: http.StatusConflict, message: locked.Error()}, true
	}

	if unsupported, ok := errors.AsType[*shelf.LockUnsupportedError](err); ok {
		return apiError{code: codeShelfLockUnsupported, status: http.StatusServiceUnavailable, message: unsupported.Error()}, true
	}

	for _, entry := range apiErrorTable {
		if errors.Is(err, entry.sentinel) {
			return entry.response, true
		}
	}

	return apiError{}, false
}

func ignoredFolderMessage(err *shelf.IgnoredFolderNameError) string {
	const consequence = ", so a folder named this way would not stay visible"
	if err.Reason == "" {
		return fmt.Sprintf("invalid folder name: this shelf skips %q while scanning%s", err.Folder, consequence)
	}
	return fmt.Sprintf("invalid folder name: this shelf skips %q while scanning (%s)%s", err.Folder, err.Reason, consequence)
}

func malformedMetadataMessage(err *shelf.MalformedMetadataError) string {
	return fmt.Sprintf("%s is not valid JSON: %v; repair the file and try again", err.File, err.Err)
}

func (c *apiCore) writeErr(w http.ResponseWriter, r *http.Request, err error, fallback string) {
	c.writeErrStatus(w, r, err, fallback, http.StatusInternalServerError)
}

func (c *apiCore) writeErrStatus(w http.ResponseWriter, r *http.Request, err error, fallback string, fallbackStatus int) {
	incident := logutil.RequestIDFrom(r.Context())

	if resp, ok := apiErrorFor(err); ok {
		if resp.retryAfter != "" {
			w.Header().Set("Retry-After", resp.retryAfter)
		} else if resp.status >= http.StatusInternalServerError {
			c.Warn(resp.message,
				"request_id", incident,
				"code", resp.code,
				"method", r.Method,
				"path", r.URL.Path,
				"shelf_id", r.PathValue("shelf_id"),
				"error", err,
			)
		}
		c.writeJSON(w, resp.status, apiErrorBody{Error: apiErrorDetail{
			Code: resp.code, Message: resp.message, Incident: incident, Entries: resp.entries,
		}})
		return
	}

	code := codeUnknown
	if fallbackStatus >= http.StatusInternalServerError {
		code = codeInternal
	}

	c.Error(fallback,
		"request_id", incident,
		"code", code,
		"method", r.Method,
		"path", r.URL.Path,
		"shelf_id", r.PathValue("shelf_id"),
		"error", err,
	)

	c.writeErrBody(w, fallbackStatus, code, fallback, incident)
}

func (c *apiCore) writeErrBody(w http.ResponseWriter, status int, code, message, incident string) {
	c.writeJSON(w, status, apiErrorBody{Error: apiErrorDetail{Code: code, Message: message, Incident: incident}})
}
