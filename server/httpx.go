package server

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"errors"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/voilelab/plainshelf/internal/util"
	"github.com/voilelab/plainshelf/shelf"
)

func resolveBookID(w http.ResponseWriter, r *http.Request) (string, bool) {
	bookID, err := readBookID(r)
	if err != nil {
		http.Error(w, "invalid book_id", http.StatusBadRequest)
		return "", false
	}

	return bookID, true
}

func resolveSourceID(w http.ResponseWriter, r *http.Request) (string, bool) {
	sourceID, err := readSourceID(r)
	if err != nil {
		http.Error(w, "invalid source_id", http.StatusBadRequest)
		return "", false
	}

	return sourceID, true
}

func resolveAssetName(w http.ResponseWriter, r *http.Request) (string, bool) {
	assetName, err := readAssetName(r)
	if err != nil {
		http.Error(w, "invalid asset_name", http.StatusBadRequest)
		return "", false
	}

	return assetName, true
}

func resolveNonRootFolder(w http.ResponseWriter, r *http.Request) (shelf.FolderPath, bool) {
	folderParts, err := readFolderParts(r)
	if err != nil || strings.Join(folderParts, "") == "" {
		http.Error(w, "invalid folder path", http.StatusBadRequest)
		return nil, false
	}

	return folderParts, true
}

var jsonRequestOptions = json.JoinOptions(
	json.RejectUnknownMembers(true),
)

func decodeRequestJSON(body io.Reader, v any, optional bool) error {
	decoder := jsontext.NewDecoder(body)

	if decoder.PeekKind() == jsontext.KindInvalid {
		// encoding/json/v2.UnmarshalRead reports an empty body and a truncated one alike
		// as "unexpected EOF"; only reading the first token separates them.
		_, err := decoder.ReadToken()
		if err == nil {
			return util.Errorf("no JSON value in the request body")
		}
		if optional && errors.Is(err, io.EOF) {
			return nil
		}
		return util.Errorf("%w", err)
	}

	if err := json.UnmarshalDecode(decoder, v, jsonRequestOptions); err != nil {
		return util.Errorf("%w", err)
	}

	if _, err := decoder.ReadToken(); !errors.Is(err, io.EOF) {
		if err == nil {
			return util.Errorf("unexpected data after the top-level JSON value")
		}
		return util.Errorf("%w", err)
	}
	return nil
}

func bodyTooLargeMessage(limit int64) string {
	return fmt.Sprintf("request body too large (max %d MB)", limit>>20)
}

func (c *apiCore) readLimitedBody(w http.ResponseWriter, r *http.Request, limit int64) ([]byte, bool) {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, limit))
	if err == nil {
		return data, true
	}
	if isRequestBodyTooLarge(err) {
		http.Error(w, bodyTooLargeMessage(limit), http.StatusRequestEntityTooLarge)
		return nil, false
	}
	c.Error("failed to read request body", "error", err)
	http.Error(w, "failed to read request body", http.StatusInternalServerError)
	return nil, false
}

const maxJSONBodySize = 2 << 20

func decodeStrictJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	return decodeJSONBody(w, r, v, maxJSONBodySize, false)
}

func decodeStrictJSONUpTo(w http.ResponseWriter, r *http.Request, v any, limit int64) bool {
	return decodeJSONBody(w, r, v, limit, false)
}

func decodeOptionalStrictJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	return decodeJSONBody(w, r, v, maxJSONBodySize, true)
}

func decodeJSONBody(w http.ResponseWriter, r *http.Request, v any, limit int64, optional bool) bool {
	err := decodeRequestJSON(http.MaxBytesReader(w, r.Body, limit), v, optional)
	if err == nil {
		return true
	}
	if isRequestBodyTooLarge(err) {
		http.Error(w, bodyTooLargeMessage(limit), http.StatusRequestEntityTooLarge)
		return false
	}
	http.Error(w, jsonDecodeMessage(err), http.StatusBadRequest)
	return false
}

func jsonDecodeMessage(err error) string {
	const prefix = "invalid JSON"

	var pointer jsontext.Pointer
	if semantic, ok := errors.AsType[*json.SemanticError](err); ok {
		pointer = semantic.JSONPointer
	} else if syntactic, ok := errors.AsType[*jsontext.SyntacticError](err); ok {
		pointer = syntactic.JSONPointer
	}

	field, ok := describableField(pointer)
	if !ok {
		return prefix
	}
	return prefix + " at " + strconv.Quote(field)
}

const maxDescribedFieldLength = 64

func describableField(pointer jsontext.Pointer) (string, bool) {
	field := strings.Join(slices.Collect(pointer.Tokens()), "/")
	if field == "" || len(field) > maxDescribedFieldLength {
		return "", false
	}
	for _, r := range field {
		if !unicode.IsLetter(r) && !unicode.IsDigit(r) && !strings.ContainsRune("_-./", r) {
			return "", false
		}
	}
	return field, true
}

func isRequestBodyTooLarge(err error) bool {
	_, ok := errors.AsType[*http.MaxBytesError](err)
	return ok
}
