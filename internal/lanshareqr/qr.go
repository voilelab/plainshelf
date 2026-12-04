package lanshareqr

import (
	"bytes"
	"encoding/base64"
	"encoding/json/v2"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/internal/util"
	"rsc.io/qr"
)

func Text(payload lanshare.Payload) (string, error) {
	text, err := json.Marshal(payload, jsonopt.API())
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return string(text), nil
}

func Encode(payload lanshare.Payload) (string, error) {
	text, err := Text(payload)
	if err != nil {
		return "", err
	}
	code, err := qr.Encode(text, qr.M)
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	var buf bytes.Buffer
	buf.WriteString("data:image/png;base64,")
	buf.WriteString(base64.StdEncoding.EncodeToString(code.PNG()))
	return buf.String(), nil
}
