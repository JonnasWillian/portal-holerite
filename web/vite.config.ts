/// <reference types="vitest/config" />
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Desenvolvimento: HTTPS com certificado autoassinado (o cookie __Host- exige HTTPS) e qualquer
// <empresa>.localhost. O proxy mantém o cabeçalho Host, de onde a API tira a empresa (ADR-008).
export default defineConfig({
  plugins: [react(), basicSsl({ name: 'portal-holerite-local', domains: ['localhost', '*.localhost'] })],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://localhost:3000', changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.tsx'],
  },
});
