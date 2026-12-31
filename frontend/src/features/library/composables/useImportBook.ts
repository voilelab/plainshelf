import { ApiError } from '@/api/client';
import { describeImportFailure } from '@/features/library/importFailure';
import { getPlatformCapabilities } from '@/providers/platformCapabilities';
import { t } from '@/i18n';
import { computed, ref } from 'vue';
import { bookshelfWriter } from '@/providers';
import { basenameFromPath, deriveTitleFromFilename } from '@/utils/file';
import { normalizeFolderPath } from '@/utils/folders';
import { notifyImportFinished } from '@/utils/importNotification';
import { canImport, importFormatOf, type ImportFormat } from '@/features/library/importFormats';
import { isReadableFormat } from '@/types/source';
import { DEFAULT_EPUB_IMPORT_STRATEGY, type EpubImportStrategy } from '@/types/book';

type ImportStatus = 'pending' | 'importing' | 'success' | 'failed' | 'cancelled';

interface ImportFileState {
  filename: string;
  title: string;
  status: ImportStatus;
  error: string;
  created?: ImportedUnit;
}

interface ImportedUnit {
  id: string;
  format?: string;
}

export interface ImportUnit {
  filename: string;
  title: string;
}

interface FileImportUnit extends ImportUnit {
  file: File;
}

interface LocalPathImportUnit extends ImportUnit {
  localPath: string;
}

type ImportExecutor<T extends ImportUnit = ImportUnit> = (
  unit: T,
  signal: AbortSignal
) => Promise<ImportedUnit>;

export interface ImportSubmitResult {
  total: number;
  successCount: number;
  failedCount: number;
  cancelledCount: number;
  cancelled: boolean;
  firstImportedId?: string;
  soleReadableId?: string;
}

interface ImportProgress {
  total: number;
  completed: number;
  current: number;
  filename: string;
  percentage: number;
}

export function useImportBook() {
  const bookFiles = ref<File[]>([]);
  const files = ref<ImportFileState[]>([]);
  const skippedFiles = ref<string[]>([]);
  const submitting = ref(false);
  const cancelRequested = ref(false);
  const success = ref('');
  const error = ref('');
  const notice = ref('');
  const epubStrategy = ref<EpubImportStrategy>({ ...DEFAULT_EPUB_IMPORT_STRATEGY });
  const epubOverridden = ref(false);
  let defaultEpubStrategy: EpubImportStrategy = { ...DEFAULT_EPUB_IMPORT_STRATEGY };

  let controller: AbortController | null = null;
  let rerunUnfinished: (() => Promise<ImportSubmitResult | null>) | null = null;

  const settled = computed(
    () => !submitting.value && files.value.length > 0 && files.value.every(({ status }) => status !== 'pending')
  );
  const canRetry = computed(
    () => settled.value && files.value.some(({ status }) => status !== 'success')
  );
  const nothingToRetry = computed(() => settled.value && !canRetry.value);

  const progress = computed<ImportProgress>(() => {
    const total = files.value.length;
    let completed = 0;
    let activeIndex = -1;
    files.value.forEach((item, index) => {
      if (item.status === 'importing') {
        activeIndex = index;
      } else if (item.status !== 'pending') {
        completed += 1;
      }
    });
    const active = activeIndex >= 0 ? files.value[activeIndex] : undefined;
    return {
      total,
      completed,
      current: active ? activeIndex + 1 : completed,
      filename: active?.filename ?? '',
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  });

  function showDefaultEpubStrategy(next: EpubImportStrategy): void {
    defaultEpubStrategy = { ...next };
    epubStrategy.value = { ...next };
    epubOverridden.value = false;
  }

  function setEpubStrategy(next: EpubImportStrategy): void {
    epubStrategy.value = { ...next };
    epubOverridden.value = true;
  }

  function chosenStrategy(format: ImportFormat): EpubImportStrategy | undefined {
    if (!epubOverridden.value) return undefined;
    if (format === 'epub') return epubStrategy.value;
    if (format !== 'fb2') return undefined;
    return epubStrategy.value.preset === 'images' ? { ...epubStrategy.value, preset: 'markdown' } : epubStrategy.value;
  }

  function toImportFileStates(units: ImportUnit[]): ImportFileState[] {
    return units.map((unit) => ({
      filename: unit.filename,
      title: unit.title,
      status: 'pending',
      error: ''
    }));
  }

  function reset(): void {
    controller?.abort();
    controller = null;
    clearImportSelection();
    showDefaultEpubStrategy(defaultEpubStrategy);
    success.value = '';
    error.value = '';
    notice.value = '';
  }

  function clearImportSelection(): void {
    bookFiles.value = [];
    files.value = [];
    skippedFiles.value = [];
    rerunUnfinished = null;
    submitting.value = false;
    cancelRequested.value = false;
  }

  function selectUnits<T extends ImportUnit>(units: T[]): T[] {
    const importable = units.filter(({ filename }) => canImport(filename));
    files.value = toImportFileStates(importable);
    skippedFiles.value = units.filter(({ filename }) => !canImport(filename)).map(({ filename }) => filename);
    return importable;
  }

  function setBookFiles(nextFiles: File[]): void {
    bookFiles.value = nextFiles;
    selectUnits(buildFileUnits(nextFiles));
    success.value = '';
    error.value = '';
    notice.value = '';
  }

  function setLocalPaths(localPaths: string[]): void {
    bookFiles.value = [];
    selectUnits(buildLocalPathUnits(localPaths));
    success.value = '';
    error.value = '';
    notice.value = '';
  }

  function normalizeImportFolderPath(currentFolderPath?: string): string {
    const normalized = normalizeFolderPath(currentFolderPath ?? '');
    return normalized.length > 0 ? normalized : '/';
  }

  function buildFileUnits(nextFiles: File[]): FileImportUnit[] {
    return nextFiles.map((file) => ({
      file,
      filename: file.name,
      title: deriveTitleFromFilename(file.name)
    }));
  }

  function createFileExecutor(currentFolderPath?: string): ImportExecutor<FileImportUnit> {
    const folder = normalizeImportFolderPath(currentFolderPath);
    return async (unit) => {
      const format = importFormatOf(unit.filename);
      const created = await bookshelfWriter().importBook({
        title: format === 'epub' ? '' : unit.title,
        folder,
        file: unit.file,
        strategy: chosenStrategy(format)
      });
      return { id: created.id, format: created.format };
    };
  }

  function buildLocalPathUnits(localPaths: string[]): LocalPathImportUnit[] {
    return localPaths
      .map((localPath) => localPath.trim())
      .filter((localPath) => localPath.length > 0)
      .map((localPath) => {
        const filename = basenameFromPath(localPath);
        return { localPath, filename, title: deriveTitleFromFilename(filename) };
      });
  }

  function createLocalPathExecutor(currentFolderPath?: string): ImportExecutor<LocalPathImportUnit> {
    const folder = normalizeImportFolderPath(currentFolderPath);
    return async (unit) => {
      bookshelfWriter();
      const importFromPath = getPlatformCapabilities().importBookFromLocalPath;
      const strategy = chosenStrategy(importFormatOf(unit.filename));
      const result = strategy
        ? await importFromPath?.(unit.localPath, folder, JSON.stringify(strategy))
        : await importFromPath?.(unit.localPath, folder);
      if (result?.error) {
        throw new ApiError(result.error, { code: result.code, params: result.params });
      }
      if (!result?.id) {
        throw new Error('Import failed');
      }
      return { id: result.id, format: result.format };
    };
  }

  function unconvertedNotice(): string {
    const names = files.value
      .filter(({ filename, created }) => created?.format === 'file' && importFormatOf(filename) === 'fb2')
      .map(({ filename }) => filename);
    return names.length > 0
      ? t('libraryForms.importBook.results.notConverted', { count: names.length, files: names.join(', ') })
      : '';
  }

  function skippedNotice(): string {
    return skippedFiles.value.length > 0
      ? t('libraryForms.importBook.results.skipped', {
          count: skippedFiles.value.length,
          files: skippedFiles.value.join(', ')
        })
      : '';
  }

  function soleReadableId(): string | undefined {
    if (files.value.length !== 1) return undefined;
    const [{ filename, created }] = files.value;
    const readable = importFormatOf(filename) !== 'file' && isReadableFormat(created?.format);
    return readable ? created?.id : undefined;
  }

  function applyResultMessages(result: ImportSubmitResult): void {
    const { total, successCount, failedCount, cancelled } = result;

    if (cancelled) {
      success.value = successCount > 0
        ? t('libraryForms.importBook.results.partial', { count: successCount, total })
        : '';
      if (failedCount > 0) {
        error.value = t('libraryForms.importBook.errors.someFailed', { count: failedCount });
      } else if (successCount === 0) {
        error.value = t('libraryForms.importBook.errors.cancelled');
      } else {
        error.value = '';
      }
      return;
    }

    if (successCount === total) {
      success.value = total === 1
        ? t('libraryForms.importBook.results.one')
        : t('libraryForms.importBook.results.many', { count: successCount });
      error.value = '';
    } else if (successCount > 0) {
      success.value = t('libraryForms.importBook.results.partial', { count: successCount, total });
      error.value = t('libraryForms.importBook.errors.someFailed', { count: failedCount });
    } else {
      success.value = '';
      error.value = t('libraryForms.importBook.errors.allFailed');
    }
  }

  async function submit<T extends ImportUnit>(
    units: T[],
    executor: ImportExecutor<T>
  ): Promise<ImportSubmitResult | null> {
    if (submitting.value) {
      return null;
    }

    error.value = '';
    success.value = '';
    notice.value = '';

    if (units.length === 0) {
      error.value = t('libraryForms.importBook.errors.noFiles');
      return null;
    }

    files.value = toImportFileStates(units);
    return runUnfinished(units, executor);
  }

  async function retry(): Promise<ImportSubmitResult | null> {
    return canRetry.value && rerunUnfinished ? rerunUnfinished() : null;
  }

  async function runUnfinished<T extends ImportUnit>(
    units: T[],
    executor: ImportExecutor<T>
  ): Promise<ImportSubmitResult> {
    rerunUnfinished = () => runUnfinished(units, executor);
    error.value = '';
    success.value = '';
    notice.value = '';
    const pendingIndexes = units.map((_, index) => index).filter((index) => files.value[index].status !== 'success');
    files.value = files.value.map((item) =>
      item.status === 'success' ? item : { ...item, status: 'pending', error: '' }
    );
    controller = new AbortController();
    const signal = controller.signal;
    cancelRequested.value = false;
    submitting.value = true;

    let failedCount = 0;
    let cancelledCount = 0;

    try {
      for (const index of pendingIndexes) {
        if (signal.aborted) {
          files.value[index] = { ...files.value[index], status: 'cancelled', error: '' };
          cancelledCount += 1;
          continue;
        }

        files.value[index] = { ...files.value[index], status: 'importing', error: '' };

        try {
          const created = await executor(units[index], signal);
          files.value[index] = {
            ...files.value[index],
            status: 'success',
            error: '',
            created
          };
        } catch (err) {
          if (signal.aborted) {
            files.value[index] = { ...files.value[index], status: 'cancelled', error: '' };
            cancelledCount += 1;
          } else {
            files.value[index] = {
              ...files.value[index],
              status: 'failed',
              error: describeImportFailure(err, units[index].filename)
            };
            failedCount += 1;
          }
        }
      }

      const imported = files.value.filter(({ status }) => status === 'success');
      const successCount = imported.length;
      const result: ImportSubmitResult = {
        total: files.value.length,
        successCount,
        failedCount,
        cancelledCount,
        cancelled: cancelledCount > 0,
        firstImportedId: imported[0]?.created?.id,
        soleReadableId: soleReadableId()
      };
      applyResultMessages(result);
      notice.value = [unconvertedNotice(), skippedNotice()].filter(Boolean).join('\n');
      if (result.total > 1 && !result.cancelled) {
        notifyImportFinished('books', successCount, failedCount);
      }
      return result;
    } finally {
      submitting.value = false;
      cancelRequested.value = false;
      controller = null;
    }
  }

  async function submitFiles(currentFolderPath?: string): Promise<ImportSubmitResult | null> {
    if (submitting.value) return null;
    return submit(selectUnits(buildFileUnits(bookFiles.value)), createFileExecutor(currentFolderPath));
  }

  async function submitLocalPaths(
    localPaths: string[],
    currentFolderPath?: string
  ): Promise<ImportSubmitResult | null> {
    if (submitting.value) return null;
    return submit(selectUnits(buildLocalPathUnits(localPaths)), createLocalPathExecutor(currentFolderPath));
  }


  function abort(): void {
    if (!submitting.value) {
      return;
    }
    cancelRequested.value = true;
    controller?.abort();
  }

  return {
    bookFiles,
    files,
    skippedFiles,
    submitting,
    cancelRequested,
    canRetry,
    nothingToRetry,
    retry,
    success,
    error,
    notice,
    epubStrategy,
    epubOverridden,
    progress,
    setEpubStrategy,
    showDefaultEpubStrategy,
    setBookFiles,
    setLocalPaths,
    submit,
    submitFiles,
    submitLocalPaths,
    clearImportSelection,
    abort,
    reset
  };
}
