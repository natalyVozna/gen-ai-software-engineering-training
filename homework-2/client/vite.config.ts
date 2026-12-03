import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // The browser calls the API on the same origin, so no CORS setup is needed.
    proxy: { '/tickets': 'http://localhost:3000' },
    // The ticket types and limits are shared with the API.
    fs: { allow: ['.', '../src/models'] },
  },
});
