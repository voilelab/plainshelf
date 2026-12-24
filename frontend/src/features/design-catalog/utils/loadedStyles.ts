const TOKEN_SCOPE = /:root|\.reading-surface/;
const CHANNELS = /^\d+ \d+ \d+$/;
const PAINT = /^(#|rgb|hsl|linear-gradient\(|radial-gradient\()/;

export interface ColorToken {
  name: string;
  paint: string;
}

function loadedStyleRules(): CSSStyleRule[] {
  const found: CSSStyleRule[] = [];
  const collect = (rules: CSSRuleList): void => {
    for (const rule of rules) {
      if ('selectorText' in rule) {
        found.push(rule as CSSStyleRule);
      } else if ('cssRules' in rule) {
        collect((rule as CSSGroupingRule).cssRules);
      }
    }
  };
  for (const sheet of document.styleSheets) collect(sheet.cssRules);
  return found;
}

function paintFor(name: string, value: string): string | null {
  if (CHANNELS.test(value)) return `rgb(var(${name}))`;
  return PAINT.test(value) ? `var(${name})` : null;
}

export function loadedColorTokens(): ColorToken[] {
  const tokens = new Map<string, ColorToken>();
  for (const { selectorText, style } of loadedStyleRules()) {
    if (!TOKEN_SCOPE.test(selectorText)) continue;
    for (const name of style) {
      if (!name.startsWith('--') || tokens.has(name)) continue;
      const paint = paintFor(name, style.getPropertyValue(name).trim());
      if (paint) tokens.set(name, { name, paint });
    }
  }
  return [...tokens.values()];
}

export function loadedFontSizes(): string[] {
  const sizes = new Set(loadedStyleRules().map(({ style }) => style.fontSize));
  return [...sizes]
    .filter((size) => size.endsWith('px'))
    .sort((a, b) => parseFloat(a) - parseFloat(b));
}
