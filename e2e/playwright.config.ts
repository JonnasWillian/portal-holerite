import { defineConfig, devices } from '@playwright/test';

// Sobe a API e a web (HTTPS em https://<empresa>.localhost:5173). Exige o PostgreSQL do
// docker-compose (ou o serviço do CI) e as variáveis do .env.example.
const ambienteDaApi = {
  NODE_ENV: 'test',
  PORTA: '3000',
  DOMINIO_BASE: 'localhost',
  DATABASE_URL_APP: process.env.DATABASE_URL_APP ?? 'postgres://postgres:postgres@localhost:55432/portal_holerite',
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
  webServer: [
    {
      command: 'npm run build -w api && npm run start -w api',
      cwd: '..',
      url: 'http://localhost:3000/health',
      env: ambienteDaApi,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run dev -w web',
      cwd: '..',
      url: 'https://localhost:5173',
      ignoreHTTPSErrors: true,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
