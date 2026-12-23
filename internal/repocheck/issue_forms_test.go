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

type issueChooser struct {
	BlankIssuesEnabled bool `yaml:"blank_issues_enabled"`
	ContactLinks       []struct {
		URL string `yaml:"url"`
	} `yaml:"contact_links"`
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

func TestBugReportRequiredFields(t *testing.T) {
	form, ok := readIssueForms(t, repoRoot(t))["bug_report.yml"]
	if !ok {
		t.Fatal("bug_report.yml is missing")
	}
	required := map[string]bool{}
	for _, item := range form.Body {
		if item.ID != "" {
			required[item.ID] = item.Validations.Required
		}
	}
	for _, id := range []string{"version", "deployment", "shelf-source"} {
		if !required[id] {
			t.Errorf("bug_report.yml: %q should be a required field", id)
		}
	}
	gotRef, hasRef := required["error-reference"]
	if !hasRef || gotRef {
		t.Error("bug_report.yml: error-reference should exist and be optional, since 4xx refusals and visual bugs show no number")
	}
	if _, ok := required["privacy"]; !ok {
		t.Error("bug_report.yml: privacy confirmation checkbox is missing")
	}
}

func TestIssueChooserLinks(t *testing.T) {
	root := repoRoot(t)
	var chooser issueChooser
	if err := yaml.Unmarshal(readFile(t, root, filepath.Join(issueTemplateDir, "config.yml")), &chooser); err != nil {
		t.Fatalf("Failed to parse config.yml: %v", err)
	}
	if chooser.BlankIssuesEnabled {
		t.Error("config.yml: blank issues bypass the forms")
	}
	var urls []string
	for _, l := range chooser.ContactLinks {
		urls = append(urls, l.URL)
	}
	for _, want := range []string{
		"https://github.com/voilelab/plainshelf/security/policy",
		"https://github.com/voilelab/plainshelf/discussions",
	} {
		if !slices.Contains(urls, want) {
			t.Errorf("config.yml: contact links %v lack %s", urls, want)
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
