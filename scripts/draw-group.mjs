// Draws src/assets/illustrations/group.svg: run `node scripts/draw-group.mjs > src/assets/illustrations/group.svg`.
// Hand-drawn group of three people, like the `users` icon, in the style of gift.svg (Rough.js, ink + hachure).
// Each person wears a different 300 shade from the palette (src/colors.css).
import rough from 'roughjs';
const gen = rough.generator({ options: { seed: 5, roughness: 1.3, bowing: 1.1 } });
const INK = '#000000', WHITE = '#FFFFFF';
const GOLD = '#ECCA54', TURQUOISE = '#7CE1DA', PINK = '#F5B5E4';
const BOTTOM = 270;

// Head and shoulders: a white fill first so the person in front covers the ones behind.
function person(cx, headY, headR, halfWidth, shoulderY, fill) {
  const l = cx - halfWidth, r = cx + halfWidth;
  const body = `M${l} ${BOTTOM} C${l} ${shoulderY - 6} ${cx - halfWidth * 0.55} ${shoulderY - 18} ${cx} ${shoulderY - 18} `
    + `C${cx + halfWidth * 0.55} ${shoulderY - 18} ${r} ${shoulderY - 6} ${r} ${BOTTOM}`;
  return [
    gen.path(body + 'Z', { stroke: 'none', fill: WHITE, fillStyle: 'solid', roughness: 0 }),
    gen.path(body, { stroke: INK, strokeWidth: 5, ...fill }),
    gen.circle(cx, headY, headR * 2, { stroke: INK, strokeWidth: 5, ...fill }),
  ];
}

const hatch = (fill) => ({ fill, fillStyle: 'hachure', hachureGap: 10, hachureAngle: -41, fillWeight: 3 });
const shapes = [
  ...person(78, 112, 30, 58, 178, hatch(TURQUOISE)),
  ...person(262, 112, 30, 58, 178, hatch(PINK)),
  ...person(170, 88, 38, 78, 160, hatch(GOLD)),
];
const paths = shapes.flatMap((s) => gen.toPaths(s)).map((p) =>
  `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" fill="${p.fill ?? 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`);
process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 300">${paths.join('')}</svg>\n`);
