import { computed, onScopeDispose, ref, shallowRef } from 'vue';
import { bookshelfWriter, getBookshelfProvider } from '@/providers';
import {
  findExternalImages,
  linkDownloadedImages,
  type ExternalImage
} from '@/features/sources/utils/externalImages';

type ExternalImagesStep = 'closed' | 'confirm' | 'downloading' | 'result';
type ApplyError = 'changed' | 'apply' | 'unconfirmed' | null;
type StoreOutcome = 'stored' | 'refused' | 'unconfirmed';

interface DownloadedImage {
  name: string;
  blob: Blob;
}

interface FailedImage extends ExternalImage {
  code: string;
}

interface ExternalImagesTarget {
  bookId: string;
  sourceId: string;
  content: string;
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

function newAssetName(extension: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `web-${id}.${extension}`;
}

function failureCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'unknown';
}

async function storeContent({ bookId, sourceId }: ExternalImagesTarget, next: string): Promise<StoreOutcome> {
  try {
    await bookshelfWriter().updateSourceContent(bookId, sourceId, next);
    return 'stored';
  } catch {
    try {
      const saved = await getBookshelfProvider().getSourceContent(bookId, sourceId);
      return saved === next ? 'stored' : 'refused';
    } catch {
      return 'unconfirmed';
    }
  }
}

export function useExternalImages(onApplied: () => void) {
  const step = ref<ExternalImagesStep>('closed');
  const images = shallowRef<ExternalImage[]>([]);
  const processed = ref(0);
  const currentHost = ref('');
  const failures = shallowRef<FailedImage[]>([]);
  const downloadedCount = ref(0);
  const applying = ref(false);
  const applyError = ref<ApplyError>(null);

  let target: ExternalImagesTarget | null = null;
  let downloaded = new Map<string, DownloadedImage>();
  let abort: AbortController | null = null;

  const sites = computed(() => {
    const counts = new Map<string, number>();
    for (const { host } of images.value) counts.set(host, (counts.get(host) ?? 0) + 1);
    return [...counts].map(([host, count]) => ({ host, count })).sort((a, b) => b.count - a.count);
  });

  function open(next: ExternalImagesTarget): void {
    target = next;
    images.value = findExternalImages(next.content);
    resetDownloads();
    step.value = 'confirm';
  }

  function resetDownloads(): void {
    abort?.abort();
    abort = null;
    downloaded = new Map();
    downloadedCount.value = 0;
    processed.value = 0;
    failures.value = [];
    currentHost.value = '';
    applyError.value = null;
  }

  function close(): void {
    if (applying.value) return;
    resetDownloads();
    step.value = 'closed';
  }

  async function download(): Promise<void> {
    if (!target || step.value !== 'confirm') return;
    const { bookId, sourceId } = target;
    const run = new AbortController();
    abort = run;
    step.value = 'downloading';

    for (const image of images.value) {
      currentHost.value = image.host;
      try {
        const blob = await bookshelfWriter().fetchExternalImage(bookId, sourceId, image.url, run.signal);
        if (run.signal.aborted) return;
        const extension = EXTENSIONS[blob.type];
        if (!extension) throw Object.assign(new Error(blob.type), { code: 'EXTERNAL_IMAGE_UNSUPPORTED_TYPE' });
        downloaded.set(image.url, { name: newAssetName(extension), blob });
        downloadedCount.value = downloaded.size;
      } catch (error) {
        if (run.signal.aborted) return;
        failures.value = [...failures.value, { ...image, code: failureCode(error) }];
      }
      processed.value += 1;
    }
    step.value = 'result';
  }

  async function apply(): Promise<void> {
    if (!target || step.value !== 'result' || downloaded.size === 0 || applying.value) return;
    const { bookId, sourceId, content } = target;
    const stored: string[] = [];
    applying.value = true;
    applyError.value = null;

    try {
      if (await getBookshelfProvider().getSourceContent(bookId, sourceId) !== content) {
        applyError.value = 'changed';
        return;
      }
      for (const { name, blob } of downloaded.values()) {
        stored.push(name);
        await bookshelfWriter().putSourceAsset(bookId, sourceId, name, blob);
      }
      const names = new Map([...downloaded].map(([url, { name }]) => [url, name]));
      const outcome = await storeContent(target, linkDownloadedImages(content, names));
      if (outcome === 'unconfirmed') applyError.value = 'unconfirmed';
      if (outcome === 'refused') throw new Error('source content was not stored');
    } catch {
      applyError.value = 'apply';
      await Promise.allSettled(stored.map((name) => bookshelfWriter().deleteSourceAsset(bookId, sourceId, name)));
    } finally {
      applying.value = false;
    }

    if (applyError.value) return;
    close();
    onApplied();
  }

  onScopeDispose(() => abort?.abort());

  return {
    step,
    images,
    sites,
    processed,
    currentHost,
    failures,
    downloadedCount,
    applying,
    applyError,
    open,
    close,
    download,
    apply
  };
}
