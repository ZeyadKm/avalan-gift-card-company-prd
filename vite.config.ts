import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'demo' ? [viteSingleFile()] : [])],
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: mode === 'demo' ? { outDir: 'dist-demo', chunkSizeWarningLimit: 6000 } : {},
  test: { include: ['tests/**/*.test.ts'] },
}));
