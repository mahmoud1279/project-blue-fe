import { defineConfig } from 'vite';

// Vite's built-in esbuild JSX transform is sufficient for this app. Keeping
// Fast Refresh out avoids a browser/runtime mismatch in some VS Code embedded
// browsers while preserving normal development reloads.
export default defineConfig({ server:{port:5173} });
