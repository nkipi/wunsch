// Draws src/assets/illustrations/gift.svg: run `node scripts/draw-gift.mjs > src/assets/illustrations/gift.svg`.
// Hand-drawn gift box (Rough.js, ink + hachure). Box, lid and ribbon each wear a different 300 shade from the palette (src/colors.css).
import rough from 'roughjs';
const gen = rough.generator({ options: { seed: 3, roughness: 1.3, bowing: 1.1 } });
const INK = '#000000', WHITE = '#FFFFFF';
const GOLD = '#ECCA54', TURQUOISE = '#7CE1DA', PINK = '#F5B5E4';
const hatch = (fill, hachureGap = 10) => ({ fill, fillStyle: 'hachure', hachureGap, hachureAngle: -41, fillWeight: 3 });
const white = { fill: WHITE, fillStyle: 'solid' };
const line = { stroke: INK, strokeWidth: 4 };

const shapes = [
  // box
  gen.rectangle(37, 120, 226, 163, { ...line, ...hatch(GOLD) }),
  // lid: white first so the box's hatching stops under it
  gen.rectangle(22, 75, 256, 48, { stroke: 'none', ...white, roughness: 0 }),
  gen.rectangle(22, 75, 256, 48, { ...line, ...hatch(TURQUOISE) }),
  // ribbon over lid and box
  gen.rectangle(136, 75, 28, 208, { stroke: 'none', ...white, roughness: 0 }),
  gen.rectangle(136, 75, 28, 208, { ...line, ...hatch(PINK, 7) }),
  // bow
  gen.path('M150 75 C108 17 58 42 92 70 C107 79 142 77 150 75', { ...line, ...hatch(PINK, 7) }),
  gen.path('M150 75 C192 17 242 42 208 70 C193 79 158 77 150 75', { ...line, ...hatch(PINK, 7) }),
  // sparkles
  gen.line(14, 26, 24, 42, { stroke: INK, strokeWidth: 3 }),
  gen.line(290, 38, 296, 18, { stroke: INK, strokeWidth: 3 }),
  gen.line(300, 60, 324, 56, { stroke: INK, strokeWidth: 3 }),
];
const paths = shapes.flatMap((s) => gen.toPaths(s)).map((p) =>
  `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill ?? 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`);
process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 300">${paths.join('')}</svg>\n`);
