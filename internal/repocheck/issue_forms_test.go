package repocheck

import (
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"go.yaml.in/yaml/v3"
)

const issueTemplateDir = ".github/ISSUE_TEMPLATE"

type issueForm struct {
	Name        string          `yaml:"name"`
	Description string          `yaml:"description"`
	Body        []issueFormItem `yaml:"body"`
}

type issueFormItem struct {
	Type       string `yaml:"type"`
	ID         string `yaml:"id"`
	Attributes struct {
		Label       string `yaml:"label"`
		Value       string `yaml:"value"`
		Description string `yaml:"description"`
		Options     []any  `yaml:"options"`
	} `yaml:"attributes"`
	Validations struct {
		Required bool `yaml:"required"`
	} `yaml:"validations"`
}

var issueFormTypes = []string{"markdown", "textarea", "input", "dropdown", "checkboxes"}

var issueFormID = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

var issueFormDocLink = regexp.MustCompile(`github\.com/voilelab/plainshelf/blob/main/(docs/[^)#\s]+)#([^)\s]+)`)

func readIssueForms(t *testing.T, root string) map[string]issueForm {
	t.Helper()
	paths, err := filepath.Glob(filepath.Join(root, issueTemplateDir, "*"))
	if err != nil {
		t.Fatal(err)
	}
	forms := map[string]issueForm{}
	for _, p := range paths {
		name := filepath.Base(p)
		if name == "config.yml" {
			continue
		}
		if filepath.Ext(name) != ".yml" {
			t.Errorf("%s/%s is not a .yml issue form", issueTemplateDir, name)
			continue
		}
		var form issueForm
		if err := yaml.Unmarshal(readFile(t, root, filepath.Join(issueTemplateDir, name)), &form); err != nil {
			t.Fatalf("Failed to parse %s: %v", name, err)
		}
		forms[name] = form
	}
	return forms
}

func TestIssueFormsAreWellFormed(t *testing.T) {
	forms := readIssueForms(t, repoRoot(t))
	if len(forms) == 0 {
		t.Fatalf("no issue forms under %s", issueTemplateDir)
	}
	for name, form := range forms {
		if form.Name == "" || form.Description == "" || len(form.Body) == 0 {
			t.Errorf("%s needs name, description and body", name)
		}
		seen := map[string]bool{}
		for i, item := range form.Body {
			if !slices.Contains(issueFormTypes, item.Type) {
				t.Errorf("%s body[%d]: unknown type %q", name, i, item.Type)
			}
			if item.Type == "markdown" {
				continue
			}
			if !issueFormID.MatchString(item.ID) || seen[item.ID] {
				t.Errorf("%s body[%d]: id %q is missing, malformed or repeated", name, i, item.ID)
			}
			seen[item.ID] = true
			if item.Attributes.Label == "" {
				t.Errorf("%s body[%d] (%s): missing label", name, i, item.ID)
			}
			if (item.Type == "dropdown" || item.Type == "checkboxes") && len(item.Attributes.Options) == 0 {
				t.Errorf("%s body[%d] (%s): no options", name, i, item.ID)
			}
		}
	}
}

func TestIssueFormDocLinksResolve(t *testing.T) {
	root := repoRoot(t)
	paths, err := filepath.Glob(filepath.Join(root, issueTemplateDir, "*.yml"))
	if err != nil {
		t.Fatal(err)
	}
	for _, p := range paths {
		raw, err := os.ReadFile(p)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range issueFormDocLink.FindAllStringSubmatch(string(raw), -1) {
			doc, anchor := m[1], m[2]
			content, err := os.ReadFile(filepath.Join(root, doc))
			if err != nil {
				t.Errorf("%s links to missing %s", filepath.Base(p), doc)
				continue
			}
			if !hasHeadingSlug(string(content), anchor) {
				t.Errorf("%s links to %s#%s, but no heading has that anchor", filepath.Base(p), doc, anchor)
			}
		}
	}
}

func hasHeadingSlug(markdown, slug string) bool {
	for line := range strings.SplitSeq(markdown, "\n") {
		if !strings.HasPrefix(line, "#") {
			continue
		}
		title := strings.ToLower(strings.TrimSpace(strings.TrimLeft(line, "#")))
		var b strings.Builder
		for _, r := range title {
			switch {
			case r == ' ':
				b.WriteRune('-')
			case r == '-' || r == '_' || ('a' <= r && r <= 'z') || ('0' <= r && r <= '9'):
				b.WriteRune(r)
			}
		}
		if b.String() == slug {
			return true
		}
	}
	return false
}
