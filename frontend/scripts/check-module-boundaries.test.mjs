import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { findViolations } from './check-module-boundaries.mjs';

let base = null;

/** Writes a `src` tree and returns what each rule found in it, rule order kept. */
async function check(files) {
  base = await mkdtemp(join(tmpdir(), 'boundaries-'));
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(base, path)), { recursive: true });
    await writeFile(join(base, path), source);
  }
  const results = await findViolations(base);
  return results.map(({ violations }) => violations);
}

afterEach(async () => {
  if (base) await rm(base, { recursive: true, force: true });
  base = null;
});

describe('findViolations', () => {
  it('reports nothing for shared code that keeps to its side', async () => {
    expect(
      await check({
        'src/utils/safeHtml.ts': "import createSanitizer from 'dompurify';\n",
        'src/features/reader/components/ReaderSafeHtml.vue':
          "<script setup lang=\"ts\">\nimport SafeHtml from '@/components/SafeHtml.vue';\n</script>\n"
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  // The repository writes named imports across several lines as often as one.
  // A pattern that stopped at the first newline reported every file below clean.
  it('catches a multiline import on either side of a boundary', async () => {
    expect(
      await check({
        'src/utils/probe.ts': [
          'import {',
          '  renderMarkdownBlocks',
          "} from '@/features/reader/utils/renderMarkdownBlocks';",
          'import {',
          '  Preferences',
          "} from '@capacitor/preferences';",
          ''
        ].join('\n')
      })
    ).toEqual([
      ['src/utils/probe.ts imports @capacitor/preferences'],
      ['src/utils/probe.ts imports @/features/reader/utils/renderMarkdownBlocks'],
      [],
      [],
      [],
      ['src/utils/probe.ts imports @/features/reader/utils/renderMarkdownBlocks'],
      []
    ]);
  });

  it('catches a multiline re-export and does not let a side-effect import hide one', async () => {
    expect(
      await check({
        'src/utils/reexport.ts': [
          'export type Marker = string;',
          'export {',
          '  renderMarkdownBlocks',
          "} from '@/features/reader/utils/renderMarkdownBlocks';",
          ''
        ].join('\n'),
        'src/utils/after.ts': [
          "import '@/styles.css';",
          'import {',
          '  Preferences',
          "} from '@capacitor/preferences';",
          ''
        ].join('\n')
      })
    ).toEqual([
      ['src/utils/after.ts imports @capacitor/preferences'],
      ['src/utils/reexport.ts imports @/features/reader/utils/renderMarkdownBlocks'],
      [],
      [],
      [],
      ['src/utils/reexport.ts imports @/features/reader/utils/renderMarkdownBlocks'],
      []
    ]);
  });

  it('leaves dynamic imports alone: they are how the router reaches both', async () => {
    expect(
      await check({
        'src/router.ts': [
          "import { createRouter } from 'vue-router';",
          "const ReaderPage = () => import('@/features/reader/pages/ReaderView.vue');",
          "const MobilePage = () => import('@/features/mobile/MobileHome.vue');",
          'export const routes = [ReaderPage, MobilePage, createRouter];',
          ''
        ].join('\n')
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  it('keeps the reader and the mobile shell free inside their own side', async () => {
    expect(
      await check({
        'src/features/reader/composables/useReader.ts':
          "import { renderMarkdownBlocks } from '@/features/reader/utils/renderMarkdownBlocks';\n",
        'src/shells/mobile/index.ts': "import { Preferences } from '@capacitor/preferences';\n"
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  it('honors the runtime.ts exemption without widening it', async () => {
    expect(
      await check({
        'src/platform/runtime.ts': [
          "import { Capacitor } from '@capacitor/core';",
          "import { Preferences } from '@capacitor/preferences';",
          'export const probe = [Capacitor, Preferences];',
          ''
        ].join('\n')
      })
    ).toEqual([['src/platform/runtime.ts imports @capacitor/preferences'], [], [], [], [], [], []]);
  });

  it('skips unit tests, which may import anything they exercise', async () => {
    expect(
      await check({
        'src/utils/probe.test.ts':
          "import { renderMarkdownBlocks } from '@/features/reader/utils/renderMarkdownBlocks';\n"
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  // The reader-launch rule: the launch preference lives only in useReaderLaunch,
  // so a page that points a link straight at /reader/:id bypasses it silently.
  it('flags a /reader/:id link a home card wires directly, with its line', async () => {
    expect(
      await check({
        'src/features/dashboard/components/RandomBook.vue': [
          '<template>',
          '  <RouterLink v-slot="{ href }" custom :to="`/reader/${book.id}`">',
          '    <a :href="href">Read</a>',
          '  </RouterLink>',
          '</template>',
          ''
        ].join('\n')
      })
    ).toEqual([[], [], [], ['src/features/dashboard/components/RandomBook.vue:2 points a link at /reader/:id'], [], [], []]);
  });

  it('flags a router.push target too, not only a RouterLink', async () => {
    expect(
      await check({
        'src/features/library/openReader.ts': [
          "import { useRouter } from 'vue-router';",
          'export function go(router, id) {',
          "  router.push('/reader/' + id);",
          '}',
          ''
        ].join('\n')
      })
    ).toEqual([[], [], [], ['src/features/library/openReader.ts:3 points a link at /reader/:id'], [], [], []]);
  });

  it('lets the launch path, the router and the shells name the route', async () => {
    expect(
      await check({
        'src/composables/useReaderLaunch.ts': 'export const to = { path: `/reader/${id}` };\n',
        'src/router.ts': "export const route = { path: '/reader/:id' };\n",
        'src/shells/reader/openBook.ts': 'export const to = `/reader/${id}`;\n',
        'src/shells/mobile/routerGuard.ts': "export const target = '/reader/' + id;\n"
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  it('does not mistake a comment that names the route for a link', async () => {
    expect(
      await check({
        'src/composables/useReaderLaunchPreference.ts': [
          '/**',
          " * 'in-window' navigates the current window in place to `/reader/:id`.",
          ' */',
          "export const mode = 'in-window';",
          ''
        ].join('\n'),
        'src/features/dashboard/components/RecentReading.vue': [
          '<template>',
          '  <!-- the read card links to `/reader/:id` via readerRoutePath -->',
          '  <a :href="readerRoutePath(id)">Read</a>',
          '</template>',
          ''
        ].join('\n')
      })
    ).toEqual([[], [], [], [], [], [], []]);
  });

  it('refuses the Wails bindings to the mobile stack only', async () => {
    expect(
      await check({
        'src/shells/mobile/index.ts': "import { callWails } from '@/api/wailsBindings';\n",
        'src/api/pcloud/probe.ts': "import { openDesktopReader } from '../desktop';\n",
        'src/providers/mobileConfig.ts': "import { openDesktopReader } from '../api/desktop';\n",
        'src/shells/mobile/pages/probe.ts': "import { callWails } from '../../../api/wailsBindings';\n",
        'src/shells/reader/openBook.ts': "import { callWails } from '@/api/wailsBindings';\n",
        'src/providers/wailsBookshelfProvider.ts': "import { addDesktopShelf } from '@/api/desktop';\n"
      })
    ).toEqual([
      [],
      [],
      [
        'src/api/pcloud/probe.ts imports ../desktop',
        'src/providers/mobileConfig.ts imports ../api/desktop',
        'src/shells/mobile/index.ts imports @/api/wailsBindings',
        'src/shells/mobile/pages/probe.ts imports ../../../api/wailsBindings'
      ],
      [],
      [],
      [],
      []
    ]);
  });

  it('loads the Wails v3 runtime only dynamically from the bindings', async () => {
    const results = await check({
      'src/api/wailsBindings.ts': "type R = typeof import('@wailsio/runtime');\nconst load = () => import('@wailsio/runtime');\n",
      'src/api/desktop.ts': "const load = () => import('@wailsio/runtime');\n",
      'src/storage/preferences.ts': "import { Call } from '@wailsio/runtime';\n",
      'src/shells/reader/index.ts': "import '@wailsio/runtime';\n",
      'src/platform/runtime.ts': "// '@wailsio/runtime' is not imported here\n"
    });
    expect(results.at(4)).toEqual([
      'src/api/desktop.ts references @wailsio/runtime',
      'src/shells/reader/index.ts imports @wailsio/runtime statically',
      'src/storage/preferences.ts imports @wailsio/runtime statically'
    ]);
  });

  it('refuses a static Wails v3 runtime import in the bindings too', async () => {
    const results = await check({
      'src/api/wailsBindings.ts': "import { Call } from '@wailsio/runtime';\n"
    });
    expect(results.at(4)).toEqual(['src/api/wailsBindings.ts imports @wailsio/runtime statically']);
  });

  it('refuses UI imports to every lower layer, types and side effects included', async () => {
    const results = await check({
      'src/api/client.ts': "import { reportIncident } from '@/composables/useErrorIncident';\n",
      'src/platform/shell.ts': "import '@/layouts/AppShell.vue';\n",
      'src/providers/embeddedPCloud.ts': "import { useX } from '../composables/useX';\n",
      'src/storage/readHistory/index.ts': "export { useX } from '../../features/library/useX';\n",
      'src/utils/icons.ts': "import type { IconName } from '@/components/icons/folderIcons';\n"
    });
    expect(results.at(5)).toEqual([
      'src/api/client.ts imports @/composables/useErrorIncident',
      'src/platform/shell.ts imports @/layouts/AppShell.vue',
      'src/providers/embeddedPCloud.ts imports ../composables/useX',
      'src/storage/readHistory/index.ts imports ../../features/library/useX',
      'src/utils/icons.ts imports @/components/icons/folderIcons'
    ]);
  });

  it('lets the UI layers import down and the lower layers import each other', async () => {
    const results = await check({
      'src/composables/useX.ts': "import { fetchJson } from '@/api/client';\n",
      'src/components/X.vue': "import { useX } from '@/composables/useX';\n",
      'src/providers/index.ts': "import { getShell } from '@/platform/shell';\nimport { ApiError } from '@/api/client';\n",
      'src/storage/x.ts': "const load = () => import('@/composables/useX');\n"
    });
    expect(results.at(5)).toEqual([]);
    expect(results.at(6)).toEqual([]);
  });

  it('refuses provider values, but not types, to api and platform', async () => {
    const results = await check({
      'src/api/mixed.ts':
        "import type { BookshelfProvider } from '@/providers/bookshelfProvider';\nimport { getShell } from '@/providers';\n",
      'src/api/pcloud/probe.ts': "import { getShell } from '../../providers/shell';\n",
      'src/api/inline.ts': "import { type RuntimeShell } from '@/providers/shell';\n",
      'src/platform/runtime.ts': "import '@/providers/index';\n",
      'src/platform/shell.ts':
        "import type { BookshelfProvider } from '@/providers/bookshelfProvider';\nexport type { Capabilities } from '@/providers/platformCapabilities';\n"
    });
    expect(results.at(6)).toEqual([
      'src/api/inline.ts imports @/providers/shell',
      'src/api/mixed.ts imports @/providers',
      'src/api/pcloud/probe.ts imports ../../providers/shell',
      'src/platform/runtime.ts imports @/providers/index'
    ]);
  });
});
