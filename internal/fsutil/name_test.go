package fsutil

import "testing"

func TestValidEntryName(t *testing.T) {
	for name, want := range map[string]bool{
		"":          false,
		".":         false,
		"..":        false,
		"a/b":       false,
		`a\b`:       false,
		"a\x00b":    false,
		"書 名.md":    true,
		"100%.txt":  true,
		".hidden":   true,
		"...":       true,
		"a..b":      true,
		"book.json": true,
	} {
		if got := ValidEntryName(name); got != want {
			t.Errorf("ValidEntryName(%q) = %v, want %v", name, got, want)
		}
	}
}
