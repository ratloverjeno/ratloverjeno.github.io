import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const page = f => fileURLToPath(new URL(f, import.meta.url));

export default defineConfig({
  base: './',   // relative links, so the site works on a custom domain and on username.github.io/repo
  build: {
    rollupOptions: { input: { main: page('index.html'), admin: page('admin.html') } },
    chunkSizeWarningLimit: 1000,   // three.js is big; that's expected
  },
});
