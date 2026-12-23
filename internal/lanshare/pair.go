package lanshare

import (
	"bytes"
	"context"
	"encoding/json/v2"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
)

const (
	PairPath       = "/pair"
	PairCodeDigits = 6
	DefaultPort    = 20001

	pairTimeout      = 15 * time.Second
	pairMaxResponse  = 64 << 10
	pairAddressError = "enter the share's IP address, such as 192.168.1.20:20001"
)

var (
	ErrPairCodeFormat  = errors.New("pairing code must be 6 digits")
	ErrPairWrongCode   = errors.New("pairing code is wrong")
	ErrPairNotWaiting  = errors.New("no pairing code is waiting at that address")
	ErrPairUnreachable = errors.New("could not reach the share at that address")
)

type PairRequest struct {
	Code *string `json:"code"`
}

func PairURL(address string) (string, error) {
	address = strings.TrimSpace(address)
	if !strings.Contains(address, "://") {
		address = "http://" + address
	}
	u, err := url.Parse(address)
	if err != nil || u.Scheme != "http" || u.User != nil || net.ParseIP(u.Hostname()) == nil {
		return "", util.NewError(pairAddressError)
	}
	port := u.Port()
	if port == "" {
		port = strconv.Itoa(DefaultPort)
	}
	return "http://" + net.JoinHostPort(u.Hostname(), port) + PairPath, nil
}

func NormalizePairCode(code string) (string, error) {
	code = strings.NewReplacer(" ", "", "-", "").Replace(strings.TrimSpace(code))
	if len(code) != PairCodeDigits || strings.Trim(code, "0123456789") != "" {
		return "", ErrPairCodeFormat
	}
	return code, nil
}

func Pair(ctx context.Context, address, code string) (Payload, error) {
	endpoint, err := PairURL(address)
	if err != nil {
		return Payload{}, err
	}
	code, err = NormalizePairCode(code)
	if err != nil {
		return Payload{}, err
	}
	body, err := json.Marshal(PairRequest{Code: &code})
	if err != nil {
		return Payload{}, util.Errorf("%w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return Payload{}, util.NewError(pairAddressError)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := pairClient().Do(req)
	if err != nil {
		return Payload{}, ErrPairUnreachable
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
	case http.StatusForbidden:
		return Payload{}, ErrPairWrongCode
	case http.StatusNotFound:
		return Payload{}, ErrPairNotWaiting
	default:
		return Payload{}, util.Errorf("pairing failed: HTTP %d", resp.StatusCode)
	}
	text, err := io.ReadAll(io.LimitReader(resp.Body, pairMaxResponse))
	if err != nil {
		return Payload{}, ErrPairUnreachable
	}
	return Parse(string(text))
}

func pairClient() *http.Client {
	return &http.Client{
		Timeout:   pairTimeout,
		Transport: &http.Transport{Proxy: nil},
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}
