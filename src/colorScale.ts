/**
 * One shade scale for every colour in the app, made in OKLCH.
 *
 * Every colour family (the status colours and the person/group hues) has the
 * same steps, and a step means the same lightness in every family, so a
 * "600" red and a "600" blue look equally dark. Only the hue and how colourful
 * the family is change. Chroma is lowered where a screen can't show it.
 *
 * Roles of the steps:
 *   50–200  pale tints: backgrounds, hover areas, group colours (50)
 *   300     light fill, the same lightness as the main yellow (person colours)
 *   400–500 fuller fills (the base of green and red, which are darker by nature)
 *   600     text and icons on white or paper (at least 4.5:1)
 *   700–800 text on tints, hover/pressed text
 *
 * Run `node scripts/gen-colors.ts` after changing anything here; it rewrites
 * `src/colors.css` and the docs (docs/colors.md, docs/palette.svg), and a test
 * fails if colors.css is out of date.
 */

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800] as const;
export type Step = (typeof STEPS)[number];

const LIGHTNESS: Record<Step, number> = {
  50: 0.97,
  100: 0.94,
  200: 0.9,
  300: 0.846, // the main yellow's lightness
  400: 0.78,
  500: 0.66,
  600: 0.49,
  700: 0.42,
  800: 0.34,
};

/** Share of the family's chroma at each step: tints are softer, dark text a bit calmer. */
const CHROMA_SHARE: Record<Step, number> = {
  50: 0.3,
  100: 0.5,
  200: 0.75,
  300: 1,
  400: 1,
  500: 1,
  600: 0.95,
  700: 0.85,
  800: 0.75,
};

export type Family = { name: string; hue: number; chroma: number; base: Step };

/** Reserved for status. Never used for people or groups. */
export const STATUS_FAMILIES: Family[] = [
  { name: 'gold', hue: 93, chroma: 0.14, base: 300 }, // main actions
  { name: 'green', hue: 145, chroma: 0.13, base: 400 }, // success
  { name: 'red', hue: 29, chroma: 0.16, base: 500 }, // danger, delete, errors
];

/**
 * Neutrals: a warm grey with just a touch of colour, for the page, quiet
 * surfaces and helper text. Info is shown in black and these greys.
 */
export const NEUTRAL_FAMILIES: Family[] = [{ name: 'neutral', hue: 85, chroma: 0.008, base: 50 }];

/**
 * Person and group hues: from turquoise to rose pink, plus a soft apricot
 * between the reserved red and yellow. Spaced by equal visible difference, not
 * equal angles, and soft (chroma 0.095) so none look neon. Apricot is closer in
 * hue to the status colours than the others, but at this lightness and softness
 * it still looks clearly different from the gold buttons and the red used for
 * errors (a test checks the distance).
 *
 * New hues go at the end: saved colours are matched by their place in this list.
 */
export const PERSON_FAMILIES: Family[] = [
  { name: 'turquoise', hue: 190, chroma: 0.095, base: 300 },
  { name: 'aqua', hue: 207, chroma: 0.095, base: 300 },
  { name: 'sky', hue: 225, chroma: 0.095, base: 300 },
  { name: 'cornflower', hue: 240, chroma: 0.095, base: 300 },
  { name: 'powder', hue: 261, chroma: 0.095, base: 300 },
  { name: 'periwinkle', hue: 284, chroma: 0.095, base: 300 },
  { name: 'lavender', hue: 303, chroma: 0.095, base: 300 },
  { name: 'orchid', hue: 319, chroma: 0.095, base: 300 },
  { name: 'pink', hue: 336, chroma: 0.095, base: 300 },
  { name: 'rose', hue: 352, chroma: 0.095, base: 300 },
  { name: 'apricot', hue: 65, chroma: 0.095, base: 300 },
];

// ---------- OKLCH -> sRGB ----------

function oklchToLinear(L: number, C: number, h: number): [number, number, number] {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((x) => x >= -1e-4 && x <= 1 + 1e-4);

/** The most chroma a screen can show at this lightness and hue. */
function maxChroma(L: number, h: number) {
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear(L, mid, h))) lo = mid;
    else hi = mid;
  }
  return lo;
}

const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function oklchToHex(L: number, C: number, h: number): string {
  return (
    '#' +
    oklchToLinear(L, C, h)
      .map((c) => Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** The hex colour of one step of a family. */
export function shade(f: Family, step: Step): string {
  const L = LIGHTNESS[step];
  const C = Math.min(f.chroma * CHROMA_SHARE[step], maxChroma(L, f.hue) * 0.92);
  return oklchToHex(L, C, f.hue);
}

export function scale(f: Family): Record<Step, string> {
  return Object.fromEntries(STEPS.map((s) => [s, shade(f, s)])) as Record<Step, string>;
}

/** The whole token sheet, as written to src/colors.css. */
export function colorsCss(): string {
  const lines = [
    '/* Generated by scripts/gen-colors.ts from src/colorScale.ts. Do not edit by hand. */',
    ':root {',
  ];
  for (const [title, fams] of [
    ['Neutrals', NEUTRAL_FAMILIES],
    ['Status colours (reserved)', STATUS_FAMILIES],
    ['Person and group colours', PERSON_FAMILIES],
  ] as const) {
    lines.push(`  /* ${title} */`);
    for (const f of fams) {
      for (const s of STEPS) lines.push(`  --${f.name}-${s}: ${shade(f, s)};`);
      lines.push(`  --${f.name}: var(--${f.name}-${f.base});`);
    }
  }
  lines.push('}', '');
  return lines.join('\n');
}
