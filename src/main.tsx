import '@fontsource-variable/readex-pro/wght.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
// A page left open across a release asks for files that are gone. Load the new version, once.
addEventListener('vite:preloadError', (e) => {
  try { if (Date.now() - Number(sessionStorage.getItem('avalan:reloaded') ?? 0) < 10_000) return; sessionStorage.setItem('avalan:reloaded', String(Date.now())); } catch { return; }
  e.preventDefault(); location.reload();
});
createRoot(document.getElementById('root')!).render(<App />);
