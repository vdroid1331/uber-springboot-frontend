import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true, proxy: { '/driver/': { target: 'http://localhost:8080', ws: true } } },
  build: { chunkSizeWarningLimit: 1100 }, // the map library, loaded only where there is a map
  test: { environment: 'jsdom' },
});
