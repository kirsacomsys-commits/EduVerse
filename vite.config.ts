import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  appType: 'mpa',
  plugins: [react(), tailwindcss()],
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.url?.startsWith('/') && /\/(\?.*)?$/.test(request.url)) {
        request.url = request.url.replace(/\/(\?.*)?$/, '/index.html$1');
      }
      next();
    });
  },
  publicDir: 'public',
  build: {
    outDir: 'dist',
  },
});