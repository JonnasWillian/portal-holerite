import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

import { EMAIL_FICTICIO } from '../../web/simulacao-api/dados';

export { CPF_FICTICIO, SENHA_DEMO, SENHA_HORIZON } from '../../web/simulacao-api/dados';

/** E-mail da 1001 da horizon: o da simulação, ou o SEMENTE_RH_EMAIL da semente com a API real. */
export const EMAIL_DE_TESTE = process.env.SEMENTE_RH_EMAIL?.trim() || EMAIL_FICTICIO;

/** Mesmo padrão do playwright.config.ts: simulação, salvo API_SIMULADA=0. */
export const API_SIMULADA = (process.env.API_SIMULADA ?? '1') === '1';

export const endereco = (subdominio: string, caminho = '/') => `https://${subdominio}.localhost:5173${caminho}`;

/** axe com as regras WCAG 2.0, 2.1 e 2.2 nível A e AA e boas práticas (mesmo critério do Design). */
export async function semViolacoesDeAcessibilidade(page: Page) {
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const resumo = resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumo, 'violações do axe').toEqual([]);
}

/** Reflow (WCAG 1.4.10): nada passa da largura da tela. */
export async function semRolagemHorizontal(page: Page) {
  const larguras = await page.evaluate(() => ({ conteudo: document.documentElement.scrollWidth, tela: window.innerWidth }));
  expect(larguras.conteudo).toBeLessThanOrEqual(larguras.tela);
}

/**
 * Falha o teste com erro no console. As respostas 401, 403 e 404 esperadas da API (sem sessão,
 * empresa suspensa, endereço desconhecido) o navegador registra como "Failed to load resource";
 * essas não contam.
 */
export function vigiarConsole(page: Page): () => void {
  const erros: string[] = [];
  page.on('console', (mensagem) => {
    if (mensagem.type() !== 'error') return;
    if (/^Failed to load resource: the server responded with a status of (401|403|404|500)/.test(mensagem.text())) return;
    erros.push(mensagem.text());
  });
  page.on('pageerror', (erro) => erros.push(erro.message));
  return () => expect(erros, 'erros no console').toEqual([]);
}

export async function entrar(page: Page, identificador: string, senha: string) {
  await page.getByLabel('CPF, matrícula ou e-mail').fill(identificador);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
