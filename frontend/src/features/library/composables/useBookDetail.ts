import { ref } from 'vue';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import { comicReadingPercent } from '@/utils/comicProgress';
import { resolveReadingFormat } from '@/utils/bookFormat';
import { buildMarkdownChapterList, type MarkdownChapterListItem } from '@/utils/markdownChapters';
import type { Book, ReadingProgress } from '@/types/book';
import { isFileFormat, isPagedFormat, type SourceMeta } from '@/types/source';
import { rememberedPdfPageCount } from '@/utils/pdfPageCounts';
import { connectionErrorKey } from '@/utils/connectionError';
import { t } from '@/i18n';

function readChapters(format: string, content: string | null): MarkdownChapterListItem[] {
  if (format !== 'md' || content === null) {
    return [];
  }

  try {
    return buildMarkdownChapterList(content);
  } catch {
    return [];
  }
}

export function useBookDetail(bookID: () => string) {
  const book = ref<Book | null>(null);
  const progress = ref<ReadingProgress | null>(null);
  const progressContentLength = ref<number | null>(null);
  const currentSource = ref<SourceMeta | null>(null);
  const sources = ref<SourceMeta[]>([]);
  const chapters = ref<MarkdownChapterListItem[]>([]);
  const loading = ref(false);
  const error = ref('');
  const deleting = ref(false);
  let fetchGeneration = 0;

  async function fetchSources(currentBookID: string): Promise<void> {
    let listed: SourceMeta[] = [];
    try {
      listed = await getBookshelfProvider().listSources(currentBookID);
    } catch {
      listed = [];
    }
    if (book.value?.id === currentBookID) sources.value = listed;
  }

  async function fetchDetail(): Promise<void> {
    const generation = ++fetchGeneration;
    loading.value = true;
    error.value = '';
    try {
      const currentBookID = bookID();
      const provider = getBookshelfProvider();
      const [bookData, progressData] = await Promise.all([
        provider.getBook(currentBookID),
        provider.getReadProgress(currentBookID)
      ]);
      const currentSourceData = bookData.current_source
        ? await provider.getSource(currentBookID, bookData.current_source).catch(() => null)
        : null;

      const format = resolveReadingFormat(currentSourceData?.format, bookData.format);
      const needsProgressContentLength =
        !isPagedFormat(format) && !isFileFormat(format) && progressData.percent === undefined && progressData.char_offset > 0;
      const bookContent = () =>
        provider.getBookContent(currentBookID).then(({ content }) => content);
      const sourceID = bookData.current_source ?? '';
      const pageList = format === 'images' && sourceID
        ? await provider.getSourcePages(currentBookID, sourceID).catch(() => null)
        : null;
      const contentText =
        needsProgressContentLength || format === 'md'
          ? await (sourceID
              ? provider.getSourceContent(currentBookID, sourceID).catch(bookContent)
              : bookContent()
            ).catch(() => null)
          : null;
      if (generation !== fetchGeneration) return;

      book.value = bookData;
      const pageCount = format === 'pdf' ? rememberedPdfPageCount(currentBookID, sourceID) : pageList?.pages.length;
      progress.value = isPagedFormat(format)
        ? {
            ...progressData,
            percent: pageCount && !progressData.unread ? comicReadingPercent(progressData.char_offset, pageCount) : undefined
          }
        : progressData;
      progressContentLength.value =
        needsProgressContentLength && contentText !== null ? contentText.length : null;
      currentSource.value = currentSourceData
        ? { ...currentSourceData, page_list: pageList ?? undefined }
        : null;
      chapters.value = readChapters(format, contentText);
      if (sources.value.length > 0 && !sources.value.some((source) => source.id === sourceID)) sources.value = [];
      void fetchSources(currentBookID);
    } catch (err) {
      if (generation !== fetchGeneration) return;
      book.value = null;
      progress.value = null;
      progressContentLength.value = null;
      currentSource.value = null;
      sources.value = [];
      chapters.value = [];
      const key = connectionErrorKey(err);
      error.value = key ? t(key) : err instanceof Error ? err.message : t('bookDetail.errors.loadFailed');
    } finally {
      if (generation === fetchGeneration) loading.value = false;
    }
  }

  async function removeBook(): Promise<boolean> {
    deleting.value = true;
    error.value = '';
    try {
      await bookshelfWriter().deleteBook(bookID());
      return true;
    } catch (err) {
      error.value = err instanceof Error ? err.message : t('bookDetail.errors.deleteFailed');
      deleting.value = false;
      return false;
    }
  }

  return {
    book,
    progress,
    progressContentLength,
    currentSource,
    sources,
    chapters,
    loading,
    error,
    deleting,
    fetchDetail,
    removeBook
  };
}
