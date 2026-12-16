import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, run the server on :8100 and open Vite's port; /api goes to the server.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:8100' } },
});
