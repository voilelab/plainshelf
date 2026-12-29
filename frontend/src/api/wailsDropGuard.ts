import { hasFileTransfer } from '@/utils/file';

// With EnableFileDrop off, @wailsio/runtime (window.ts) sets dropEffect to
// 'none' even for file drags the page accepted. Register this guard first.
export function guardFileDrops(root: HTMLElement): void {
  root.addEventListener('dragenter', keepAcceptedFileDrag);
  root.addEventListener('dragover', keepAcceptedFileDrag);
}

function keepAcceptedFileDrag(event: DragEvent): void {
  if (event.defaultPrevented && hasFileTransfer(event.dataTransfer)) {
    event.stopImmediatePropagation();
  }
}
