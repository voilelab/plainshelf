<template>
  <!-- Vue 3.5.43 propagates parent scope IDs through component root subtrees (runtime-core setScopeId; cddcf736). -->
  <div class="reader-safe-html">
    <SafeHtml ref="safeHtml" class="reader-safe-html-content" :html="html" profile="reader" />
    <Teleport v-for="slot in imageSlots" :key="slot.image.token" :to="slot.target">
      <ReaderExternalImage v-if="slot.image.kind === 'external'" :book-id="bookId" :alt="slot.image.alt" />
      <ReaderAssetImage
        v-else
        :book-id="bookId"
        :source-id="sourceId"
        :name="slot.image.name"
        :alt="slot.image.alt"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref, shallowRef, watch } from 'vue';
import SafeHtml from '@/components/SafeHtml.vue';
import ReaderAssetImage from '@/features/reader/components/ReaderAssetImage.vue';
import ReaderExternalImage from '@/features/reader/components/ReaderExternalImage.vue';
import { startsWithVisibleIndent } from '@/features/reader/utils/firstLineIndent';
import type { ReaderMarkdownAsset } from '@/utils/renderMarkdownBlocks';

const props = defineProps<{
  html: string;
  images: ReaderMarkdownAsset[];
  bookId: string;
  sourceId: string;
}>();

const safeHtml = ref<InstanceType<typeof SafeHtml> | null>(null);
const imageSlots = shallowRef<Array<{ image: ReaderMarkdownAsset; target: HTMLSpanElement }>>([]);

function markSourceIndentedParagraphs(root: HTMLElement): void {
  for (const paragraph of root.querySelectorAll('p')) {
    if (startsWithVisibleIndent(paragraph.textContent ?? '')) {
      paragraph.classList.add('reader-paragraph--source-indented');
    }
  }
}

async function refreshRenderedHtml(): Promise<void> {
  await nextTick();
  const root = safeHtml.value?.root;
  if (!root) {
    imageSlots.value = [];
    return;
  }

  markSourceIndentedParagraphs(root);

  const candidates = Array.from(root.querySelectorAll<HTMLSpanElement>('span.reader-asset-slot'));
  imageSlots.value = props.images.flatMap((image) => {
    const target = candidates.find((candidate) => candidate.title === image.token);
    if (!target) return [];
    target.removeAttribute('title');
    target.dataset.readingStart = String(image.startOffset);
    target.dataset.readingEnd = String(image.endOffset);
    return [{ image, target }];
  });
}

onMounted(() => void refreshRenderedHtml());
watch([() => props.html, () => props.images], () => void refreshRenderedHtml(), { flush: 'post' });
</script>
