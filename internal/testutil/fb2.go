package testutil

import (
	"encoding/base64"
	"testing"
)

func BuildTestFB2(t *testing.T) []byte {
	t.Helper()
	return []byte(`<?xml version="1.0" encoding="UTF-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink">
<description><title-info>
  <author><first-name>Anna</first-name><last-name>Petrova</last-name></author>
  <book-title>North Road</book-title>
  <annotation><p>A short trip.</p></annotation>
  <coverpage><image l:href="#cover.png"/></coverpage>
  <lang>en</lang>
  <sequence name="Roads" number="2"/>
</title-info></description>
<body>
  <title><p>Anna Petrova</p><p>North Road</p></title>
  <section><title><p>Departure</p></title>
    <p>She was <emphasis>very</emphasis> <strong>late</strong>.</p>
    <image l:href="#map" alt="A map"/>
    <p>The train left.</p>
  </section>
  <section><title><p>Arrival</p></title><p>It rained.</p></section>
</body>
<binary id="cover.png" content-type="image/png">` + base64.StdEncoding.EncodeToString(OnePixelPNG()) + `</binary>
<binary id="map" content-type="image/png">` + base64.StdEncoding.EncodeToString(OnePixelPNG()) + `</binary>
</FictionBook>`)
}
