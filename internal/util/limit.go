package util

type LimitError string

func (e LimitError) Error() string { return string(e) }
