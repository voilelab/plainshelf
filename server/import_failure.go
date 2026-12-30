package server

import (
	"errors"
	"strconv"

	"github.com/voilelab/plainshelf/internal/epub"
	"github.com/voilelab/plainshelf/internal/util"
)

const (
	codeImportDamaged         = "IMPORT_FILE_DAMAGED"
	codeImportTooLarge        = "IMPORT_FILE_TOO_LARGE"
	codeImportContentTooLarge = "IMPORT_CONTENT_TOO_LARGE"
	codeImportNotComic        = "IMPORT_NOT_COMIC"
	codeImportUnsupportedType = "IMPORT_UNSUPPORTED_TYPE"
	codeImportEncoding        = "IMPORT_UNSUPPORTED_ENCODING"
)

var errUnsupportedImport = errors.New(unsupportedImportMessage)

type ImportFailure struct {
	Code   string
	Params map[string]string
}

func ImportFailureOf(err error) (ImportFailure, bool) {
	if unsupported, ok := errors.AsType[*util.UnsupportedEncodingError](err); ok {
		return ImportFailure{Code: codeImportEncoding, Params: map[string]string{"encoding": unsupported.Encoding}}, true
	}
	if errors.Is(err, errUnsupportedImport) {
		return ImportFailure{Code: codeImportUnsupportedType}, true
	}
	if _, ok := errors.AsType[*importInputError](err); !ok {
		return ImportFailure{}, false
	}
	if errors.Is(err, epub.ErrNotComic) || errors.Is(err, epub.ErrPageImageType) {
		return ImportFailure{Code: codeImportNotComic}, true
	}
	if _, ok := errors.AsType[util.LimitError](err); ok {
		return ImportFailure{Code: codeImportContentTooLarge}, true
	}
	return ImportFailure{Code: codeImportDamaged}, true
}

func importTooLarge(limit int64) ImportFailure {
	return ImportFailure{Code: codeImportTooLarge, Params: map[string]string{"limit_mb": strconv.FormatInt(limit>>20, 10)}}
}
