/// <reference types="vitest/config" />
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { simulacaoDaApi } from './simulacao-api/simulacao';

// Desenvolvimento: HTTPS com certificado autoassinado (o cookie __Host- exige HTTPS) e qualquer
// <empresa>.localhost. O proxy mantém o cabeçalho Host, de onde a API tira a empresa (ADR-008).
// API_SIMULADA=1 troca a API real pela simulação de web/simulacao-api (mesmo contrato,
// api/openapi.yaml). É a única diferença: a interface não muda.
const apiSimulada = process.env.API_SIMULADA === '1';
const proxyDaApi = { '/api': { target: process.env.API_URL ?? 'http://localhost:3000', changeOrigin: false } };

export default defineConfig({
  plugins: [
    react(),
    basicSsl({ name: 'portal-holerite-local', domains: ['localhost', '*.localhost'] }),
    ...(apiSimulada ? [simulacaoDaApi()] : []),
  ],
  server: {
    port: 5173,
    strictPort: true,
    proxy: apiSimulada ? undefined : proxyDaApi,
  },
  preview: {
    port: 4173,
    strictPort: true,
    proxy: apiSimulada ? undefined : proxyDaApi,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'simulacao-api/**/*.test.ts'],
  },
});
