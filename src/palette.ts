/**
 * Colours for avatars (bright) and groups (pale tints of the same hues).
 *
 * All of them are made in OKLCH with the same lightness as the main yellow
 * (`--gold`, #ECCA53, L ≈ 0.846), so they look equally bright. Only the hue
 * changes. Chroma is capped at 0.095 (and lowered where a screen can't show
 * that much) so none of them look neon.
 *
 * Status colours are reserved and left out: yellow (main actions), green
 * (success) and red (danger, delete). So only hues from turquoise (190°) to
 * rose pink (352°) are used; info stays black and grey.
 *
 * The colours are spaced evenly by how different they *look* (equal steps in
 * OKLab), not by equal hue angles, so blues, where screens show less colour,
 * get wider hue steps. 10 is about the most this range holds while neighbours
 * can still be told apart side by side; more would give look-alike pairs.
 *
 * Black text stays readable on every one of them (contrast about 13:1), so
 * initials are always printed in black. The list is ordered by hue, so
 * colours next to each other in the list also look alike.
 */
export const PALETTE = [
  '#7CE1DA', // turquoise  h 190
  '#7BDEEC', // aqua       h 207
  '#84DAFB', // sky        h 225
  '#9ED4FB', // cornflower h 240
  '#B3CEFB', // powder     h 261
  '#C6C7FB', // periwinkle h 284
  '#D7C0FB', // lavender   h 303
  '#E7B9F5', // orchid     h 319
  '#F4B5E4', // pink       h 336
  '#FBB4D3', // rose       h 352
] as const;

/**
 * Group colours: very pale tints of the same hues, in the same order
 * (`GROUP_PALETTE[i]` is the tint of `PALETTE[i]`). OKLCH lightness 0.94,
 * chroma at most 0.05. Groups fill a whole area with their tint, people are
 * bright solid circles, so the two never look alike: "bright circle = person,
 * pale area = group". The pickers below also keep a group's hue away from its
 * members' hues.
 */
export const GROUP_PALETTE = [
  '#C6F7F2', '#C5F5FC', '#D3F1FD', '#DAEEFD', '#E1ECFD',
  '#E8E9FD', '#EFE7FD', '#F7E3FD', '#FDE2F6', '#FDE3EE',
] as const;

const hash = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
};

/** Which of the palette hues a person or group colour uses, or -1 for colours from older palettes. */
export function hueOf(color: string | undefined): number {
  if (!color) return -1;
  const c = color.toUpperCase();
  const i = (PALETTE as readonly string[]).indexOf(c);
  return i >= 0 ? i : (GROUP_PALETTE as readonly string[]).indexOf(c);
}

export const isPersonColor = (c: string | undefined) => !!c && (PALETTE as readonly string[]).includes(c.toUpperCase());
export const isGroupColor = (c: string | undefined) => !!c && (GROUP_PALETTE as readonly string[]).includes(c.toUpperCase());

/** Stable fallback for people saved before colours existed. */
export function colorFor(id: string): string {
  return PALETTE[hash(id) % PALETTE.length];
}

/** Stable fallback for groups without a colour, or with one from an older palette. */
export function groupColorFor(id: string): string {
  return GROUP_PALETTE[hash(id) % GROUP_PALETTE.length];
}

/**
 * The pale tint that goes with a person colour (same hue as in GROUP_PALETTE),
 * used for areas that mean "this is yours", like a wish you are giving.
 * Colours from older palettes get a mix with white instead.
 */
export function tintOf(color: string): string {
  const i = hueOf(color);
  return i >= 0 ? GROUP_PALETTE[i] : `color-mix(in oklab, ${color} 30%, white)`;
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
