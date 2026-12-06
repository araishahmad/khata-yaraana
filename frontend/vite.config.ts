import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the API runs separately (backend/, port 5000); Vite proxies /api to it.
// 127.0.0.1, not "localhost": the API listens on IPv4 loopback, and "localhost" can resolve to IPv6 (::1).
const apiTarget = process.env.VITE_PROXY_TARGET ?? 'http://127.0.0.1:5000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': apiTarget },
  },
  preview: {
    proxy: { '/api': apiTarget },
  },
});
