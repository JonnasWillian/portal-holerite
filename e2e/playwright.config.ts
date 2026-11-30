import { defineConfig, devices } from '@playwright/test';

// Web em HTTPS (https://<empresa>.localhost:5173).
// API_SIMULADA=1 (padrão enquanto a T3 e a T4 não estão juntas): a web responde /api com a
// simulação de web/simulacao-api, no contrato de api/openapi.yaml.
// API_SIMULADA=0: sobe a API real, que exige o PostgreSQL do docker-compose (ou o serviço do CI),
// as variáveis do .env.example e a semente local com as mesmas contas fictícias da simulação.
const apiSimulada = (process.env.API_SIMULADA ?? '1') === '1';

const ambienteDaApi = {
  NODE_ENV: 'test',
  PORTA: '3000',
  DOMINIO_BASE: 'localhost',
  DATABASE_URL_APP: process.env.DATABASE_URL_APP ?? 'postgres://app:app@localhost:55432/portal_holerite',
};

const servidorDaApi = {
  command: 'npm run build -w api && npm run start -w api',
  cwd: '..',
  url: 'http://localhost:3000/health',
  env: ambienteDaApi,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
};

const servidorDaWeb = {
  command: 'npm run dev -w web',
  cwd: '..',
  url: 'https://localhost:5173',
  env: { API_SIMULADA: apiSimulada ? '1' : '0' },
  ignoreHTTPSErrors: true,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
};

export default defineConfig({
  testDir: './testes',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    // Só aqui e só no E2E: o certificado local é autoassinado.
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'celular-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: apiSimulada ? [servidorDaWeb] : [servidorDaApi, servidorDaWeb],
});
