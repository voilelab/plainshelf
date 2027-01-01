import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { rules, styleSource } from './css-rules.mjs';
import { styleFiles, TOKEN_FILE } from './theme-colors.mjs';

const MOTION_EXCEPTIONS = [
  {
    file: 'src/features/library/components/BookCover.vue',
    selector: '.cover-spinner',
    property: 'animation',
    value: 'cover-spin 0.8s linear infinite',
    why: 'The rotation is the only sign that a cover is being fetched, so reduced motion must not freeze it.'
  }
];

const REDUCED_MOTION = /@media\s*\(prefers-reduced-motion:\s*reduce\)/;
const MOTION_PROPERTY = /^(?:-webkit-)?(?:transition|animation)(?:-|$)/;
const LITERAL_TIME = /(?<![\w.-])(?:\d+\.?\d*|\.\d+)m?s\b/i;
const LITERAL_EASING =
  /(?<![\w-])(?:ease(?:-in)?(?:-out)?|linear|step-start|step-end)(?![\w-])|\b(?:cubic-bezier|steps|linear)\(/i;

function declarations(body) {
  return [...body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)].map(([, property, value]) => ({
    property,
    value: value.trim().replace(/\s+/g, ' ')
  }));
}

function isMotionToken(file, selector, property) {
  return file === TOKEN_FILE && selector === ':root' && /^--(?:motion|ease)-/.test(property);
}

function isLiteral({ property, value }) {
  if (property.startsWith('--')) return LITERAL_TIME.test(value);
  return MOTION_PROPERTY.test(property) && (LITERAL_TIME.test(value) || LITERAL_EASING.test(value));
}

function isException(file, selector, { property, value }) {
  return MOTION_EXCEPTIONS.some(
    (exception) =>
      exception.file === file &&
      exception.selector === selector &&
      exception.property === property &&
      exception.value === value
  );
}

export async function findRawMotion(base = '.') {
  const violations = [];
  for (const file of await styleFiles(base)) {
    const css = styleSource(await readFile(join(base, file), 'utf8'), file);
    for (const { selector, body } of rules(css)) {
      for (const found of declarations(body)) {
        if (!isLiteral(found) || isMotionToken(file, selector, found.property)) continue;
        if (isException(file, selector, found)) continue;
        violations.push(`${file}: ${selector} { ${found.property}: ${found.value} }`);
      }
    }
  }
  return violations;
}

export async function findStaleMotionExceptions(base = '.') {
  const stale = [];
  for (const { file, selector, property, value } of MOTION_EXCEPTIONS) {
    const source = await readFile(join(base, file), 'utf8').catch(() => '');
    const live = rules(styleSource(source, file)).some(
      (rule) =>
        rule.selector === selector &&
        declarations(rule.body).some((found) => found.property === property && found.value === value)
    );
    if (!live) stale.push(`${file}: ${selector} { ${property}: ${value} } no longer exists`);
  }
  return stale;
}

function durationTokens(css) {
  return new Map(
    rules(css)
      .filter((rule) => rule.selector === ':root')
      .flatMap((rule) => declarations(rule.body))
      .filter(({ property }) => property.startsWith('--motion-'))
      .map(({ property, value }) => [property, value])
  );
}

export async function findReducedMotionGaps(base = '.') {
  const css = await readFile(join(base, TOKEN_FILE), 'utf8');
  const [normal, ...reduced] = css.split(REDUCED_MOTION);
  const zeroed = durationTokens(reduced.join(''));
  return [...durationTokens(normal).keys()]
    .filter((name) => zeroed.get(name) !== '0s')
    .map((name) => `${TOKEN_FILE}: ${name} is not 0s under prefers-reduced-motion`);
}
