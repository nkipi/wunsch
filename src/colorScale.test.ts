import { describe, expect, test } from 'vitest';
import css from './colors.css?raw';
import { NEUTRAL_FAMILIES, PERSON_FAMILIES, STATUS_FAMILIES, colorsCss, scale } from './colorScale';

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const families = [...NEUTRAL_FAMILIES, ...STATUS_FAMILIES, ...PERSON_FAMILIES];
const paper = scale(NEUTRAL_FAMILIES[0])[50];

describe('colour scale', () => {
  test('src/colors.css is up to date (run: node scripts/gen-colors.ts)', () => {
    expect(css).toBe(colorsCss());
  });

  test('the main yellow is the gold 300', () => {
    expect(contrast(scale(STATUS_FAMILIES[0])[300], '#ECCA53')).toBeLessThan(1.01);
  });

  test.each(families.map((f) => [f.name, f] as const))('%s: every step works for its role', (_, f) => {
    const s = scale(f);
    // Text and icons: 600 on white and on the paper background.
    expect(contrast(s[600], '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(s[600], paper)).toBeGreaterThanOrEqual(4.5);
    // Dark text on the family's own pale tints.
    expect(contrast(s[700], s[100])).toBeGreaterThanOrEqual(4.5);
    // Black text on tints and light fills.
    for (const step of [50, 100, 200, 300] as const) expect(contrast('#000000', s[step])).toBeGreaterThanOrEqual(7);
    // Steps get darker in order.
    const order = [50, 100, 200, 300, 400, 500, 600, 700, 800] as const;
    for (let i = 1; i < order.length; i++) expect(lum(s[order[i]])).toBeLessThan(lum(s[order[i - 1]]));
  });

  test('a step looks equally light in every family', () => {
    for (const step of [100, 300, 600] as const) {
      const ls = families.map((f) => lum(scale(f)[step]));
      expect(Math.max(...ls) / Math.min(...ls)).toBeLessThan(1.35);
    }
  });
});

describe('illustrations', () => {
  const svgs = import.meta.glob('./assets/illustrations/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  // Skin tones are the only colours outside the scale.
  const SKIN = ['#F2CBA8', '#C98B5F', '#6F4428'];
  const allowed = new Set([
    '#000000', '#FFFFFF', ...SKIN,
    // Green and red mean success and errors, so drawings keep away from them.
    ...[...NEUTRAL_FAMILIES, ...STATUS_FAMILIES.filter((f) => f.name === 'gold'), ...PERSON_FAMILIES].flatMap((f) =>
      Object.values(scale(f)),
    ),
  ]);

  test('use only palette colours, without the status green and red (plus black, white and skin tones)', () => {
    expect(Object.keys(svgs).length).toBeGreaterThan(0);
    for (const [file, svg] of Object.entries(svgs)) {
      for (const hex of svg.match(/#[0-9a-f]{6}\b/gi) ?? []) {
        expect(allowed.has(hex.toUpperCase()), `${file} uses ${hex}`).toBe(true);
      }
    }
  });
});
