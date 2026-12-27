package shelf

import (
	"github.com/voilelab/plainshelf/shelf/bookpkg"
	"github.com/voilelab/plainshelf/shelf/internal/shelfutil"
)

type (
	Book             = bookpkg.Book
	BookMeta         = bookpkg.BookMeta
	BookSeries       = bookpkg.BookSeries
	Source           = bookpkg.Source
	SourceMeta       = bookpkg.SourceMeta
	NewSourceOptions = bookpkg.NewSourceOptions
	PageList         = bookpkg.PageList
	Page             = bookpkg.Page
	SourceDownload   = bookpkg.SourceDownload
	PackageDownload  = bookpkg.PackageDownload
)

const (
	SourcesFolder             = bookpkg.SourcesFolder
	BookMetaFile              = bookpkg.BookMetaFile
	CurrentSourceHintTemplate = bookpkg.CurrentSourceHintTemplate
	BookMetaSchemaVersion     = bookpkg.BookMetaSchemaVersion
	SourceMetaFile            = bookpkg.SourceMetaFile
	SourceFile                = bookpkg.SourceFile
	SourceAssetsFolder        = bookpkg.SourceAssetsFolder
)

const (
	BookFormatText     = bookpkg.BookFormatText
	BookFormatMarkdown = bookpkg.BookFormatMarkdown
	BookFormatImages   = bookpkg.BookFormatImages
	BookFormatPDF      = bookpkg.BookFormatPDF
	BookFormatEPUB     = bookpkg.BookFormatEPUB
	BookFormatCBZ      = bookpkg.BookFormatCBZ
	BookFormatFile     = bookpkg.BookFormatFile
)

var (
	ErrSourceNotFound                 = bookpkg.ErrSourceNotFound
	ErrInvalidIdentifierKey           = bookpkg.ErrInvalidIdentifierKey
	ErrInvalidStar                    = bookpkg.ErrInvalidStar
	ErrInvalidLanguageTag             = bookpkg.ErrInvalidLanguageTag
	ErrInvalidSeries                  = bookpkg.ErrInvalidSeries
	ErrInvalidBookFormat              = bookpkg.ErrInvalidBookFormat
	ErrUnsupportedBookSchemaVersion   = bookpkg.ErrUnsupportedBookSchemaVersion
	ErrUnsupportedSourceSchemaVersion = bookpkg.ErrUnsupportedSourceSchemaVersion
	ErrAssetNotFound                  = bookpkg.ErrAssetNotFound
	ErrInvalidAssetName               = bookpkg.ErrInvalidAssetName
	ErrMalformedMetadata              = bookpkg.ErrMalformedMetadata
	ErrNotImageSource                 = bookpkg.ErrNotImageSource
	ErrPageListConflict               = bookpkg.ErrPageListConflict
	ErrBookMetaConflict               = bookpkg.ErrBookMetaConflict
	ErrInvalidPagePosition            = bookpkg.ErrInvalidPagePosition
	ErrInvalidPageList                = bookpkg.ErrInvalidPageList
	ErrInvalidPageDirection           = bookpkg.ErrInvalidPageDirection
	ErrFileSourceReadOnly             = bookpkg.ErrFileSourceReadOnly
	ErrArchiveNotCurrent              = bookpkg.ErrArchiveNotCurrent
	ErrFileNotCurrent                 = bookpkg.ErrFileNotCurrent
	ErrPackageChanged                 = bookpkg.ErrPackageChanged
	ErrPackageLink                    = bookpkg.ErrPackageLink
)

type MalformedMetadataError = bookpkg.MalformedMetadataError

var IsSupportedImageExt = bookpkg.IsSupportedImageExt

var IsFileFormat = bookpkg.IsFileFormat

var OriginalFileExt = bookpkg.OriginalFileExt

var FormatHoldsText = shelfutil.FormatHoldsText

var MetaRevision = bookpkg.MetaRevision
