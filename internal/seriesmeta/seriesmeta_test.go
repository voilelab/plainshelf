package seriesmeta

import (
	"math"
	"testing"
)

func TestParse(t *testing.T) {
	for _, tc := range []struct {
		name, index string
		want        *Series
	}{
		{"Saga", "2", &Series{"Saga", 2}},
		{" Saga ", " 1.5 ", &Series{"Saga", 1.5}},
		{"Saga", "0", &Series{"Saga", 0}},
		{"Saga", "", nil},
		{"Saga", "Special", nil},
		{"Saga", "-1", nil},
		{"Saga", "NaN", nil},
		{"Saga", "Inf", nil},
		{"Saga", "1e400", nil},
		{"  ", "1", nil},
		{"", "", nil},
	} {
		got := Parse(tc.name, tc.index)
		if (got == nil) != (tc.want == nil) || got != nil && *got != *tc.want {
			t.Errorf("Parse(%q, %q) = %+v, want %+v", tc.name, tc.index, got, tc.want)
		}
	}
}

func TestParseNegativeZeroIndex(t *testing.T) {
	got := Parse("Saga", "-0")
	if got == nil || math.Signbit(got.Index) {
		t.Fatalf("Parse(-0) = %+v, want index +0 so book.json never stores -0", got)
	}
}
