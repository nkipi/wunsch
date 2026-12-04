import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'edge-runtime',
    // Let tests read src/colors.css (?raw) to check it is up to date.
    css: { include: [/colors\.css/] },
    server: { deps: { inline: ['convex-test'] } },
  },
});
