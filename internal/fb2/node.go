package fb2

import (
	"iter"
	"slices"
	"strings"

	"golang.org/x/net/html"
)

func newElement(tag string) *html.Node {
	return &html.Node{Type: html.ElementNode, Data: tag}
}

func children(n *html.Node) iter.Seq[*html.Node] {
	if n == nil {
		return func(func(*html.Node) bool) {}
	}
	return func(yield func(*html.Node) bool) {
		for _, c := range childNodes(n) {
			if c.Type == html.ElementNode && !yield(c) {
				return
			}
		}
	}
}

func childNodes(n *html.Node) []*html.Node {
	return slices.Collect(n.ChildNodes())
}

func isSection(n *html.Node) bool {
	return n.Type == html.ElementNode && n.Data == "section"
}

func child(n *html.Node, tag string) *html.Node {
	for c := range children(n) {
		if c.Data == tag {
			return c
		}
	}
	return nil
}

func childText(n *html.Node, tag string) string {
	return plainText(child(n, tag))
}

func plainText(n *html.Node) string {
	if n == nil {
		return ""
	}
	var b strings.Builder
	for d := range n.Descendants() {
		switch {
		case d.Type == html.TextNode:
			b.WriteString(d.Data)
		case d.Data == "p" || d.Data == "empty-line":
			b.WriteByte(' ')
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

func moveNode(n, parent *html.Node) {
	n.Parent.RemoveChild(n)
	parent.AppendChild(n)
}

func attr(n *html.Node, key string) string {
	if n == nil {
		return ""
	}
	for _, a := range n.Attr {
		if a.Key == key {
			return strings.TrimSpace(a.Val)
		}
	}
	return ""
}

func imageID(n *html.Node) string {
	return strings.TrimPrefix(attr(n, "href"), "#")
}
