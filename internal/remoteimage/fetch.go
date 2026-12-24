package remoteimage

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"strings"
	"syscall"
	"time"

	"github.com/voilelab/plainshelf/internal/util"
)

var (
	ErrInvalidURL      = errors.New("not an http or https url")
	ErrBlockedAddress  = errors.New("address is not on the public internet")
	ErrNotFound        = errors.New("remote image does not exist")
	ErrRefused         = errors.New("remote site refused the request")
	ErrTimeout         = errors.New("remote site took too long")
	ErrUnreachable     = errors.New("remote site cannot be reached")
	ErrTooLarge        = errors.New("remote image is too large")
	ErrUnsupportedType = errors.New("remote file is not a supported image")
)

const (
	defaultTimeout = 30 * time.Second
	maxRedirects   = 5
	userAgent      = "PlainShelf (+https://github.com/voilelab/plainshelf)"
	acceptedTypes  = "image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1"
)

type Conf struct {
	Timeout   time.Duration
	AllowAddr func(netip.AddrPort) bool
}

type Image struct {
	Data        []byte
	ContentType string
}

type Fetcher struct {
	client   *http.Client
	timeout  time.Duration
	maxBytes int64
}

func NewFetcher(conf *Conf, maxBytes int64) *Fetcher {
	timeout := defaultTimeout
	allow := func(addr netip.AddrPort) bool { return isPublic(addr.Addr()) }
	if conf != nil {
		if conf.Timeout > 0 {
			timeout = conf.Timeout
		}
		if conf.AllowAddr != nil {
			allow = conf.AllowAddr
		}
	}

	dialer := &net.Dialer{
		Control: func(_, address string, _ syscall.RawConn) error {
			addr, err := netip.ParseAddrPort(address)
			if err != nil || !allow(addr) {
				return util.Errorf("%w: %s", ErrBlockedAddress, address)
			}
			return nil
		},
	}

	return &Fetcher{
		timeout:  timeout,
		maxBytes: maxBytes,
		client: &http.Client{
			Transport: &http.Transport{
				Proxy:             nil,
				DialContext:       dialer.DialContext,
				ForceAttemptHTTP2: true,
				MaxIdleConns:      4,
				IdleConnTimeout:   30 * time.Second,
			},
			CheckRedirect: func(req *http.Request, via []*http.Request) error {
				if !isWebURL(req.URL) {
					return ErrInvalidURL
				}
				if len(via) > maxRedirects {
					return util.Errorf("%w: too many redirects", ErrRefused)
				}
				return nil
			},
		},
	}
}

func (f *Fetcher) Fetch(ctx context.Context, rawURL string) (*Image, error) {
	target, err := url.Parse(rawURL)
	if err != nil || !isWebURL(target) {
		return nil, util.Errorf("%w", ErrInvalidURL)
	}

	ctx, cancel := context.WithTimeout(ctx, f.timeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, util.Errorf("%w", ErrInvalidURL)
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", acceptedTypes)

	resp, err := f.client.Do(req)
	if err != nil {
		return nil, classify(err)
	}
	defer resp.Body.Close()

	switch {
	case resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone:
		return nil, util.Errorf("%w: status %d", ErrNotFound, resp.StatusCode)
	case resp.StatusCode != http.StatusOK:
		return nil, util.Errorf("%w: status %d", ErrRefused, resp.StatusCode)
	case resp.ContentLength > f.maxBytes:
		return nil, util.Errorf("%w: %d bytes", ErrTooLarge, resp.ContentLength)
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, f.maxBytes+1))
	if err != nil {
		return nil, classify(err)
	}
	if int64(len(data)) > f.maxBytes {
		return nil, util.Errorf("%w", ErrTooLarge)
	}

	contentType := http.DetectContentType(data)
	switch contentType {
	case "image/jpeg", "image/png", "image/webp", "image/gif":
		return &Image{Data: data, ContentType: contentType}, nil
	}
	return nil, util.Errorf("%w: %s", ErrUnsupportedType, contentType)
}

func isWebURL(u *url.URL) bool {
	scheme := strings.ToLower(u.Scheme)
	return (scheme == "http" || scheme == "https") && u.Hostname() != ""
}

func classify(err error) error {
	for _, known := range []error{ErrBlockedAddress, ErrInvalidURL, ErrRefused} {
		if errors.Is(err, known) {
			return util.Errorf("%w", err)
		}
	}
	if errors.Is(err, context.DeadlineExceeded) || errors.Is(err, os.ErrDeadlineExceeded) {
		return util.Errorf("%w: %w", ErrTimeout, err)
	}
	return util.Errorf("%w: %w", ErrUnreachable, err)
}
