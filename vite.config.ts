import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vercel sets VERCEL_ENV to "production", "preview" or "development" during the build.
// Prototype-only tools are shown everywhere except the production deployment.
const showPrototypeTools = process.env.VERCEL_ENV !== 'production';

export default defineConfig({
  plugins: [react()],
  base: './',
  define: {
    __SHOW_PROTOTYPE_TOOLS__: JSON.stringify(showPrototypeTools),
  },
});
