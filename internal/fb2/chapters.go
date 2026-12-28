package fb2

import (
	"strings"

	"github.com/voilelab/plainshelf/internal/epub"
	"golang.org/x/net/html"
)

type chapter struct {
	title string
	parts []string
}

type chapterWriter struct {
	opts      epub.Options
	images    *imageStore
	bookTitle string
	chapters  []chapter
	isOpen    bool
}

func (w *chapterWriter) addBody(body *html.Node, isMain bool) {
	title, front := takeTitle(body)
	var sections []*html.Node
	for _, n := range childNodes(body) {
		if isSection(n) {
			sections = append(sections, n)
		} else {
			moveNode(n, front)
		}
	}

	w.isOpen = false
	text := w.flatten(front)
	repeatsHeader := isMain && w.bookTitle != "" &&
		strings.Contains(strings.ToLower(" "+title+" "), strings.ToLower(" "+w.bookTitle+" "))
	switch {
	case text == "" && repeatsHeader:
	case isMain && title == "" && text != "":
		w.add(w.bookTitle, text)
	default:
		w.add(title, text)
	}
	for _, section := range sections {
		w.isOpen = false
		w.addSection(section)
	}
}

func (w *chapterWriter) addSection(section *html.Node) {
	title, own := takeTitle(section)
	for _, n := range childNodes(section) {
		if !isSection(n) {
			moveNode(n, own)
			continue
		}
		w.add(title, w.flatten(own))
		title, own = "", newElement("div")
		w.addSection(n)
	}
	w.add(title, w.flatten(own))
}

func (w *chapterWriter) addNotes(body *html.Node, name string) {
	title, content := takeTitle(body)
	if title == "" {
		title = name
		if name == "notes" {
			title = "Notes"
		}
	}
	for _, n := range childNodes(body) {
		moveNode(n, content)
	}
	if text := w.flatten(content); text != "" {
		w.add(title, text)
	}
}

func (w *chapterWriter) add(title, text string) {
	if title == "" && text == "" {
		return
	}
	if title == "" && w.isOpen {
		last := &w.chapters[len(w.chapters)-1]
		last.parts = append(last.parts, text)
		return
	}
	next := chapter{title: title}
	if text != "" {
		next.parts = []string{text}
	}
	w.chapters = append(w.chapters, next)
	w.isOpen = true
}

func (w *chapterWriter) flatten(content *html.Node) string {
	toHTML(content)
	return epub.FlattenHTML(content, w.opts, w.images.keep)
}

func (w *chapterWriter) finish() []epub.Chapter {
	out := make([]epub.Chapter, 0, len(w.chapters))
	for _, c := range w.chapters {
		out = append(out, epub.Chapter{Title: c.title, Text: strings.Join(c.parts, "\n\n")})
	}
	return out
}

func takeTitle(parent *html.Node) (string, *html.Node) {
	content := newElement("div")
	title := child(parent, "title")
	if title == nil {
		return "", content
	}
	parent.RemoveChild(title)
	for n := range title.Descendants() {
		if n.Data == "image" && n.Type == html.ElementNode {
			content.AppendChild(&html.Node{Type: html.ElementNode, Data: n.Data, Attr: n.Attr})
		}
	}
	return plainText(title), content
}

var htmlTags = map[string]string{
	"p": "p", "v": "p", "text-author": "p", "date": "p", "subtitle": "p",
	"section": "div", "annotation": "div", "epigraph": "div", "poem": "div", "stanza": "div",
	"title": "div", "div": "div",
	"cite":     "blockquote",
	"emphasis": "em", "strong": "strong",
	"table": "table", "tr": "tr",
	"image": "img",
}

func toHTML(n *html.Node) {
	for c := range n.ChildNodes() {
		toHTML(c)
	}
	if n.Type != html.ElementNode {
		return
	}

	source := n.Data
	n.Data = "span"
	if tag, ok := htmlTags[source]; ok {
		n.Data = tag
	}
	switch source {
	case "image":
		alt := attr(n, "alt")
		if alt == "" {
			alt = attr(n, "title")
		}
		n.Attr = []html.Attribute{{Key: "src", Val: imageID(n)}, {Key: "alt", Val: alt}}
	case "subtitle":
		embolden(n)
	case "title":
		for c := range n.ChildNodes() {
			if c.Data == "p" && c.Type == html.ElementNode {
				embolden(c)
			}
		}
	case "td", "th":
		n.AppendChild(&html.Node{Type: html.TextNode, Data: " "})
	}
}

func embolden(n *html.Node) {
	strong := newElement("strong")
	for _, c := range childNodes(n) {
		moveNode(c, strong)
	}
	n.AppendChild(strong)
}
