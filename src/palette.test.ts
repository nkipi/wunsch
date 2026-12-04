import { describe, expect, test } from 'vitest';
import { GROUP_PALETTE, PALETTE, groupShade, hueOf, pickColor, pickGroupColor } from './palette';
import { PERSON_FAMILIES, STATUS_FAMILIES, shade } from './colorScale';

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));

/** OKLab lightness and hue of an sRGB hex colour. */
function oklch(hex: string) {
  const [r, g, b] = rgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function dE(x: string, y: string) {
  const [a, b] = [oklch(x), oklch(y)];
  const ab = (o: typeof a) => [o.L, o.C * Math.cos((o.h * Math.PI) / 180), o.C * Math.sin((o.h * Math.PI) / 180)];
  const [p, q] = [ab(a), ab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const contrastWithBlack = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) / 0.05;
};

const GOLD = '#ECCA53';

describe('palette', () => {
  test('every colour is as light as the main yellow and not neon', () => {
    const gold = oklch(GOLD);
    for (const c of PALETTE) {
      const o = oklch(c);
      expect(Math.abs(o.L - gold.L), c).toBeLessThan(0.005);
      expect(o.C, c).toBeLessThan(0.1);
    }
  });

  test('no colour looks like a status colour, and black text stays readable', () => {
    // Reserved for status, in the shades the app uses them: gold buttons, green
    // success, red errors and delete. Measured as visible difference (OKLab),
    // so the apricot between red and yellow is allowed while it looks distinct.
    const [gold, green, red] = STATUS_FAMILIES;
    const status = { gold: shade(gold, 300), green: shade(green, 400), red: shade(red, 500), redText: shade(red, 600) };
    for (const c of PALETTE) {
      for (const [name, s] of Object.entries(status)) {
        expect(dE(c, s), `${c} looks too much like ${name} ${s}`).toBeGreaterThan(0.06);
      }
    }
    for (const c of [...PALETTE, ...GROUP_PALETTE]) expect(contrastWithBlack(c), c).toBeGreaterThan(7);
  });

  test('every hue but apricot keeps well clear of the status hues', () => {
    const status = { yellow: '#ECCA53', green: '#8CC38A', red: '#B3261E' };
    PERSON_FAMILIES.forEach((f, i) => {
      if (f.name === 'apricot') return;
      const { h } = oklch(PALETTE[i]);
      for (const [name, s] of Object.entries(status)) {
        const d = Math.abs(((h - oklch(s).h + 540) % 360) - 180);
        expect(d, `${f.name} is too close to the ${name} (hue ${h.toFixed(0)})`).toBeGreaterThan(35);
      }
    });
  });

  test('colours are unique and neighbours can still be told apart', () => {
    expect(new Set(PALETTE).size).toBe(PALETTE.length);
    const lab = (hex: string) => {
      const { L, C, h } = oklch(hex);
      return [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
    };
    for (let i = 0; i < PALETTE.length; i++) {
      for (let j = i + 1; j < PALETTE.length; j++) {
        const [a, b] = [lab(PALETTE[i]), lab(PALETTE[j])];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `${PALETTE[i]} vs ${PALETTE[j]}`).toBeGreaterThan(0.024);
      }
    }
  });
});

describe('group palette', () => {
  test('pale tints of the same hues, in the same order', () => {
    expect(GROUP_PALETTE).toHaveLength(PALETTE.length);
    PALETTE.forEach((c, i) => {
      const [a, b] = [oklch(c), oklch(GROUP_PALETTE[i])];
      expect(Math.abs(b.L - 0.97), GROUP_PALETTE[i]).toBeLessThan(0.005);
      expect(b.C, GROUP_PALETTE[i]).toBeLessThan(0.055);
      // Clearly lighter than any person colour, so a group never looks like a person.
      expect(b.L - a.L).toBeGreaterThan(0.08);
      const dh = Math.abs(((a.h - b.h + 540) % 360) - 180);
      expect(dh, `${c} vs ${GROUP_PALETTE[i]}`).toBeLessThan(6);
      expect(contrastWithBlack(GROUP_PALETTE[i])).toBeGreaterThan(7);
    });
  });

  test('colours saved at any shade keep their hue, and groups show at the group shade', () => {
    PERSON_FAMILIES.forEach((f, i) => {
      for (const step of [50, 100, 300] as const) expect(hueOf(shade(f, step))).toBe(i);
      expect(groupShade(shade(f, 100), 'id')).toBe(GROUP_PALETTE[i]);
      expect(groupShade(PALETTE[i], 'id', 300)).toBe(PALETTE[i]);
    });
    // Unknown (older) colours get a stable shade of some hue.
    expect(GROUP_PALETTE).toContain(groupShade('#123456', 'abc'));
    expect(groupShade('#123456', 'abc')).toBe(groupShade(undefined, 'abc'));
  });

  test('a group colour never takes the hue of a person in taken, and vice versa', () => {
    for (let i = 0; i < 50; i++) {
      const person = PALETTE[i % PALETTE.length];
      expect(hueOf(pickGroupColor([person]))).not.toBe(hueOf(person));
      const group = GROUP_PALETTE[i % GROUP_PALETTE.length];
      expect(hueOf(pickColor([group]))).not.toBe(hueOf(group));
    }
  });
});

describe('pickColor', () => {
  test('never repeats a taken colour while others are free', () => {
    const taken: string[] = [];
    for (let i = 0; i < PALETTE.length; i++) taken.push(pickColor(taken));
    expect(new Set(taken).size).toBe(PALETTE.length);
  });

  test('prefers colours that are not used in other groups', () => {
    // Everything is either taken or used elsewhere, except the last colour.
    const taken = PALETTE.slice(0, 6);
    const avoid = PALETTE.slice(6, -1);
    for (let i = 0; i < 20; i++) expect(pickColor(taken, avoid)).toBe(PALETTE[PALETTE.length - 1]);
  });

  test('keeps away from colours that look alike', () => {
    // With only the first colour taken, the pick is never its close neighbour.
    for (let i = 0; i < 50; i++) expect(pickColor([PALETTE[0]])).not.toBe(PALETTE[1]);
  });

  test('allows a repeat only when every colour is taken', () => {
    expect(PALETTE).toContain(pickColor([...PALETTE]));
  });
});
