import { defineConfig } from 'vitest/config';

// Exige PostgreSQL: DATABASE_URL_APP e DATABASE_URL_DONO (ver .env.example e docker-compose.yml).
export default defineConfig({
  test: {
    include: ['src/**/*.int.spec.ts'],
    fileParallelism: false,
  },
});
