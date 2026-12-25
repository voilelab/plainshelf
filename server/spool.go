package server

import (
	"io"
	"os"
)

type spooledFile struct {
	file *os.File
	size int64
}

func spoolToTemp(src io.Reader) (*spooledFile, error) {
	file, err := os.CreateTemp("", "plainshelf-spool-")
	if err != nil {
		return nil, err
	}
	spool := &spooledFile{file: file}
	spool.size, err = io.Copy(file, src)
	if err != nil {
		spool.discard()
		return nil, err
	}
	return spool, nil
}

func (s *spooledFile) reader() io.Reader {
	return io.NewSectionReader(s.file, 0, s.size)
}

func (s *spooledFile) discard() {
	s.file.Close()
	os.Remove(s.file.Name())
}
