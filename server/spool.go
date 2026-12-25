package server

import (
	"io"
	"os"
)

type spooledFile struct {
	*io.SectionReader
	file *os.File
}

func spoolToTemp(src io.Reader) (*spooledFile, error) {
	file, err := os.CreateTemp("", "plainshelf-spool-")
	if err != nil {
		return nil, err
	}
	spool := &spooledFile{file: file}
	size, err := io.Copy(file, src)
	if err != nil {
		spool.discard()
		return nil, err
	}
	spool.SectionReader = io.NewSectionReader(file, 0, size)
	return spool, nil
}

func (s *spooledFile) discard() {
	s.file.Close()
	os.Remove(s.file.Name())
}
