import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // The Codama-generated client reads process.env["NODE_ENV"], a Node.js global that
  // browsers don't have. `vite build` replaces that text on its own. The dev server
  // doesn't (the bracket form isn't matched), so without this define the page crashes
  // with "process is not defined". With it, the dev server sets the value as a global
  // before the app loads (from /@vite/env). Same fix as the A·03 counter app.
  define: {
    'process.env.NODE_ENV': JSON.stringify(mode),
  },
  server: {
    host: 'localhost', // this machine only: not exposed on the network
    port: 5174, // the A·03 counter app uses 5173, so both can run side by side
    strictPort: true,
  },
  build: {
    target: 'es2022',
  },
}));
