import { defineConfig } from 'vite';

export default defineConfig({
  build: { sourcemap: false, assetsInlineLimit: 0 },
  server: { port: 5173 },
  preview: { port: 4173 },
});
