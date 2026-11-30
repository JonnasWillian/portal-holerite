import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Fronteira do módulo banco (plano técnico 1.1): o pool só existe em api/src/banco. */
export const FRONTEIRA_DO_BANCO = {
  paths: [
    { name: 'pg', message: 'O pool do banco só existe no módulo banco (api/src/banco). Use o que banco/index.js exporta.' },
    { name: 'pg-pool', message: 'O pool do banco só existe no módulo banco (api/src/banco).' },
  ],
  patterns: [
    {
      // Os apoios de teste (*.apoio.ts) ficam fora do build: importá-los em código de produção quebra.
      group: ['**/banco/*', '!**/banco/index.js', '!**/banco/*.apoio.js'],
      message: 'Fora de api/src/banco, importe só a entrada pública banco/index.js.',
    },
  ],
};

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', 'e2e/playwright-report/**', 'e2e/test-results/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
  },
  {
    files: ['api/**/*.ts', 'e2e/**/*.ts', '*.mjs', 'web/*.ts', 'web/simulacao-api/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['api/src/**/*.ts'],
    ignores: ['api/src/banco/**'],
    rules: { 'no-restricted-imports': ['error', FRONTEIRA_DO_BANCO] },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
);
