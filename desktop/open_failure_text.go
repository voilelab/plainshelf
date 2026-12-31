package main

import (
	"errors"
	"fmt"
	"io/fs"
	"strings"
	"time"

	"github.com/voilelab/plainshelf/internal/nativetext"
	"github.com/voilelab/plainshelf/shelf"
)

type shelfOpenFailure struct {
	name   string
	remote bool
	err    error
}

type shelfConfigError struct {
	path string
	err  error
}

func (e *shelfConfigError) Error() string { return "loading shelf config: " + e.err.Error() }
func (e *shelfConfigError) Unwrap() error { return e.err }

func startupFailureMessage(text nativetext.Text, err error) string {
	return text.Label("PlainShelf could not start and will now close.") + "\n\n" + startupFailureReason(text, err)
}

func startupFailureReason(text nativetext.Text, err error) string {
	if confErr, ok := errors.AsType[*shelfConfigError](err); ok {
		return text.Format("The shelf list %s could not be read. Fix or restore that file, then start PlainShelf again.", confErr.path)
	}
	if pathErr, ok := errors.AsType[*fs.PathError](err); ok {
		return text.Format("%s could not be used (%v). Check that path, then start PlainShelf again.", pathErr.Path, pathErr.Err)
	}
	return text.Label("Check that the disk has free space and PlainShelf can write to its data folder, then start PlainShelf again.")
}

func shelfWarningMessage(text nativetext.Text, failures []shelfOpenFailure) string {
	var lines []string
	for _, failure := range failures {
		reason := localOpenReason(text, failure.err)
		if failure.remote {
			reason = remoteOpenReason(text, failure.err)
		}
		lines = append(lines, text.Format("“%s”: %s", failure.name, reason))
	}
	lines = append(lines, text.Label("Retry or remove them in Settings → Shelves."))
	return strings.Join(lines, "\n\n")
}

func remoteOpenReason(text nativetext.Text, err error) string {
	if errors.Is(err, errSecretNotFound) {
		return text.Label("its token or password is not in the keychain. Reconnect the shelf to enter it again.")
	}
	return text.Label(shelfOpenFailedMsg)
}

func localOpenReason(text nativetext.Text, err error) string {
	if locked, ok := errors.AsType[*shelf.ShelfLockedError](err); ok {
		if text.IsEnglish() {
			return locked.Error()
		}
		return lockedReasonZhHant(locked)
	}
	if unsupported, ok := errors.AsType[*shelf.LockUnsupportedError](err); ok {
		if text.IsEnglish() {
			return unsupported.Error()
		}
		return fmt.Sprintf("書架所在的檔案系統不支援檔案鎖，無法鎖定 %s。請改用支援檔案鎖的方式掛載，再重試。", unsupported.LockPath)
	}
	if missing, ok := errors.AsType[*shelf.BooksFolderMissingError](err); ok {
		return text.Format("the folder %s has no “books” folder. If it is on a drive, the drive may not be connected: connect it, then retry. If you removed “books” yourself, create it again and retry, or remove this shelf and add it again.", missing.LibRoot)
	}
	if pathErr, ok := errors.AsType[*fs.PathError](err); ok {
		switch {
		case errors.Is(pathErr, fs.ErrNotExist):
			return text.Format("the folder %s was not found. Reconnect its drive or put the folder back, then retry.", pathErr.Path)
		case errors.Is(pathErr, fs.ErrPermission):
			return text.Format("PlainShelf has no permission to use %s. Change its permissions, then retry.", pathErr.Path)
		default:
			return text.Format("%s could not be used (%v). Check that path, then retry.", pathErr.Path, pathErr.Err)
		}
	}
	return text.Label("the shelf could not be opened. Check its folder and settings, then retry.")
}

func lockedReasonZhHant(e *shelf.ShelfLockedError) string {
	const keepLock = "仍有程式持有鎖定檔時，請不要刪除它。"
	if e.Holder == nil {
		return fmt.Sprintf("另一個程式正在使用這個書架，%s 已被鎖定，但沒有記錄是誰。請關閉使用這個書架的另一個 PlainShelf，再重試。%s", e.LockPath, keepLock)
	}
	holder := fmt.Sprintf("%s 上的 PID %d，從 %s 開始", e.Holder.Host, e.Holder.PID, e.Holder.Acquired.Format(time.RFC3339))
	switch {
	case e.SelfHeld:
		return fmt.Sprintf("這個 PlainShelf 已經開啟同一個書架（%s）。可能是同一個書架資料夾設定了兩次，請移除其中一個。", e.LockPath)
	case e.Exited:
		return fmt.Sprintf("%s 仍被鎖定，但持有它的程式（%s）已經結束。網路磁碟可能還留著舊的鎖定。請等磁碟中斷舊連線，或在 NAS 或檔案伺服器上結束該連線，再重試。%s", e.LockPath, holder, keepLock)
	case e.SameHost:
		return fmt.Sprintf("另一個程式正在使用這個書架：%s 被鎖定（%s）。請關閉那個 PlainShelf，再重試。%s", e.LockPath, holder, keepLock)
	default:
		return fmt.Sprintf("另一台電腦正在使用這個書架：%s 被鎖定（%s）。請關閉那台電腦上的 PlainShelf，再重試。如果那台電腦已經沒有執行 PlainShelf，請等網路磁碟中斷舊連線，或在 NAS 或檔案伺服器上結束該連線。%s", e.LockPath, holder, keepLock)
	}
}
