import { computed, effectScope, shallowRef, watch, type CSSProperties } from 'vue';
import { useShelvesStore } from '@/composables/useShelvesStore';
import {
  DEFAULT_SHELF_BACKDROP_DISPLAY,
  createShelfBackdropStorage,
  type ShelfBackdrop,
  type ShelfBackdropDisplay,
  type ShelfBackdropFill,
  type ShelfBackdropPlacement,
  type ShelfBackdropSwatch
} from '@/storage/shelfBackdrops';
import { t } from '@/i18n';

export const SHELF_BACKDROP_MAX_IMAGE_BYTES = 8 * 1024 * 1024;

type ShownBackdrop = ShelfBackdrop & { url?: string };

const storage = createShelfBackdropStorage();
const shown = shallowRef<ShownBackdrop | null>(null);
let loadSeq = 0;
let started = false;

function show(backdrop: ShelfBackdrop | null): void {
  const previous = shown.value;
  if (previous?.kind === 'image' && backdrop?.kind === 'image' && previous.image === backdrop.image) {
    shown.value = { ...backdrop, url: previous.url };
    return;
  }
  if (previous?.url) URL.revokeObjectURL(previous.url);
  shown.value =
    backdrop?.kind === 'image' ? { ...backdrop, url: URL.createObjectURL(backdrop.image) } : backdrop;
}

async function load(shelfID: string): Promise<void> {
  const seq = ++loadSeq;
  let backdrop: ShelfBackdrop | null = null;
  if (shelfID) {
    try {
      backdrop = await storage.get(shelfID);
    } catch (err) {
      console.error('Failed to load shelf backdrop:', err);
    }
  }
  if (seq === loadSeq) show(backdrop);
}

function start(): void {
  if (started) return;
  started = true;
  const { selectedShelfID } = useShelvesStore();
  effectScope(true).run(() => watch(selectedShelfID, (id) => void load(id), { immediate: true }));
}

function isQuotaError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'QuotaExceededError';
}

async function save(backdrop: ShelfBackdrop | null): Promise<void> {
  const { selectedShelfID } = useShelvesStore();
  const shelfID = selectedShelfID.value;
  if (!shelfID) return;
  if (backdrop?.kind === 'image') {
    if (!backdrop.image.type.startsWith('image/')) {
      throw new Error(t('library.backdrop.notImage'));
    }
    if (backdrop.image.size > SHELF_BACKDROP_MAX_IMAGE_BYTES) {
      throw new Error(t('library.backdrop.tooLarge', { max: SHELF_BACKDROP_MAX_IMAGE_BYTES / 1024 / 1024 }));
    }
  }
  const seq = ++loadSeq;
  try {
    if (backdrop) await storage.set(shelfID, backdrop);
    else await storage.delete(shelfID);
  } catch (err) {
    console.error('Failed to save shelf backdrop:', err);
    if (seq === loadSeq) await load(shelfID);
    throw new Error(isQuotaError(err) ? t('library.backdrop.quotaExceeded') : t('library.backdrop.saveFailed'));
  }
  if (seq === loadSeq) show(backdrop);
}

function toRecord({ url: _url, ...backdrop }: ShownBackdrop): ShelfBackdrop {
  return backdrop;
}

function saveFill(fill: ShelfBackdropFill): Promise<void> {
  const { placement, strength } = shown.value ?? DEFAULT_SHELF_BACKDROP_DISPLAY;
  return save({ ...fill, placement, strength });
}

function previewDisplay(display: Partial<ShelfBackdropDisplay>): void {
  if (shown.value) shown.value = { ...shown.value, ...display };
}

async function saveDisplay(display: Partial<ShelfBackdropDisplay>): Promise<void> {
  previewDisplay(display);
  if (shown.value) await save(toRecord(shown.value));
}

const inContent = computed(() => shown.value !== null && shown.value.placement !== 'sidebar');

const layoutClass = computed(() =>
  shown.value && shown.value.placement !== 'content' ? `shelf-backdrop-${shown.value.kind}` : ''
);

const contentClass = computed(() => (inContent.value ? 'shelf-backdrop-content' : ''));

const layoutStyle = computed<CSSProperties>(() => {
  const value = shown.value;
  if (!value) return {};
  const strength = value.strength / 100;
  if (value.kind === 'color') {
    const color = `var(--shelf-backdrop-${value.swatch})`;
    return {
      '--shelf-backdrop-color': color,
      ...(inContent.value && { '--content-backdrop-fill': color, '--content-backdrop-opacity': `${strength}` })
    };
  }
  const image = `url("${value.url}")`;
  return {
    '--shelf-backdrop-image': image,
    ...(inContent.value && {
      '--content-backdrop-fill': `${image} center / cover no-repeat`,
      '--content-backdrop-opacity': `calc(${strength} * var(--content-backdrop-image-max))`
    })
  };
});

export function useShelfBackdrop() {
  start();
  return {
    current: computed(() => shown.value),
    layoutClass,
    contentClass,
    layoutStyle,
    setColor: (swatch: ShelfBackdropSwatch) => saveFill({ kind: 'color', swatch }),
    setImage: (image: Blob) => saveFill({ kind: 'image', image }),
    setPlacement: (placement: ShelfBackdropPlacement) => saveDisplay({ placement }),
    setStrength: (strength: number) => saveDisplay({ strength }),
    previewStrength: (strength: number) => previewDisplay({ strength }),
    clear: () => save(null)
  };
}
