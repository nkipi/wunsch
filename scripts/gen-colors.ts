// Writes src/colors.css from src/colorScale.ts. Run: node scripts/gen-colors.ts
import { writeFileSync } from 'node:fs';
import { colorsCss } from '../src/colorScale.ts';

writeFileSync(new URL('../src/colors.css', import.meta.url), colorsCss());
console.log('src/colors.css written');
