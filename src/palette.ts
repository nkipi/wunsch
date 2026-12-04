/**
 * Colours for avatars and group stripes.
 *
 * All of them are made in OKLCH with the same lightness as the main yellow
 * (`--gold`, #ECCA53, L ≈ 0.846), so they look equally bright. Only the hue
 * changes, about every 25°. Chroma is capped at 0.095 (and lowered where a
 * screen can't show that much) so none of them look neon. Hues close to the
 * yellow (roughly 50°–128°) are left out: yellow is kept for main actions.
 *
 * Black text stays readable on every one of them (contrast about 13:1), so
 * initials are always printed in black. The list is ordered by hue, so
 * colours next to each other in the list also look alike.
 */
export const PALETTE = [
  '#BAD996', // pistachio  h 128
  '#9BDFB0', // mint       h 154
  '#82E1CE', // seafoam    h 179
  '#7BDFEA', // aqua       h 205
  '#90D8FB', // sky        h 231
  '#AFCFFB', // cornflower h 256
  '#C4C8FB', // periwinkle h 282
  '#DCBDFB', // lavender   h 308
  '#F3B6E7', // orchid     h 333
  '#FBB6CB', // rose       h 359
  '#FBB9B4', // blush      h 24
  '#FBBD9A', // peach      h 50
] as const;

/** Stable fallback for records saved before colours existed. */
export function colorFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/**
 * Picks a colour that is not in `taken` (for example, the colours of the other
 * people in a group), and that looks as different from them as possible.
 * Among equally good colours it prefers the ones used least in `avoid` (for
 * example, people in the person's other groups), then picks at random.
 * Only when every colour is taken does it allow a repeat.
 */
export function pickColor(taken: readonly string[] = [], avoid: readonly string[] = []): string {
  const norm = (c: string) => c.toUpperCase();
  const takenSet = new Set(taken.map(norm));
  const takenIdx = PALETTE.flatMap((c, i) => (takenSet.has(c) ? [i] : []));
  const free = PALETTE.map((_, i) => i).filter((i) => !takenSet.has(PALETTE[i]));
  const pool = free.length > 0 ? free : PALETTE.map((_, i) => i);

  const uses = (i: number) => avoid.filter((c) => norm(c) === PALETTE[i]).length;
  // Neighbours in the list look alike, so the distance in the list is a good
  // stand-in for how different two colours look.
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
  return PALETTE[best[Math.floor(Math.random() * best.length)]];
}

/** "helga" -> "He", "Jo Ann" -> "Jo". Works with accents and emoji-free names. */
export function initials(name: string): string {
  const letters = Array.from(name.trim().replace(/\s+/g, ''));
  if (letters.length === 0) return '?';
  return (letters[0].toLocaleUpperCase() + (letters[1] ?? '').toLocaleLowerCase()).trim();
}
