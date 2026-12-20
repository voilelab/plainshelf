package mobile

import (
	"context"
	"encoding/json/v2"

	"github.com/voilelab/plainshelf/internal/jsonopt"
	"github.com/voilelab/plainshelf/internal/lanshare"
	"github.com/voilelab/plainshelf/internal/util"
)

// ParseLANShareQR uses the desktop reader's complete validation contract. The
// result is transient setup data: callers must never log or persist this JSON.
func ParseLANShareQR(text string) (string, error) {
	payload, err := lanshare.Parse(text)
	if err != nil {
		return "", err
	}
	bs, err := json.Marshal(payload, jsonopt.API())
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return string(bs), nil
}

// PairLANShare sends a pairing code to a desktop share at address (an IP
// address with an optional port, or a share URL) and returns the same JSON as
// ParseLANShareQR. The result is transient setup data under the same rule, and
// errors never contain the code.
func PairLANShare(address, code string) (out string, err error) {
	defer recoverInto(&err)
	payload, err := lanshare.Pair(context.Background(), address, code)
	if err != nil {
		return "", err
	}
	bs, err := json.Marshal(payload, jsonopt.API())
	if err != nil {
		return "", util.Errorf("%w", err)
	}
	return string(bs), nil
}
