// Draws src/assets/illustrations/no-internet.svg: run `node scripts/draw-no-internet.mjs > src/assets/illustrations/no-internet.svg`.
// Hand-drawn "no internet" illustration in the style of gift.svg (Rough.js, ink + marigold hachure).
import rough from 'roughjs';
const gen = rough.generator({ options: { seed: 7, roughness: 1.4, bowing: 1.2 } });
const INK = '#000000', GOLD = '#ECCA54', WHITE = '#FFFFFF';
const cx = 170, cy = 212;
const shapes = [
  // marigold patch behind, like the gift's hatched fill
  gen.ellipse(170, 158, 230, 210, { stroke: 'none', fill: GOLD, fillStyle: 'hachure', hachureGap: 12, hachureAngle: -41, fillWeight: 2.5 }),
  // three Wi-Fi arcs
  ...[44, 86, 128].map((r) =>
    gen.arc(cx, cy, r * 2, r * 2, Math.PI * 1.22, Math.PI * 1.78, false, { stroke: INK, strokeWidth: 5 })),
  // the dot
  gen.circle(cx, cy, 24, { stroke: INK, strokeWidth: 3, fill: INK, fillStyle: 'solid' }),
  // the cross-out: a white gap first, so it reads as crossed out
  gen.line(92, 66, 252, 252, { stroke: WHITE, strokeWidth: 15, roughness: 0.6 }),
  gen.line(92, 66, 252, 252, { stroke: INK, strokeWidth: 5 }),
];
const paths = shapes.flatMap((s) => gen.toPaths(s)).map((p) =>
  `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill ?? 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`);
process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 300">${paths.join('')}</svg>\n`);
