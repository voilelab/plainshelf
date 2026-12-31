export const FOLDER_DRAG_MIME = 'application/x-plainshelf-folder-path';

interface DraggedBooks {
  ids: string[];
  batch: boolean;
}

export function readDraggedBookIDs(dataTransfer: DataTransfer | null): DraggedBooks {
  if (!dataTransfer) return { ids: [], batch: false };
  const raw = dataTransfer.getData('application/x-plainshelf-book-ids');
  if (raw) {
    try {
      const ids = JSON.parse(raw);
      if (Array.isArray(ids)) return { ids: [...new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0))], batch: true };
    } catch {
    }
  }
  const single = dataTransfer.getData('application/x-plainshelf-book-id');
  return { ids: single ? [single] : [], batch: false };
}

export function isDragLeavingElement(event: DragEvent): boolean {
  const { currentTarget, relatedTarget } = event;
  return currentTarget instanceof Node && !(relatedTarget instanceof Node && currentTarget.contains(relatedTarget));
}
