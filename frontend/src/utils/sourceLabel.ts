import { t } from '@/i18n';
import type { SourceMeta } from '@/types/source';

export function sourceCreatedLabel(createdAt: string): string {
  const date = new Date(createdAt);
  return createdAt && !Number.isNaN(date.getTime()) ? date.toLocaleString() : '';
}

export function sourceFormatLabel(source: SourceMeta): string {
  return source.format?.toUpperCase() || t('sources.format.legacy');
}

export function sourceLabel(source: SourceMeta | undefined, fallbackId: string): string {
  if (!source) return fallbackId;
  const format = sourceFormatLabel(source);
  const created = sourceCreatedLabel(source.created_at);
  return created ? `${format} · ${created}` : `${format} · ${source.id}`;
}
