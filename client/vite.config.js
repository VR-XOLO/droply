import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const LOCAL_API = 'http://localhost:4000';

/**
 * Tells the browser to load code only from this site and to talk only to our API. It is
 * written into the page at build time because the API address is only known then. The
 * headers that cannot live in the page are in vercel.json.
 */
function contentSecurityPolicy(apiUrl) {
  const { origin } = new URL(apiUrl);
  const policy = [
    "default-src 'none'",
    // WebAssembly is used to hash files.
    "script-src 'self' 'wasm-unsafe-eval'",
    // The dialog component adds a <style> element while it is open.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data:",
    `connect-src ${origin} ${origin.replace(/^http/, 'ws')}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  // Vercel sets VERCEL. A deployed site that calls localhost would look fine and never work.
  if (process.env.VERCEL && !env.VITE_API_URL) {
    throw new Error('Set VITE_API_URL to the address of the Droply API, then deploy again.');
  }
  return {
    plugins: [react(), tailwindcss(), contentSecurityPolicy(env.VITE_API_URL || LOCAL_API)],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    // The API only accepts this origin, so fail instead of moving to another port.
    server: { port: 5173, strictPort: true },
  };
});
