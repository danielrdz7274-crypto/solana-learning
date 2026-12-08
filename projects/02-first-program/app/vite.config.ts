import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // The Codama-generated client reads process.env["NODE_ENV"], a Node.js global that
  // browsers don't have. `vite build` replaces that text on its own. The dev server
  // doesn't (the bracket form isn't matched), so without this define the page crashes
  // with "process is not defined". With it, the dev server sets the value as a global
  // before the app loads (from /@vite/env). Checked 2026-12-08 with Vite 8.4.1.
  define: {
    'process.env.NODE_ENV': JSON.stringify(mode),
  },
  server: {
    host: 'localhost', // this machine only: not exposed on the network
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
  },
}));
