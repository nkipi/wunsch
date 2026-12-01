/**
 * Crayon-box colours for avatars and group stripes. All of them keep black text
 * readable (contrast 7:1 or better), so initials are always printed in black.
 */
export const PALETTE = [
  '#ECCA53', // marigold
  '#F08A6C', // coral
  '#8CC38A', // sage
  '#86B8EB', // sky
  '#BCA6EA', // lilac
  '#F3A9C4', // rose
  '#6FC2B4', // teal
  '#F2B36B', // apricot
] as const;

export function randomColor(): string {
  return PALETTE[Math.floor(Math.random() * PALETTE.length)];
}

/** Stable fallback for records saved before colours existed. */
export function colorFor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** "helga" -> "He", "Jo Ann" -> "Jo". Works with accents and emoji-free names. */
export function initials(name: string): string {
  const letters = Array.from(name.trim().replace(/\s+/g, ''));
  if (letters.length === 0) return '?';
  return (letters[0].toLocaleUpperCase() + (letters[1] ?? '').toLocaleLowerCase()).trim();
}
