import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // works from any repository name on GitHub Pages
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
