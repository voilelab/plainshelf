import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { contrastRatio, findRawColors, findThemeViolations, findUndefinedTokens } from './theme-colors.mjs';

const DARK = `
  --bg: #11161d;
  --surface: #1a212b;
  --text: #e4e9f0;
  --text-secondary: #bac4d1;
  --muted: #95a1b2;
  --accent: #2f72db;
  --on-accent: #ffffff;
  --danger: #c93c37;
  --danger-text: #ffa198;
  --danger-soft: #3a1e20;
  --surface-subtle: #1e2631;
  --surface-sunken: #252e3a;
  --surface-strong: #2e3846;
  --button-bg: #222a35;
  --paper-sunken: #2a2722;
  --text-emphasis: #cbd3de;
  --focus-border: #5d93e6;
  --accent-text: #8cb6ff;
  --sidebar-active-bg: #3b3020;
  --sidebar-active-text: #e6c58a;
  --sidebar-hover-bg: #26221d;
  --sidebar-text: #cdc6ba;
  --sidebar-muted: #a8a195;
  --accent-soft: #1a2a43;
  --accent-tint: #203558;
  --danger-ink: #ffb4ab;
  --danger-strong: #8e2323;
  --success-text: #7ee2a0;
  --success-soft: #15301f;
  --info-text: #7cc7f2;
  --info-soft: #12293a;
  --warning-text: #f0b45b;
  --warning-soft: #362a14;
  --warning-strong: #8a3a12;
`;

const READER_DARK = `
  --reader-paper: #1e2024;
  --reader-ink: #dad5c8;
  --reader-heading: #ece6d8;
  --reader-ink-soft: #c4beb0;
  --reader-muted: #a7a194;
`;

function readerTokens(readerDark = READER_DARK) {
  return `
.reading-surface {
  --reader-paper: #fffdf7;
  --reader-ink: #2f2a22;
  --reader-heading: #3f3529;
  --reader-ink-soft: #4f4639;
  --reader-muted: #6b5f4a;
  --comic-bg: #181818;
}

.reading-surface[data-reader-theme='sepia'] {
  --reader-paper: #f6ecd5;
  --reader-ink: #3b2e1e;
  --reader-heading: #47371f;
  --reader-ink-soft: #57442c;
  --reader-muted: #6b5638;
}

.reading-surface[data-reader-theme='dark'] {${readerDark}}
`;
}

const LAVENDER = '  --accent: #6852bc;\n';
const LAVENDER_DARK = '  --accent: #7860d2;\n';

function paletteTokens(light = LAVENDER, dark = LAVENDER_DARK, systemDark = dark) {
  return `
:root[data-palette='lavender'] {${light}}

:root[data-palette='lavender'][data-theme='dark'] {${dark}}

@media (prefers-color-scheme: dark) {
  :root[data-palette='lavender']:not([data-theme]) {${systemDark}}
}
`;
}

function tokens(dark = DARK, systemDark = DARK, readerDark = READER_DARK, palette = paletteTokens()) {
  return `:root {
  --bg: #f4f6f8;
  --surface: #ffffff;
  --text: #142033;
  --text-secondary: #475569;
  --muted: #66758a;
  --accent: #1f6feb;
  --on-accent: #ffffff;
  --danger: #cf3d3d;
  --danger-text: #991b1b;
  --danger-soft: #fef2f2;
  --surface-subtle: #f8fafc;
  --surface-sunken: #f1f5f9;
  --surface-strong: #e2e8f0;
  --button-bg: #f9fbfd;
  --paper-sunken: #f1efe9;
  --text-emphasis: #334155;
  --focus-border: #2f7ae5;
  --accent-text: #1e3a8a;
  --sidebar-active-bg: #e3d7bf;
  --sidebar-active-text: #7a5418;
  --sidebar-hover-bg: #e9e1d1;
  --sidebar-text: #4f4a42;
  --sidebar-muted: #655e53;
  --accent-soft: #eff6ff;
  --accent-tint: #dbeafe;
  --danger-ink: #991b1b;
  --danger-strong: #7f1d1d;
  --success-text: #166534;
  --success-soft: #dcfce7;
  --info-text: #075985;
  --info-soft: #e0f2fe;
  --warning-text: #92400e;
  --warning-soft: #fef3c7;
  --warning-strong: #7c2d12;
  --z-modal: 80;
}

:root[data-theme='dark'] {${dark}}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {${systemDark}}
}

${palette}
${readerTokens(readerDark)}
body { background: var(--bg); }
`;
}

let base = null;

async function tree(files) {
  base = await mkdtemp(join(tmpdir(), 'theme-colors-'));
  for (const [path, source] of Object.entries({ 'src/styles.css': tokens(), ...files })) {
    await mkdir(dirname(join(base, path)), { recursive: true });
    await writeFile(join(base, path), source);
  }
  return base;
}

afterEach(async () => {
  if (base) await rm(base, { recursive: true, force: true });
  base = null;
});

describe('findRawColors', () => {
  it('accepts colors that only come from tokens', async () => {
    expect(await findRawColors(await tree({ 'src/a.css': '.a { color: var(--text); }' }))).toEqual([]);
  });

  it('reports a hex, an rgba and a named color in a component style', async () => {
    const found = await findRawColors(
      await tree({
        'src/components/A.vue': `<template><p class="a" /></template>
<style scoped>
.a { color: #fff; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.2); }
.b { background: color-mix(in srgb, var(--accent) 8%, white); white-space: nowrap; }
</style>`
      })
    );
    expect(found).toEqual([
      'src/components/A.vue: .a { color: #fff }',
      'src/components/A.vue: .a { box-shadow: 0 1px 2px rgba(15, 23, 42, 0.2) }',
      'src/components/A.vue: .b { background: color-mix(in srgb, var(--accent) 8%, white) }'
    ]);
  });

  it('allows channel tokens inside rgb()', async () => {
    const css = '.a { box-shadow: 0 1px 2px rgb(var(--shadow-rgb) / 0.2); }';
    expect(await findRawColors(await tree({ 'src/a.css': css }))).toEqual([]);
  });

  it('ignores colors in a component script and in comments', async () => {
    const vue = `<script setup>const ink = '#1a1a2e';</script>
<style>/* was #fff */ .a { color: var(--text); }</style>`;
    expect(await findRawColors(await tree({ 'src/A.vue': vue }))).toEqual([]);
  });

  it('reports a literal color on the reading surface', async () => {
    const css = '.reader-text { color: #3f3529; }';
    expect(await findRawColors(await tree({ 'src/features/reader/styles/r.css': css }))).toEqual([
      'src/features/reader/styles/r.css: .reader-text { color: #3f3529 }'
    ]);
  });

  it('allows reader token definitions on .reading-surface in the token file', async () => {
    expect(await findRawColors(await tree({}))).toEqual([]);
  });

  it('allows a literal only as a token definition in the token file', async () => {
    const found = await findRawColors(
      await tree({ 'src/other.css': ':root { --bg: #000000; }', 'src/styles.css': tokens() + '.x { --bg: #000; }' })
    );
    expect(found).toEqual(['src/other.css: :root { --bg: #000000 }', 'src/styles.css: .x { --bg: #000 }']);
  });
});

describe('findThemeViolations', () => {
  it('accepts complete, readable light and dark themes', async () => {
    expect(await findThemeViolations(await tree({}))).toEqual([]);
  });

  it('reports the system dark block drifting from the explicit one', async () => {
    const found = await findThemeViolations(
      await tree({ 'src/styles.css': tokens(DARK, DARK.replace('#e4e9f0', '#ffffff')) })
    );
    expect(found).toEqual([`:root:not([data-theme]) --text is "#ffffff", :root[data-theme='dark'] has "#e4e9f0"`]);
  });

  it('reports a light token with no dark value', async () => {
    const found = await findThemeViolations(await tree({ 'src/styles.css': tokens(DARK.replace(/ {2}--muted.*\n/, '')) }));
    expect(found).toContain(':root defines --muted with no dark value');
  });

  it('accepts a font token with no dark value', async () => {
    const css = tokens().replace('  --z-modal: 80;\n', "  --z-modal: 80;\n  --font-display: Georgia, serif;\n");
    expect(await findThemeViolations(await tree({ 'src/styles.css': css }))).toEqual([]);
  });

  it('reports dark body text below WCAG AA', async () => {
    const dim = DARK.replace('--text: #e4e9f0', '--text: #4a5361');
    const found = await findThemeViolations(await tree({ 'src/styles.css': tokens(dim, dim) }));
    expect(found.some((line) => line.startsWith('dark: --text #4a5361 on --bg'))).toBe(true);
  });

  it('reports an accent that disappears into the dark background', async () => {
    const dim = DARK.replace('--accent: #2f72db', '--accent: #1c2a40');
    const found = await findThemeViolations(await tree({ 'src/styles.css': tokens(dim, dim) }));
    expect(found.some((line) => line.startsWith('dark: --accent #1c2a40 on --bg'))).toBe(true);
  });

  it('reports a light focus ring too faint against the page', async () => {
    const found = await findThemeViolations(
      await tree({ 'src/styles.css': tokens().replace('--focus-border: #2f7ae5', '--focus-border: #6b9fe4') })
    );
    expect(found).toContain('light: --focus-border #6b9fe4 on --bg #f4f6f8 is 2.52:1, want at least 3:1');
  });

  it('reports status text below WCAG AA on its tinted background', async () => {
    const found = await findThemeViolations(
      await tree({ 'src/styles.css': tokens().replace('--success-text: #166534', '--success-text: #2f8f5b') })
    );
    expect(found).toContain('light: --success-text #2f8f5b on --success-soft #dcfce7 is 3.68:1, want at least 4.5:1');
  });
});

describe('book jackets', () => {
  it('reports a jacket its title is unreadable on', async () => {
    const jacket = (bg) => `  --jacket-1: ${bg};\n  --jacket-ink: #f6ecd9;\n`;
    const dark = DARK + jacket('#3b3656');
    const css = tokens(dark, dark).replace('  --z-modal: 80;\n', `${jacket('#c9b8a0')}  --z-modal: 80;\n`);
    const violations = await findThemeViolations(await tree({ 'src/styles.css': css }));
    expect(violations.some((line) => line.startsWith('light: --jacket-ink #f6ecd9 on --jacket-1 #c9b8a0'))).toBe(true);
  });
});

describe('findUndefinedTokens', () => {
  it('reports a var() naming a token nothing defines', async () => {
    const found = await findUndefinedTokens(
      await tree({ 'src/A.vue': '<style scoped>\n.a { outline: 2px solid var(--primary); }\n</style>' })
    );
    expect(found).toEqual(['src/A.vue: var(--primary) has no definition']);
  });

  it('accepts a token from the token file', async () => {
    expect(await findUndefinedTokens(await tree({ 'src/a.css': '.a { color: var(--text); }' }))).toEqual([]);
  });

  it('accepts a var() that carries its own fallback', async () => {
    expect(await findUndefinedTokens(await tree({ 'src/a.css': '.a { zoom: var(--app-zoom, 1); }' }))).toEqual([]);
  });

  it('accepts a token that script sets at runtime', async () => {
    const found = await findUndefinedTokens(
      await tree({
        'src/a.ts': "el.style.setProperty('--reader-font-size', '18px');",
        'src/a.css': '.a { font-size: var(--reader-font-size); }'
      })
    );
    expect(found).toEqual([]);
  });
});

describe('reader themes', () => {
  it('reports a reader theme missing a reader token', async () => {
    const found = await findThemeViolations(
      await tree({ 'src/styles.css': tokens(DARK, DARK, READER_DARK.replace(/ {2}--reader-muted.*\n/, '')) })
    );
    expect(found).toContain(".reading-surface[data-reader-theme='dark'] has no --reader-muted");
  });

  it('reports reader muted text below WCAG AA on its paper', async () => {
    const dim = READER_DARK.replace('--reader-muted: #a7a194', '--reader-muted: #4a4740');
    const found = await findThemeViolations(await tree({ 'src/styles.css': tokens(DARK, DARK, dim) }));
    expect(found.some((line) => line.startsWith('reader dark: --reader-muted #4a4740 on --reader-paper'))).toBe(
      true
    );
  });

  it('reports a missing reader theme block', async () => {
    const css = tokens().replace(/\.reading-surface\[data-reader-theme='sepia'\] \{[^}]*\}/, '');
    const found = await findThemeViolations(await tree({ 'src/styles.css': css }));
    expect(found).toEqual([
      "src/styles.css needs reader token blocks: .reading-surface[data-reader-theme='sepia']"
    ]);
  });
});

describe('palettes', () => {
  const found = async (...palette) =>
    findThemeViolations(await tree({ 'src/styles.css': tokens(DARK, DARK, READER_DARK, paletteTokens(...palette)) }));

  it('reports a palette color with no dark value', async () => {
    expect(await found(`${LAVENDER}  --muted: #6c6979;\n`)).toContain(
      ":root[data-palette='lavender'] defines --muted with no dark value"
    );
  });

  it('reports a palette whose system dark block drifts', async () => {
    expect(await found(LAVENDER, LAVENDER_DARK, '  --accent: #7a63d4;\n')).toEqual([
      `:root[data-palette='lavender']:not([data-theme]) --accent is "#7a63d4", :root[data-palette='lavender'][data-theme='dark'] has "#7860d2"`
    ]);
  });

  it('reports palette text below WCAG AA', async () => {
    const violations = await found('  --accent: #b3a4ec;\n');
    expect(violations.some((line) => line.startsWith('lavender light: --on-accent #ffffff on --accent #b3a4ec'))).toBe(true);
  });

  it('reports a missing palette block', async () => {
    const css = tokens(DARK, DARK, READER_DARK, '');
    const violations = await findThemeViolations(await tree({ 'src/styles.css': css }));
    expect(violations[0]).toContain("needs :root[data-palette='lavender']");
  });
});

describe('contrastRatio', () => {
  it('matches the WCAG extremes', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777', '#777777')).toBeCloseTo(1, 5);
  });
});

describe('shelf backdrop image strength', () => {
  function withStrongest(value) {
    return tokens().replace('  --z-modal: 80;\n', `  --content-backdrop-image-max: ${value};\n  --z-modal: 80;\n`);
  }

  it('accepts a strength text stays readable at over any image', async () => {
    expect(await findThemeViolations(await tree({ 'src/styles.css': withStrongest('0.1') }))).toEqual([]);
  });

  it('reports a strength that hides text on a black or white image', async () => {
    const found = await findThemeViolations(await tree({ 'src/styles.css': withStrongest('0.5') }));
    expect(found).toContainEqual(expect.stringContaining('light: --text-secondary over a #000000 image at 0.5'));
    expect(found).toContainEqual(expect.stringContaining('dark: --text-secondary over a #ffffff image at 0.5'));
  });
});

describe('shelf backdrop swatches', () => {
  function withSwatch(light, dark) {
    const darkBlock = DARK + dark;
    return tokens(darkBlock, darkBlock).replace(
      '  --z-modal: 80;\n',
      `${light}  --shelf-backdrop-scrim: rgb(233 237 242 / 0.7);\n  --z-modal: 80;\n`
    );
  }

  it('accepts swatches the sidebar text stays readable on', async () => {
    const css = withSwatch(
      '  --shelf-backdrop-sky: #dbe7f3;\n',
      '  --shelf-backdrop-sky: #182433;\n  --shelf-backdrop-scrim: rgb(13 17 23 / 0.72);\n'
    );
    expect(await findThemeViolations(await tree({ 'src/styles.css': css }))).toEqual([]);
  });

  it('reports sidebar text below WCAG AA on a dark swatch', async () => {
    const css = withSwatch(
      '  --shelf-backdrop-sky: #dbe7f3;\n',
      '  --shelf-backdrop-sky: #8a9bb0;\n  --shelf-backdrop-scrim: rgb(13 17 23 / 0.72);\n'
    );
    const found = await findThemeViolations(await tree({ 'src/styles.css': css }));
    expect(found).toContainEqual(expect.stringContaining('dark: --sidebar-muted #a8a195 on --shelf-backdrop-sky #8a9bb0'));
  });
});
