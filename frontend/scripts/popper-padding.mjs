import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { styleFiles } from './theme-colors.mjs';

const POPPER_CONTENT =
  /<((?:Select|DropdownMenu|DropdownMenuSub|ContextMenu|ContextMenuSub|Popover|Tooltip|HoverCard|Combobox)Content)\b([^>]*)>/g;

export async function findUnpaddedPoppers(base = '.') {
  const violations = [];
  for (const file of await styleFiles(base, 'src', /\.vue$/)) {
    const source = await readFile(join(base, file), 'utf8');
    for (const [, tag, attributes] of source.matchAll(POPPER_CONTENT)) {
      if (!attributes.includes(':collision-padding=')) violations.push(`${file}: <${tag}>`);
    }
  }
  return violations;
}
