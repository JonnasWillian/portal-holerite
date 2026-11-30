import { expect, test } from '@playwright/test';
import { endereco } from './apoio';

test('dois subdomínios abrem a aplicação, cada um com a sua empresa', async ({ page }) => {
  for (const [subdominio, nome] of [
    ['horizon', 'Horizon'],
    ['demo', 'Empresa Demonstração'],
  ]) {
    await page.goto(endereco(subdominio));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
    await expect(page.getByText(`Holerites da ${nome}`)).toBeVisible();
  }
});

test('cookie __Host- funciona no HTTPS local e fica só no próprio subdomínio', async ({ page, context }) => {
  await page.goto(endereco('horizon'));
  await page.evaluate(() => {
    document.cookie = '__Host-teste=1; Secure; Path=/; SameSite=Lax';
  });

  const deHorizon = await context.cookies(endereco('horizon'));
  expect(deHorizon.map((c) => c.name)).toContain('__Host-teste');
  expect(deHorizon.find((c) => c.name === '__Host-teste')).toMatchObject({ domain: 'horizon.localhost', secure: true });

  const deDemo = await context.cookies(endereco('demo'));
  expect(deDemo.map((c) => c.name)).not.toContain('__Host-teste');
});

test('nome reservado não abre empresa (G-02)', async ({ page }) => {
  await page.goto(endereco('www'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Endereço não encontrado');
});
