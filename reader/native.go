package main

type nativeUI interface {
	newWindow(title string, prepare func(win uint)) uint
	currentWindow() uint
	openDirectory(win uint, title string) (string, error)
	showError(win uint, title, message string) error
	setTitle(win uint, title string)
	reload(win uint)
	focus(win uint)
}
