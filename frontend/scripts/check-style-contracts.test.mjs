import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  CONTRACTS,
  declaration,
  findViolations,
  ruleFor,
  rules,
  styleSource
} from './check-style-contracts.mjs';
import { findRawMotion, findReducedMotionGaps, MOTION_EXCEPTIONS } from './motion-tokens.mjs';
import { findUnpaddedPoppers } from './popper-padding.mjs';
import { findUndefinedTokens } from './theme-colors.mjs';

const SETTINGS_PAGE = 'src/features/settings/pages/SettingsPage.vue';
const READER_CSS = 'src/features/reader/styles/reader-content.css';
const MOBILE_READER = 'src/features/reader/components/MobileReaderView.vue';
const COMIC_READER = 'src/features/reader/components/ComicReaderView.vue';
const DASHBOARD_PAGE = 'src/features/dashboard/pages/DashboardPage.vue';
const LIBRARY_PAGE = 'src/features/library/pages/LibraryPage.vue';
const BOOK_DETAIL = 'src/features/library/components/BookDetail.vue';
const BOOK_CARD = 'src/components/BookCardView.vue';
const DIALOG = 'src/components/BaseDialog.vue';
const ALERT_DIALOG = 'src/components/BaseAlertDialog.vue';
const SOURCE_EDITOR = 'src/features/sources/pages/EditBookSourcesPage.vue';

const dialogStyle = (selector) => `<style scoped>
${selector} {
  top: calc(50% + env(safe-area-inset-top, 0px));
  left: calc(50% + env(safe-area-inset-left, 0px));
  max-width: calc(100vw - var(--safe-area-inline));
  max-height: calc(100vh - var(--safe-area-block));
}
</style>
`;

/** A tree that honours every contract, for a test to break one field of. */
function healthyTree() {
  return {
    'src/styles.css':
      ':focus-visible { outline: 2px solid var(--focus-border); }\n.reka-toast-danger { border-color: var(--danger); }\n' +
      '.notice-stack { right: env(safe-area-inset-right); bottom: env(safe-area-inset-bottom); left: env(safe-area-inset-left); }\n' +
      '#app:has(.mobile-tab-bar) .notice-stack { bottom: env(safe-area-inset-bottom); }',
    [SETTINGS_PAGE]: `<template>
  <TabsContent class="settings-tab-content">{{ label }}</TabsContent>
</template>

<style scoped>
.settings-tab-content {
  display: grid;
  gap: 16px;
}

/* .settings-tab-content[hidden] belongs here, not in the comment. */
.settings-tab-content[hidden] {
  display: none;
}
</style>
`,
    [MOBILE_READER]: `<template>
  <section class="mobile-reader-page"><button class="mobile-reader-tool" /></section>
</template>

<style scoped>
.mobile-reader-toolbar {
  padding: 8px;
}

.mobile-reader-tool {
  height: 44px;
  min-height: 44px;
}

.mobile-reader-page :deep(.reader-md-code) {
  touch-action: pan-x pan-y pinch-zoom;
}
</style>
`,
    [DASHBOARD_PAGE]: `<style scoped>
.dashboard-grid { display: grid; grid-template-columns: minmax(0, 1fr); }
</style>
`,
    [LIBRARY_PAGE]: `<style scoped>
.search-input { width: 180px; }

.search-input::-webkit-search-cancel-button { appearance: none; }
</style>
`,
    [BOOK_DETAIL]: `<style scoped>
.detail-title { font-family: var(--font-display); }
</style>
`,
    [BOOK_CARD]: `<style scoped>
.book-card-title { font-family: var(--font-display); }
</style>
`,
    [DIALOG]: dialogStyle('.base-dialog-content'),
    [ALERT_DIALOG]: dialogStyle('.base-alert-dialog-content'),
    [SOURCE_EDITOR]: `<style scoped>
.source-editor-page { padding: env(safe-area-inset-top, 0px) 0 0; }
</style>
`,
    [COMIC_READER]: `<style scoped>
.comic-viewport { overflow: auto; touch-action: pan-x pan-y pinch-zoom; }
</style>
`,
    [READER_CSS]: `.reader-text {
  font-family: var(--reader-font-family, Georgia, serif);
  font-size: var(--reader-font-size, 20px);
}

.reader-safe-html :deep(h1),
.reader-safe-html :deep(h2) {
  font-family: var(--reader-font-family, Georgia, serif);
}

.reader-safe-html :deep(.reader-md-inline-code) {
  font-family: 'SFMono-Regular', Consolas, monospace;
}
`
  };
}

let base = null;

async function writeTree(files) {
  base = await mkdtemp(join(tmpdir(), 'style-contracts-'));
  for (const [path, source] of Object.entries(files)) {
    if (source === null) {
      continue;
    }
    await mkdir(dirname(join(base, path)), { recursive: true });
    await writeFile(join(base, path), source);
  }
}

/** Writes a tree and returns what each contract found in it, contract order kept. */
async function check(overrides = {}) {
  await writeTree({ ...healthyTree(), ...overrides });
  const results = await findViolations(base);
  return Object.fromEntries(results.map(({ contract, violations }) => [contract.name, violations]));
}

afterEach(async () => {
  if (base) await rm(base, { recursive: true, force: true });
  base = null;
});

describe('findViolations', () => {
  it('rejects removal of the dynamically selected danger toast style', async () => {
    const found = await check({ 'src/styles.css': '.reka-toast { color: black; }' });
    expect(found['danger toasts retain their variant styling']).toEqual([
      'src/styles.css: no rule selects .reka-toast-danger'
    ]);
  });
  it('catches a focus ring that leaves the focus token', async () => {
    const found = await check({
      'src/styles.css':
        ':focus-visible { outline: 2px solid var(--accent); }\n.reka-toast-danger { border-color: var(--danger); }'
    });
    expect(found['keyboard focus shows a themed ring']).toEqual([
      'src/styles.css: :focus-visible outline is "2px solid var(--accent)", want /var\\(--focus-border\\)/'
    ]);
  });

  it('does not read a component focus rule as the global one', async () => {
    const found = await check({
      'src/styles.css':
        '.base-switch:focus-visible { outline: 2px solid var(--focus-border); }\n.reka-toast-danger { border-color: var(--danger); }'
    });
    expect(found['keyboard focus shows a themed ring']).toEqual(['src/styles.css: no rule selects :focus-visible']);
  });

  it('catches a book title with a literal font stack', async () => {
    const found = await check({
      [BOOK_DETAIL]: `<style scoped>\n.detail-title { font-family: Georgia, serif; }\n</style>\n`
    });
    expect(found['book detail title uses the display font']).toEqual([
      `${BOOK_DETAIL}: .detail-title font-family is "Georgia, serif", want /^var\\(--font-display\\)$/`
    ]);
  });

  it('reports nothing when every contract is honoured', async () => {
    expect(Object.values(await check()).flat()).toEqual([]);
  });

  it('catches a dashboard column that grows with its content', async () => {
    const found = await check({
      [DASHBOARD_PAGE]: '<style scoped>\n.dashboard-grid { grid-template-columns: 1fr; }\n</style>\n'
    });
    expect(found['dashboard cards fit a phone screen']).toEqual([
      `${DASHBOARD_PAGE}: .dashboard-grid grid-template-columns is "1fr", want /^minmax\\(0,\\s*1fr\\)$/`
    ]);
  });

  it('catches the native search clear button returning', async () => {
    const found = await check({ [LIBRARY_PAGE]: '<style scoped>\n.search-input { width: 180px; }\n</style>\n' });
    expect(found['library search has one clear button']).toEqual([
      `${LIBRARY_PAGE}: no rule selects .search-input::-webkit-search-cancel-button`
    ]);
  });

  it('reports a file it cannot read rather than passing it', async () => {
    const found = await check({ [SETTINGS_PAGE]: null });
    expect(found['hidden settings panels collapse']).toEqual([`${SETTINGS_PAGE} is missing`]);
  });

  it('catches the collapse rule being dropped', async () => {
    const tree = healthyTree();
    const found = await check({
      [SETTINGS_PAGE]: tree[SETTINGS_PAGE].replace(
        /\.settings-tab-content\[hidden\] \{[^}]*\}/,
        ''
      )
    });
    expect(found['hidden settings panels collapse']).toEqual([
      `${SETTINGS_PAGE}: no rule selects .settings-tab-content[hidden]`
    ]);
  });

  it('catches the collapse rule being weakened to another display', async () => {
    const tree = healthyTree();
    const found = await check({
      [SETTINGS_PAGE]: tree[SETTINGS_PAGE].replace(
        '.settings-tab-content[hidden] {\n  display: none;\n}',
        '.settings-tab-content[hidden] {\n  display: grid;\n}'
      )
    });
    expect(found['hidden settings panels collapse']).toHaveLength(1);
    expect(found['hidden settings panels collapse'][0]).toContain('display is "grid"');
  });

  it('catches a rule that keeps the selector but drops the declaration', async () => {
    const tree = healthyTree();
    const found = await check({
      [READER_CSS]: tree[READER_CSS].replace(
        'font-family: var(--reader-font-family, Georgia, serif);',
        'color: #2f2a22;'
      )
    });
    expect(found['body text follows the reading font']).toEqual([
      `${READER_CSS}: .reader-text declares no font-family`
    ]);
  });

  it('catches body text being pinned to a fixed family', async () => {
    const tree = healthyTree();
    const found = await check({
      [READER_CSS]: tree[READER_CSS].replace(
        'font-family: var(--reader-font-family, Georgia, serif);',
        'font-family: Georgia, serif;'
      )
    });
    expect(found['body text follows the reading font']).toHaveLength(1);
    expect(found['body text follows the reading font'][0]).toContain('font-family is "Georgia, serif"');
  });

  it('catches code reaching the reading font, even while it stays monospace', async () => {
    const tree = healthyTree();
    const found = await check({
      [READER_CSS]: tree[READER_CSS].replace(
        "font-family: 'SFMono-Regular', Consolas, monospace;",
        'font-family: var(--reader-font-family, monospace);'
      )
    });
    expect(found['code keeps a monospace stack']).toHaveLength(1);
    expect(found['code keeps a monospace stack'][0]).toContain('must not match');
  });
});

describe('the mobile reader contracts', () => {
  it('catches a code block that stops panning on its own axis', async () => {
    const tree = healthyTree();
    const found = await check({
      [MOBILE_READER]: tree[MOBILE_READER].replace(
        'touch-action: pan-x pan-y pinch-zoom;',
        'touch-action: pan-y pinch-zoom;'
      )
    });
    expect(found['a code block pans on its own axis']).toHaveLength(1);
  });

  it('catches a comic page that stops panning sideways', async () => {
    const tree = healthyTree();
    const found = await check({
      [COMIC_READER]: tree[COMIC_READER].replace('touch-action: pan-x pan-y pinch-zoom;', 'touch-action: pan-y pinch-zoom;')
    });
    expect(found['a zoomed comic page pans sideways']).toHaveLength(1);
  });

  // .mobile-reader-toolbar is declared first and contains the tool's own name,
  // so a substring match would read the toolbar's padding as the tool's floor.
  it('reads the tool floor off the tool, not off the toolbar', async () => {
    const tree = healthyTree();
    const found = await check({
      [MOBILE_READER]: tree[MOBILE_READER].replace('min-height: 44px;', 'min-height: 30px;')
    });
    expect(found['toolbar controls stay thumb-sized']).toHaveLength(1);
    expect(found['toolbar controls stay thumb-sized'][0]).toContain('"30px"');
  });
});

describe('floating menu padding', () => {
  it('names each popper content without a bound collision padding', async () => {
    await writeTree({
      'src/A.vue': '<template><SelectContent\n  :collision-padding="SELECT_SAFE_AREA_PADDING"\n/><MyContent /></template>',
      'src/B.vue': '<template><TooltipContent side="top" /></template>'
    });
    expect(await findUnpaddedPoppers(base)).toEqual(['src/B.vue: <TooltipContent>']);
  });

  it('holds for the app itself', async () => {
    expect(await findUnpaddedPoppers()).toEqual([]);
  });
});

describe('motion tokens', () => {
  async function rawMotion(css, file = 'src/a.css') {
    await writeTree({ [file]: css });
    return findRawMotion(base);
  }

  it.each([
    'transition: opacity 120ms',
    'transition: opacity .2s var(--ease-standard)',
    'transition: opacity var(--motion-fast) ease-out',
    'transition: opacity var(--motion-fast, 120ms)',
    'transition-delay: 50ms',
    'animation: slide var(--motion-loop) cubic-bezier(0.2, 0, 0, 1)',
    '--local-duration: 300ms'
  ])('rejects %s', async (declared) => {
    expect(await rawMotion(`.a { ${declared}; }`)).toEqual([`src/a.css: .a { ${declared} }`]);
  });

  it.each([
    'transition: opacity var(--motion-fast) var(--ease-standard)',
    'transition: none',
    'animation: ease-panel-2s var(--motion-loop) var(--ease-loop) infinite'
  ])('accepts %s', async (declared) => {
    expect(await rawMotion(`.a { ${declared}; }`)).toEqual([]);
  });

  it('reads multi-line transitions inside a media query of a .vue file', async () => {
    const source =
      '<style>\n@media (hover: hover) {\n.a {\n  transition:\n    opacity var(--motion-fast),\n    color 90ms;\n}\n}\n</style>';
    expect(await rawMotion(source, 'src/A.vue')).toEqual([
      'src/A.vue: .a { transition: opacity var(--motion-fast), color 90ms }'
    ]);
  });

  it('accepts token definitions on :root but not on the reading surface', async () => {
    expect(
      await rawMotion(':root { --motion-fast: 120ms; }\n.reading-surface { --motion-fast: 120ms; }', 'src/styles.css')
    ).toEqual(['src/styles.css: .reading-surface { --motion-fast: 120ms }']);
  });

  it('accepts an exception only with its listed value', async () => {
    const [{ file, selector, property, value }] = MOTION_EXCEPTIONS;
    const source = (declared) => `<style>\n${selector} { ${property}: ${declared}; }\n</style>`;
    expect(await rawMotion(source(value), file)).toEqual([]);
    await rm(base, { recursive: true, force: true });
    expect(await rawMotion(source(value.replace('0.8s', '3s')), file)).toHaveLength(1);
  });

  it('gives every exception a reason and a live declaration', async () => {
    for (const { file, selector, property, value, why } of MOTION_EXCEPTIONS) {
      const rule = ruleFor(styleSource(await readFile(file, 'utf8'), file), selector);
      expect(declaration(rule.body, property)).toBe(value);
      expect(why).toBeTruthy();
    }
  });

  it('catches a misspelled motion token', async () => {
    await writeTree({
      'src/styles.css': ':root { --motion-fast: 120ms; }\n.a { transition: opacity var(--motion-fsat); }'
    });
    expect(await findUndefinedTokens(base)).toEqual(['src/styles.css: var(--motion-fsat) has no definition']);
  });

  it('catches a duration token that reduced motion leaves running', async () => {
    await writeTree({
      'src/styles.css':
        ':root { --motion-fast: 120ms; --motion-slow: 200ms; }\n@media (prefers-reduced-motion: reduce) { :root { --motion-fast: 0s; } }'
    });
    expect(await findReducedMotionGaps(base)).toEqual([
      'src/styles.css: --motion-slow is not 0s under prefers-reduced-motion'
    ]);
  });
});

describe('rules', () => {
  it('descends into an at-rule block instead of reading it as a selector', () => {
    expect(
      rules('@media (max-width: 720px) {\n  .reader-text {\n    font-size: 18px;\n  }\n}')
    ).toEqual([{ selector: '.reader-text', body: '\n    font-size: 18px;\n  ' }]);
  });

  it('ignores comments, so a selector named in one is not mistaken for a rule', () => {
    expect(rules('/* .reader-text { font-family: serif; } */\n.other { color: red; }')).toEqual([
      { selector: '.other', body: ' color: red; ' }
    ]);
  });
});

describe('ruleFor', () => {
  it('matches a selector anywhere in a grouped selector list', () => {
    const rule = ruleFor('.a :deep(h1),\n.a :deep(h2) {\n  font-family: serif;\n}', ':deep(h2)');
    expect(rule?.selector).toContain(':deep(h1)');
  });

  it('returns null when nothing selects it', () => {
    expect(ruleFor('.a { color: red; }', '.b')).toBeNull();
  });

  // .mobile-reader-tool and .mobile-reader-toolbar are two rules with two jobs;
  // a substring match answers a contract about one with the other's body.
  it('does not answer a selector with a longer name that contains it', () => {
    const css = '.tool-bar {\n  padding: 8px;\n}\n\n.tool {\n  min-height: 44px;\n}\n';
    expect(ruleFor(css, '.tool')?.body).toContain('min-height');
  });

  it('still finds a selector nested inside a longer one', () => {
    const rule = ruleFor('.a :deep(h1) {\n  font-family: serif;\n}', ':deep(h1)');
    expect(rule?.selector).toBe('.a :deep(h1)');
  });
});

describe('declaration', () => {
  it('reads a value and stops at the semicolon', () => {
    expect(declaration(' display: none; gap: 16px; ', 'display')).toBe('none');
  });

  it('does not match a property that merely ends with the name', () => {
    expect(declaration(' background-color: red; ', 'color')).toBeNull();
  });

  it('returns null when the property is absent', () => {
    expect(declaration(' gap: 16px; ', 'display')).toBeNull();
  });
});

describe('styleSource', () => {
  it('reads only the style blocks of a .vue file', () => {
    const source = '<template>\n  <p>{{ x }}</p>\n</template>\n<style scoped>\n.a { color: red; }\n</style>\n';
    expect(styleSource(source, 'A.vue')).not.toContain('template');
    expect(styleSource(source, 'A.vue')).toContain('.a { color: red; }');
  });

  it('reads a .css file whole', () => {
    expect(styleSource('.a { color: red; }', 'a.css')).toBe('.a { color: red; }');
  });
});

describe('CONTRACTS', () => {
  it('names a reason for every contract, which is what the failure prints', () => {
    for (const contract of CONTRACTS) {
      expect(contract.why, contract.name).toBeTruthy();
    }
  });
});
