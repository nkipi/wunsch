import { PERSON_FAMILIES, STEPS, shade, type Step } from './colorScale';

/**
 * Colours for avatars (bright) and groups (pale tints of the same hues).
 *
 * Both come from the shade scale in src/colorScale.ts: person colours are step
 * 300 (the same lightness as the main yellow, soft chroma, so none look neon),
 * group colours step 50 of the same hue, which fills a group's card and page. Status colours (yellow, green, red)
 * are reserved and never used here; the hues run from turquoise to rose pink.
 *
 * Black text stays readable on every one of them. The list is ordered by hue,
 * so colours next to each other in the list also look alike.
 */
export const PALETTE: readonly string[] = PERSON_FAMILIES.map((f) => shade(f, 300));

/**
 * Group colours: the palest tints (step 50) of the same hues, in the same
 * order (`GROUP_PALETTE[i]` goes with `PALETTE[i]`). The pickers below keep a
 * group's hue away from its members' hues.
 */
export const GROUP_STEP: Step = 50;
export const GROUP_PALETTE: readonly string[] = PERSON_FAMILIES.map((f) => shade(f, GROUP_STEP));

/** Every shade of every hue, so colours saved at any step (or by older versions) still map to their hue. */
const HUE_BY_HEX = new Map<string, number>(
  PERSON_FAMILIES.flatMap((f, i) => STEPS.map((s) => [shade(f, s), i] as [string, number])),
);

const hash = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
};

/** Which of the palette hues a person or group colour uses, or -1 for colours from older palettes. */
export function hueOf(color: string | undefined): number {
  if (!color) return -1;
  return HUE_BY_HEX.get(color.toUpperCase()) ?? -1;
}

/**
 * A group's colour at any step of the scale (50 for its card and page, 300 for
 * a readable chip). Groups with a colour from an older palette get a stable hue.
 */
export function groupShade(color: string | undefined, id: string, step: Step = GROUP_STEP): string {
  const i = hueOf(color);
  return shade(PERSON_FAMILIES[i >= 0 ? i : hash(id) % PERSON_FAMILIES.length], step);
}

export const isPersonColor = (c: string | undefined) => !!c && PALETTE.includes(c.toUpperCase());

/** Stable fallback for people saved before colours existed. */
export function colorFor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length];
}


/**
 * The pale tint (step 100) that goes with a person colour,
 * used for areas that mean "this is yours", like a wish you are giving.
 * Colours from older palettes get a mix with white instead.
 */
export function tintOf(color: string): string {
  const i = hueOf(color);
  return i >= 0 ? shade(PERSON_FAMILIES[i], 100) : `color-mix(in oklab, ${color} 30%, white)`;
}

/**
 * An even paler tint (step 50) of a person colour, for the empty photo place
 * on a card filled with `tintOf` (#14). Older colours get a lighter mix.
 */
export function paleOf(color: string): string {
  const i = hueOf(color);
  return i >= 0 ? shade(PERSON_FAMILIES[i], 50) : `color-mix(in oklab, ${color} 15%, white)`;
}

/**
 * Picks one of the palette hues that is not in `taken`, and as far as possible from
 * the taken ones. Among equally good hues it prefers the ones used least in
 * `avoid`, then picks at random. Only when every hue is taken does it allow a
 * repeat. Both lists may hold person colours, group colours or a mix: they are
 * compared by hue.
 */
function pickHue(taken: readonly string[], avoid: readonly string[]): number {
  const takenIdx = [...new Set(taken.map(hueOf).filter((i) => i >= 0))];
  const avoidIdx = avoid.map(hueOf);
  const all = PALETTE.map((_, i) => i);
  const free = all.filter((i) => !takenIdx.includes(i));
  const pool = free.length > 0 ? free : all;

  const uses = (i: number) => avoidIdx.filter((j) => j === i).length;
  // Neighbours in the list look alike, so the distance in the list is a good
  // stand-in for how different two hues look.
  const gap = (i: number) =>
    takenIdx.length === 0 ? Infinity : Math.min(...takenIdx.map((j) => Math.abs(i - j)));

  let best: number[] = [];
  let bestKey: [number, number] | null = null;
  for (const i of pool) {
    const key: [number, number] = [uses(i), -Math.min(gap(i), 3)];
    const cmp = bestKey === null ? -1 : key[0] - bestKey[0] || key[1] - bestKey[1];
    if (cmp < 0) {
      best = [i];
      bestKey = key;
    } else if (cmp === 0) best.push(i);
  }
  return best[Math.floor(Math.random() * best.length)];
}

/**
 * A person colour whose hue is not in `taken` (for example the other people in
 * a group and the group itself) and looks different from them.
 */
export function pickColor(taken: readonly string[] = [], avoid: readonly string[] = []): string {
  return PALETTE[pickHue(taken, avoid)];
}

/** A group colour (pale tint) whose hue is not in `taken` (its members, the person's other groups). */
export function pickGroupColor(taken: readonly string[] = [], avoid: readonly string[] = []): string {
  return GROUP_PALETTE[pickHue(taken, avoid)];
}

/** "helga" -> "He", "Jo Ann" -> "Jo". Works with accents and emoji-free names. */
export function initials(name: string): string {
  const letters = Array.from(name.trim().replace(/\s+/g, ''));
  if (letters.length === 0) return '?';
  return (letters[0].toLocaleUpperCase() + (letters[1] ?? '').toLocaleLowerCase()).trim();
}
