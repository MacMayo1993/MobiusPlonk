import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * A stylesheet in the head holds back the first paint, loading screen and all, until it has arrived.
 * Below the loading screen it holds back only the game, whose script still waits for it.
 */
const stylesAfterLoadingScreen: Plugin = {
  name: 'styles-after-loading-screen',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const styles = html.match(/<link rel="stylesheet"[^>]*>/g) ?? [];
      const head = styles.reduce((page, link) => page.replace(link, ''), html);
      return head.replace('<div id="stage">', `${styles.join('')}<div id="stage">`);
    },
  },
};

export default defineConfig({
  base: './',
  plugins: [stylesAfterLoadingScreen],
  build: {
    target: 'es2023',
    // Keep the rendering library cacheable independently of game updates.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three\// }] } },
    },
    chunkSizeWarningLimit: 800,
    // The loading screen's pictures go into the page itself, so they are there before any script.
    assetsInlineLimit: (file) => (file.includes('/src/ui/boot/') ? true : undefined),
  },
  server: {
    host: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts'],
  },
});
