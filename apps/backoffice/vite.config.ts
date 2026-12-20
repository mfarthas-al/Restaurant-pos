import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The back office calls the cloud API on the same origin (/v1), so the session cookie stays
// SameSite=Strict. In development Vite forwards /v1 to the API.
const api = process.env.API_URL ?? `http://127.0.0.1:${process.env.API_PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.BACKOFFICE_PORT ?? 5173),
    strictPort: true,
    proxy: { '/v1': { target: api, changeOrigin: false } },
  },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
} as never);
