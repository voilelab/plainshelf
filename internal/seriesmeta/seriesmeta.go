package seriesmeta

import (
	"math"
	"strconv"
	"strings"
)

type Series struct {
	Name  string
	Index float64
}

func Parse(name, index string) *Series {
	name = strings.TrimSpace(name)
	n, err := strconv.ParseFloat(strings.TrimSpace(index), 64)
	if name == "" || err != nil || math.IsNaN(n) || math.IsInf(n, 0) || n < 0 {
		return nil
	}
	return &Series{Name: name, Index: n + 0}
}
