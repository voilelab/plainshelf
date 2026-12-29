package nativetext

import (
	"fmt"
	"log"

	"github.com/voilelab/plainshelf/internal/preferences"
)

const zhHantLocale = "zh-Hant"

type Text struct {
	translations map[string]string
}

func For(locale string) Text {
	if locale == zhHantLocale {
		return Text{translations: zhHant}
	}
	return Text{}
}

func Read(store *preferences.Store) Text {
	if store == nil {
		return Text{}
	}
	values, err := store.Read()
	if err != nil {
		log.Println("native text stays in English:", err)
		return Text{}
	}
	return For(values[preferences.LocaleKey])
}

func (t Text) IsEnglish() bool {
	return t.translations == nil
}

func (t Text) Label(english string) string {
	if translated, ok := t.translations[english]; ok {
		return translated
	}
	return english
}

func (t Text) Format(english string, args ...any) string {
	return fmt.Sprintf(t.Label(english), args...)
}
