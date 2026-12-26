import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** The two Arabic faces the first screen is set in. Fetched with the page, so the text does not jump. */
const FIRST_FONTS = /(readex-pro-arabic-wght|aref-ruqaa-arabic-700)-normal.*\.woff2$/;
/** The server fills __SITE__ itself, per request. A static build has to know its own address. */
const head = (mode: string): Plugin => ({
  name: 'avalan-head',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      if (mode === 'demo') return html.replace(/<!--share-->[\s\S]*?<!--\/share-->\n?/, '');
      const fonts = Object.keys(bundle ?? {}).filter((f) => FIRST_FONTS.test(f)).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `${mode === 'pages' ? './' : '/'}${f}` }, injectTo: 'head' as const }));
      return { html: mode === 'pages' ? html.replaceAll('__SITE__', (process.env.AVALAN_URL ?? (process.env.NETLIFY && process.env.URL) ?? '.').replace(/\/$/, '')) : html, tags: fonts };
    },
  },
});
/** Compressed once at build time, so the server never spends time on it. */
const squeeze = (): Plugin => ({
  name: 'avalan-squeeze', apply: 'build',
  closeBundle() {
    for (const f of readdirSync('dist/assets')) if (/\.(js|css)$/.test(f)) { const b = readFileSync(`dist/assets/${f}`); writeFileSync(`dist/assets/${f}.br`, brotliCompressSync(b)); writeFileSync(`dist/assets/${f}.gz`, gzipSync(b, { level: 9 })); }
  },
});

/** production: client for the Node server. pages: static site, database in the browser. demo: the same in a single file. */
export default defineConfig(({ mode, command }) => ({
  plugins: [react(), head(mode), ...(mode === 'demo' ? [viteSingleFile()] : []), ...(mode === 'production' && command === 'build' ? [squeeze()] : [])],
  base: mode === 'pages' ? './' : '/',
  publicDir: mode === 'demo' ? false : 'public',
  server: { proxy: { '/api': 'http://localhost:8787' } },
  build: mode === 'demo' ? { outDir: 'dist-demo', chunkSizeWarningLimit: 6000 } : mode === 'pages' ? { outDir: 'dist-pages', chunkSizeWarningLimit: 1000 } : {},
  test: { include: ['tests/**/*.test.ts'] },
}));
