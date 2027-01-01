/**
 * Fails when a stylesheet stops honouring a rule the rest of the app depends on
 * but no test can observe.
 *
 * These four checks used to be `it(...)` blocks that read their own source file
 * with `readFileSync` and matched it with a regular expression. That is a lint
 * wearing a test's clothes: jsdom resolves no layout and applies no stylesheet,
 * so a unit test cannot answer "does this panel take a grid row" or "does code
 * keep a monospace stack" — and a test whose name promises a layout outcome
 * while its assertion proves a string is present in a file is worse than no
 * test, because it reads as coverage. Moving them here keeps exactly what they
 * checked and stops them claiming to be something else.
 *
 * A real answer needs a layout engine, which means an end-to-end case; that is
 * a budgeted slot (docs/development/testing-levels.md) and none of these earns
 * one. What they are worth is a cheap refusal to delete the rule by accident,
 * which is what this script is.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { rules, styleSource } from './css-rules.mjs';
import { findRawMotion, findReducedMotionGaps, findStaleMotionExceptions } from './motion-tokens.mjs';
import { findUnpaddedPoppers } from './popper-padding.mjs';
import { findRawColors, findThemeViolations, findUndefinedTokens } from './theme-colors.mjs';

/**
 * Each contract names one declaration that has to survive, the file it lives
 * in, and why. `must` is the pattern the value has to match; `mustNot` is the
 * one it may not.
 */
const CONTRACTS = [
  {
    name: 'danger toasts retain their variant styling',
    file: 'src/styles.css',
    selector: '.reka-toast-danger',
    property: 'border-color',
    must: /var\(--danger\)/,
    why: 'ToastHost builds this class from ToastVariant when a danger toast is raised.'
  },
  {
    name: 'notices clear the bottom system bar',
    file: 'src/styles.css',
    selector: '.notice-stack',
    property: 'bottom',
    must: /env\(safe-area-inset-bottom/,
    why: 'Android draws its navigation buttons over the WebView, on top of toasts and the error reference.'
  },
  {
    name: 'the error reference clears a system bar on the left',
    file: 'src/styles.css',
    selector: '.notice-stack',
    property: 'left',
    must: /env\(safe-area-inset-left/,
    why: 'In landscape the Android navigation buttons can sit on the left, on top of the error reference.'
  },
  {
    name: 'toasts clear a system bar on the right',
    file: 'src/styles.css',
    selector: '.notice-stack',
    property: 'right',
    must: /env\(safe-area-inset-right/,
    why: 'In landscape the Android navigation buttons can sit on the right, on top of the dismiss button.'
  },
  {
    name: 'notices clear the system bar above the tab bar',
    file: 'src/styles.css',
    selector: '#app:has(.mobile-tab-bar) .notice-stack',
    property: 'bottom',
    must: /env\(safe-area-inset-bottom/,
    why: 'The tab bar grows by the bottom inset, so a notice above it has to move up by the same amount.'
  },
  {
    name: 'BaseDialog fits between the top and bottom system bars',
    file: 'src/components/BaseDialog.vue',
    selector: '.base-dialog-content',
    property: 'max-height',
    must: /var\(--safe-area-block\)/,
    why: 'Android draws its status and navigation bars over the WebView, on top of the dialog buttons.'
  },
  {
    name: 'BaseDialog fits beside a system bar on either side',
    file: 'src/components/BaseDialog.vue',
    selector: '.base-dialog-content',
    property: 'max-width',
    must: /var\(--safe-area-inline\)/,
    why: 'In landscape the Android navigation buttons sit on the left or right, on top of the dialog.'
  },
  {
    name: 'BaseDialog is centered between the top and bottom system bars',
    file: 'src/components/BaseDialog.vue',
    selector: '.base-dialog-content',
    property: 'top',
    must: /env\(safe-area-inset-top/,
    why: 'Centering on the full screen pushes a tall dialog under the larger of the two bars.'
  },
  {
    name: 'BaseDialog is centered beside a system bar on either side',
    file: 'src/components/BaseDialog.vue',
    selector: '.base-dialog-content',
    property: 'left',
    must: /env\(safe-area-inset-left/,
    why: 'Centering on the full screen pushes a wide dialog under the navigation buttons in landscape.'
  },
  {
    name: 'BaseAlertDialog fits between the top and bottom system bars',
    file: 'src/components/BaseAlertDialog.vue',
    selector: '.base-alert-dialog-content',
    property: 'max-height',
    must: /var\(--safe-area-block\)/,
    why: 'Android draws its status and navigation bars over the WebView, on top of the dialog buttons.'
  },
  {
    name: 'BaseAlertDialog fits beside a system bar on either side',
    file: 'src/components/BaseAlertDialog.vue',
    selector: '.base-alert-dialog-content',
    property: 'max-width',
    must: /var\(--safe-area-inline\)/,
    why: 'In landscape the Android navigation buttons sit on the left or right, on top of the dialog.'
  },
  {
    name: 'BaseAlertDialog is centered between the top and bottom system bars',
    file: 'src/components/BaseAlertDialog.vue',
    selector: '.base-alert-dialog-content',
    property: 'top',
    must: /env\(safe-area-inset-top/,
    why: 'Centering on the full screen pushes a tall dialog under the larger of the two bars.'
  },
  {
    name: 'BaseAlertDialog is centered beside a system bar on either side',
    file: 'src/components/BaseAlertDialog.vue',
    selector: '.base-alert-dialog-content',
    property: 'left',
    must: /env\(safe-area-inset-left/,
    why: 'Centering on the full screen pushes a wide dialog under the navigation buttons in landscape.'
  },
  {
    name: 'the source editor clears the system bars',
    file: 'src/features/sources/pages/EditBookSourcesPage.vue',
    selector: '.source-editor-page',
    property: 'padding',
    must: /env\(safe-area-inset-top/,
    why: 'The page fills the screen without MainLayout, so nothing else moves its back button below the status bar.'
  },
  {
    name: 'keyboard focus shows a themed ring',
    file: 'src/styles.css',
    selector: ':focus-visible',
    property: 'outline',
    must: /var\(--focus-border\)/,
    why: 'theme-colors.mjs checks --focus-border against every surface; a ring in another color escapes that check.'
  },
  {
    name: 'hidden settings panels collapse',
    file: 'src/features/settings/pages/SettingsPage.vue',
    selector: '.settings-tab-content[hidden]',
    property: 'display',
    must: /\bnone\b/,
    why:
      'Reka keeps every tab panel in the DOM and only sets `hidden`. The author rule on ' +
      '.settings-tab-content outranks the user-agent `[hidden]` default, so without this pairing ' +
      'each inactive panel stays a grid item — its gap shifts the visible panel, and with ' +
      'unmount-on-hide off it renders its retained content in full.'
  },
  {
    name: 'body text follows the reading font',
    file: 'src/features/reader/styles/reader-content.css',
    selector: '.reader-text',
    property: 'font-family',
    must: /var\(--reader-font-family/,
    why: 'ReaderView sets --reader-font-family from getReaderFontFamily; body text has to read it.'
  },
  {
    name: 'headings follow the reading font',
    file: 'src/features/reader/styles/reader-content.css',
    selector: ':deep(h1)',
    property: 'font-family',
    must: /var\(--reader-font-family/,
    why: 'A heading on a different family than its body text is the bug this pins.'
  },
  {
    name: 'body text follows the reading font size',
    file: 'src/features/reader/styles/reader-content.css',
    selector: '.reader-text',
    property: 'font-size',
    must: /var\(--reader-font-size/,
    why:
      'The reader sets --reader-font-size from the device default and the font-size controls; ' +
      'a fixed size here would leave both doing nothing.'
  },
  {
    name: 'a code block pans on its own axis',
    file: 'src/features/reader/components/MobileReaderView.vue',
    selector: ':deep(.reader-md-code)',
    property: 'touch-action',
    must: /\bpan-x\b/,
    why:
      'A wide code block scrolls sideways inside the page. Without pan-x the browser hands the ' +
      'horizontal drag to the reader, which turns the chapter instead of scrolling the code.'
  },
  {
    name: 'a zoomed comic page pans sideways',
    file: 'src/features/reader/components/ComicReaderView.vue',
    selector: '.comic-viewport',
    property: 'touch-action',
    must: /\bpan-x\b/,
    why:
      'Fit width and zoom make a page wider than the screen. Without pan-x a horizontal drag ' +
      'cannot scroll the page, and the left or right part of it stays out of reach on touch.'
  },
  {
    name: 'toolbar controls stay thumb-sized',
    file: 'src/features/reader/components/MobileReaderView.vue',
    selector: '.mobile-reader-tool',
    property: 'min-height',
    must: /\b44px\b/,
    why: 'Five controls share a 320px-wide toolbar; the floor is what stops them being squeezed under a thumb.'
  },
  {
    name: 'dashboard cards fit a phone screen',
    file: 'src/features/dashboard/pages/DashboardPage.vue',
    selector: '.dashboard-grid',
    property: 'grid-template-columns',
    must: /^minmax\(0,\s*1fr\)$/,
    why:
      'A bare 1fr track cannot shrink below its content, so the horizontal book lists widen every ' +
      'card past the screen edge instead of scrolling.'
  },
  {
    name: 'library search has one clear button',
    file: 'src/features/library/pages/LibraryPage.vue',
    selector: '.search-input::-webkit-search-cancel-button',
    property: 'appearance',
    must: /\bnone\b/,
    why:
      'Chromium and WebKit draw their own clear button in a type="search" input. It empties the ' +
      'field but not the committed search, so beside .search-clear-btn it looks the same and ' +
      'leaves the list filtered.'
  },
  {
    name: 'book detail title uses the display font',
    file: 'src/features/library/components/BookDetail.vue',
    selector: '.detail-title',
    property: 'font-family',
    must: /^var\(--font-display\)$/,
    why: 'Page and book titles share one serif stack through --font-display; a literal stack here drifts from the rest.'
  },
  {
    name: 'book card title uses the display font',
    file: 'src/components/BookCardView.vue',
    selector: '.book-card-title',
    property: 'font-family',
    must: /^var\(--font-display\)$/,
    why: 'Book cards are meant to match the detail page title; a literal stack here drifts from it.'
  },
  {
    name: 'code keeps a monospace stack',
    file: 'src/features/reader/styles/reader-content.css',
    selector: '.reader-md-inline-code',
    property: 'font-family',
    must: /\bmonospace\b/,
    mustNot: /--reader-font-family/,
    why: 'A proportional reading font mangles indentation, so code must not reach the variable.'
  }
];

/**
 * Returns the first rule whose selector list names `selector`, or null. The
 * match is on a whole name rather than a substring: `.mobile-reader-tool` must
 * not be answered by `.mobile-reader-toolbar`, which is a different rule with a
 * different job. A named selector may still sit inside a longer one
 * (`:deep(h1)` within `.reader-safe-html :deep(h1)`), which is why this is not
 * simply an equality test.
 */
function ruleFor(css, selector) {
  return rules(css).find((rule) => rule.selector.split(',').some((part) => names(part, selector))) ?? null;
}

/** True when `selector` appears in `part` bounded by something that is not part of a name. */
function names(part, selector) {
  const isNameChar = (char) => char !== undefined && /[A-Za-z0-9_-]/.test(char);
  let from = 0;
  for (;;) {
    const at = part.indexOf(selector, from);
    if (at < 0) {
      return false;
    }
    if (!isNameChar(part[at - 1]) && !isNameChar(part[at + selector.length])) {
      return true;
    }
    from = at + 1;
  }
}

/** Returns the declared value of `property`, or null when it is not declared. */
function declaration(body, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = body.match(new RegExp(`(?:^|;)\\s*${escaped}\\s*:([^;]*)`));
  return match ? match[1].trim() : null;
}

/** Checks every contract against `base` and returns one entry per contract. */
async function findViolations(base = '.') {
  const results = [];

  for (const contract of CONTRACTS) {
    const violations = [];
    let source = null;
    try {
      source = await readFile(join(base, contract.file), 'utf8');
    } catch {
      violations.push(`${contract.file} is missing`);
    }

    if (source !== null) {
      const rule = ruleFor(styleSource(source, contract.file), contract.selector);
      const value = rule && declaration(rule.body, contract.property);

      if (rule === null) {
        violations.push(`${contract.file}: no rule selects ${contract.selector}`);
      } else if (value === null) {
        violations.push(`${contract.file}: ${contract.selector} declares no ${contract.property}`);
      } else {
        if (!contract.must.test(value)) {
          violations.push(
            `${contract.file}: ${contract.selector} ${contract.property} is "${value}", want ${contract.must}`
          );
        }
        if (contract.mustNot?.test(value)) {
          violations.push(
            `${contract.file}: ${contract.selector} ${contract.property} is "${value}", which must not match ${contract.mustNot}`
          );
        }
      }
    }

    results.push({ contract, violations });
  }

  return results;
}

async function main() {
  const results = await findViolations();
  let failed = false;

  for (const { contract, violations } of results) {
    if (violations.length === 0) {
      continue;
    }

    failed = true;
    console.error(`Style contract broken: ${contract.name}\n`);
    for (const violation of violations) {
      console.error(`  ${violation}`);
    }
    console.error(`\n${contract.why}\n`);
  }

  const rawColors = await findRawColors();
  if (rawColors.length > 0) {
    failed = true;
    console.error('Style contract broken: interface colors come from theme tokens\n');
    for (const violation of rawColors) {
      console.error(`  ${violation}`);
    }
    console.error(
      '\nUse a token from src/styles.css, or add one there with a light and a dark value.\n'
    );
  }

  const rawMotion = await findRawMotion();
  if (rawMotion.length > 0) {
    failed = true;
    console.error('Style contract broken: durations and easings come from motion tokens\n');
    for (const violation of rawMotion) {
      console.error(`  ${violation}`);
    }
    console.error('\nUse a --motion-* and an --ease-* token from src/styles.css.\n');
  }

  const staleMotionExceptions = await findStaleMotionExceptions();
  if (staleMotionExceptions.length > 0) {
    failed = true;
    console.error('Style contract broken: every motion exception matches a live declaration\n');
    for (const violation of staleMotionExceptions) {
      console.error(`  ${violation}`);
    }
    console.error('\nUpdate or remove the entry in MOTION_EXCEPTIONS (scripts/motion-tokens.mjs).\n');
  }

  const reducedMotionGaps = await findReducedMotionGaps();
  if (reducedMotionGaps.length > 0) {
    failed = true;
    console.error('Style contract broken: reduced motion turns every duration token off\n');
    for (const violation of reducedMotionGaps) {
      console.error(`  ${violation}`);
    }
    console.error('');
  }

  const undefinedTokens = await findUndefinedTokens();
  if (undefinedTokens.length > 0) {
    failed = true;
    console.error('Style contract broken: every var() names a defined token\n');
    for (const violation of undefinedTokens) {
      console.error(`  ${violation}`);
    }
    console.error('\nAn undefined var() makes the declaration invalid, and the browser drops it silently.\n');
  }

  const themeViolations = await findThemeViolations();
  if (themeViolations.length > 0) {
    failed = true;
    console.error('Style contract broken: the light and dark themes are complete and readable\n');
    for (const violation of themeViolations) {
      console.error(`  ${violation}`);
    }
    console.error('');
  }

  const unpaddedPoppers = await findUnpaddedPoppers();
  if (unpaddedPoppers.length > 0) {
    failed = true;
    console.error('Style contract broken: floating menus stay clear of the system bars\n');
    for (const violation of unpaddedPoppers) {
      console.error(`  ${violation}`);
    }
    console.error('\nPass :collision-padding from src/utils/safeArea.ts.\n');
  }

  if (failed) {
    process.exit(1);
  }

  console.log(`Style contracts OK (${CONTRACTS.length} contracts, theme colors, motion tokens).`);
}

await main();
