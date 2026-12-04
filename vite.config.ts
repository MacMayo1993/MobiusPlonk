import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2023',
    // three.js alone is ~550 kB minified (~140 kB gzipped); the game adds about 170 kB.
    chunkSizeWarningLimit: 800,
  },
  server: {
    host: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
