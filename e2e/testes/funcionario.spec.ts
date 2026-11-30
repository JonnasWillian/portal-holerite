import { readFile } from 'node:fs/promises';
import { expect, test, type Download } from '@playwright/test';
import {
  API_SIMULADA,
  CPF_FICTICIO,
  EMAIL_DE_TESTE,
  endereco,
  entrar,
  semRolagemHorizontal,
  semViolacoesDeAcessibilidade,
  SENHA_DEMO,
  SENHA_HORIZON,
  vigiarConsole,
} from './apoio';

// T6: F-02 Entrar e F-10 Meus holerites, em 360 px, nas duas empresas fictícias.
// Logo: só a simulação devolve um logo (fictício) para a horizon. A API real devolve logoUrl null
// até a T25, e então o cabeçalho mostra o nome em texto (design 6.0), que é o que se confere.
const EMPRESAS = [
  {
    subdominio: 'horizon',
    nome: 'Horizon',
    comLogo: API_SIMULADA,
    senha: SENHA_HORIZON,
    anos: ['2026', '2025'],
    holerites: ['Novembro de 2026, 13º salário – 1ª parcela', 'Novembro de 2026, Mensal', 'Dezembro de 2025, 13º salário – 2ª parcela'],
    arquivo: 'holerite-2026-11-decimo-terceiro-1.pdf',
  },
  {
    subdominio: 'demo',
    nome: 'Empresa Demonstração',
    comLogo: false,
    senha: SENHA_DEMO,
    anos: ['2026'],
    holerites: ['Outubro de 2026, Mensal'],
    arquivo: 'holerite-2026-10-mensal.pdf',
  },
];

for (const empresa of EMPRESAS) {
  test(`${empresa.subdominio}: entrar, ver a lista, abrir e baixar o PDF e sair`, async ({ page }) => {
    const semErrosNoConsole = vigiarConsole(page);

    // F-02
    await page.goto(endereco(empresa.subdominio));
    await expect(page).toHaveURL(endereco(empresa.subdominio, '/entrar'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
    await expect(page).toHaveTitle(`Entrar – ${empresa.nome}`);
    await expect(page.getByText(`Holerites da ${empresa.nome}`)).toBeVisible();
    if (empresa.comLogo) await expect(page.getByRole('img', { name: empresa.nome })).toBeVisible();
    else await expect(page.locator('.logo__nome')).toHaveText(empresa.nome);
    await semViolacoesDeAcessibilidade(page);
    await semRolagemHorizontal(page);

    // Validação no envio
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByText('Informe seu CPF, sua matrícula ou seu e-mail.')).toBeVisible();
    await expect(page.getByText('Informe sua senha.')).toBeVisible();
    await expect(page.getByLabel('CPF, matrícula ou e-mail')).toBeFocused();
    await semViolacoesDeAcessibilidade(page);

    // Mensagem única (CA5)
    await entrar(page, CPF_FICTICIO, 'senha-errada');
    const aviso = page.getByRole('alert');
    await expect(aviso).toContainText('Não foi possível entrar.');
    await expect(aviso).toContainText('Confira a senha e o CPF, a matrícula ou o e-mail que você digitou.');
    await expect(aviso).toBeFocused();
    await expect(page.getByLabel('CPF, matrícula ou e-mail')).toHaveValue(CPF_FICTICIO);
    await expect(page.getByLabel('Senha', { exact: true })).toHaveValue('');
    await semViolacoesDeAcessibilidade(page);

    // Entra pelo teclado (Enter no campo de senha)
    await page.getByLabel('Senha', { exact: true }).fill(empresa.senha);
    await page.getByLabel('Senha', { exact: true }).press('Enter');

    // F-10 (CA2)
    await expect(page).toHaveURL(endereco(empresa.subdominio, '/'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus holerites');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page).toHaveTitle(`Meus holerites – ${empresa.nome}`);
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(empresa.anos);
    await expect(page.getByRole('listitem')).toHaveCount(empresa.holerites.length);
    for (const holerite of empresa.holerites) {
      await expect(page.getByRole('button', { name: `Abrir holerite de ${holerite} (abre em nova aba)` })).toBeVisible();
      await expect(page.getByRole('button', { name: `Baixar holerite de ${holerite}`, exact: true })).toBeVisible();
    }
    // Logo ou nome é link para o início, com alvo de pelo menos 48 px (design 5.4; DEF-001 da T6).
    const linkDoInicio = page.getByRole('banner').getByRole('link', { name: empresa.nome });
    await expect(linkDoInicio).toHaveAttribute('href', '/');
    expect((await linkDoInicio.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await semViolacoesDeAcessibilidade(page);
    await semRolagemHorizontal(page);

    // Bytes servidos pela API, para comparar com o que a interface entrega (CA3).
    const lista = await (await page.request.get(endereco(empresa.subdominio, '/api/holerites'))).json();
    const original = await (await page.request.get(endereco(empresa.subdominio, `/api/holerites/${lista.itens[0].id}/pdf`))).body();

    // Abrir: nova aba com o PDF, idêntico ao servido. O Chromium sem interface não tem
    // visualizador de PDF e entrega o arquivo da aba como download (como o Chrome Android pode
    // fazer, o que o design aceita); o que se confere é a aba nova e o conteúdo dela.
    const downloadDaAba = new Promise<Download>((receber) => page.once('popup', (aba) => aba.once('download', receber)));
    await page.getByRole('button', { name: `Abrir holerite de ${empresa.holerites[0]} (abre em nova aba)` }).click();
    const daAba = await downloadDaAba;
    expect(daAba.url()).toMatch(/^blob:https:\/\//);
    expect((await readFile(await daAba.path())).equals(original)).toBe(true);
    await daAba.page().close();

    // Baixar: arquivo com o nome sem dado pessoal, idêntico ao servido
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: `Baixar holerite de ${empresa.holerites[0]}`, exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe(empresa.arquivo);
    expect((await readFile(await download.path())).equals(original)).toBe(true);

    // Sair
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(endereco(empresa.subdominio, '/entrar'));
    await expect(page.getByRole('status').filter({ hasText: 'Você saiu da sua conta.' })).toBeVisible();
    await page.goto(endereco(empresa.subdominio));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');

    semErrosNoConsole();
  });
}

test('horizon: sem holerite mostra "Nenhum holerite disponível ainda" (CA9)', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, '3003', SENHA_HORIZON);
  await expect(page.getByText('Nenhum holerite disponível ainda')).toBeVisible();
  await expect(page.getByText('Quando o RH publicar seu holerite, ele aparece aqui.')).toBeVisible();
  await expect(page.getByRole('list')).toHaveCount(0);
  await semViolacoesDeAcessibilidade(page);
});

test('horizon: conta desativada com a senha certa vê o aviso próprio (CA8)', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, '2002', SENHA_HORIZON);
  await expect(page.getByRole('alert')).toHaveText('Seu acesso foi desativado.Se precisar de um holerite, procure o RH da sua empresa.');
  await entrar(page, '2002', 'senha-errada');
  await expect(page.getByRole('alert')).toContainText('Não foi possível entrar.');
});

test('horizon: entra por e-mail, com maiúsculas e espaços nas pontas (T3c, #10); o e-mail não vale na demo', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, `  ${EMAIL_DE_TESTE.toUpperCase()} `, SENHA_HORIZON);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus holerites');
  await expect(page.getByRole('listitem')).toHaveCount(3);

  await page.goto(endereco('demo'));
  await entrar(page, EMAIL_DE_TESTE, SENHA_DEMO);
  await expect(page.getByRole('alert')).toContainText('Não foi possível entrar.');
  await expect(page.getByLabel('CPF, matrícula ou e-mail')).toHaveValue(EMAIL_DE_TESTE);
});

test('X tenta Y: sessão e senha de uma empresa não valem na outra (CA15)', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, CPF_FICTICIO, SENHA_HORIZON);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus holerites');

  await page.goto(endereco('demo'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
  await entrar(page, CPF_FICTICIO, SENHA_HORIZON);
  await expect(page.getByRole('alert')).toContainText('Não foi possível entrar.');
  await entrar(page, CPF_FICTICIO, SENHA_DEMO);
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('Outubro de 2026', { exact: true })).toBeVisible();
  await expect(page.getByText('Novembro de 2026', { exact: true })).toHaveCount(0);
});

test('F-10: carregando, erro e "Tentar de novo"', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, '1001', SENHA_HORIZON);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus holerites');

  // A resposta fica presa até o teste liberar: o estado "carregando" é conferido sem corrida.
  let liberar: () => void = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  let falhar = true;
  await page.route('**/api/holerites', async (rota) => {
    if (!falhar) return rota.fallback();
    await liberada;
    await rota.fulfill({ status: 500, contentType: 'application/problem+json', body: '{"status":500}' });
  });
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Carregando seus holerites…' })).toBeAttached();
  await expect(page.locator('.cartao-holerite--esqueleto')).toHaveCount(3);
  await semViolacoesDeAcessibilidade(page);

  liberar();
  await expect(page.getByRole('alert')).toHaveText('Não foi possível carregar seus holerites. Confira sua conexão e tente de novo.');
  await semViolacoesDeAcessibilidade(page);
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(3);
});

test('F-10: erro ao baixar aparece dentro do cartão', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, '1001', SENHA_HORIZON);
  await page.route('**/pdf?download=1', (rota) => rota.fulfill({ status: 500, body: '' }));
  await page.getByRole('button', { name: 'Baixar holerite de Novembro de 2026, Mensal', exact: true }).click();
  const cartao = page.getByRole('listitem').filter({ hasText: 'Mensal' });
  await expect(cartao.getByRole('alert')).toHaveText('Não foi possível abrir este holerite. Tente de novo em instantes.');
  await semViolacoesDeAcessibilidade(page);
});

test('G-04: sessão que termina durante o uso volta a Entrar com o aviso', async ({ page, context }) => {
  await page.goto(endereco('horizon'));
  await entrar(page, '1001', SENHA_HORIZON);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meus holerites');
  await context.clearCookies();
  await page.getByRole('button', { name: 'Baixar holerite de Novembro de 2026, Mensal', exact: true }).click();
  await expect(page).toHaveURL(endereco('horizon', '/entrar'));
  await expect(page.getByRole('status').filter({ hasText: 'Sua sessão terminou. Entre de novo para continuar.' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await semViolacoesDeAcessibilidade(page);
});

test('G-05: faixa sem conexão, mesmo texto no envio, e volta da conexão', async ({ page, context }) => {
  await page.goto(endereco('demo'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
  await context.setOffline(true);
  const faixa = page.locator('.faixa-conexao');
  await expect(faixa).toHaveText('Sem conexão com a internet. Confira sua conexão e tente de novo.');
  await semViolacoesDeAcessibilidade(page);
  await semRolagemHorizontal(page);
  await entrar(page, '1001', SENHA_DEMO);
  await expect(page.getByRole('alert')).toHaveText('Sem conexão com a internet. Confira sua conexão e tente de novo.');
  await context.setOffline(false);
  await expect(faixa.getByText('Conexão restabelecida.')).toBeAttached();
  await expect(faixa.locator('.aviso')).toHaveCount(0);
});

test('G-01, G-02 e G-03', async ({ page }) => {
  await page.goto(endereco('suspensa'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Acesso suspenso.');
  await expect(page.getByText('Procure o RH da sua empresa.')).toBeVisible();
  await expect(page).toHaveTitle('Acesso suspenso');
  await expect(page.getByRole('link')).toHaveCount(0);
  await semViolacoesDeAcessibilidade(page);

  await page.goto(endereco('nao-existe', '/entrar'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Endereço não encontrado');
  await expect(page.getByText('O endereço do portal é informado pelo RH da sua empresa.', { exact: false })).toBeVisible();
  await expect(page).toHaveTitle('Endereço não encontrado');
  await semViolacoesDeAcessibilidade(page);

  await page.goto(endereco('horizon', '/rota-que-nao-existe'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada');
  await expect(page).toHaveTitle('Página não encontrada – Horizon');
  await semViolacoesDeAcessibilidade(page);
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
});

test('teclado: pular para o conteúdo, entrar e chegar ao primeiro holerite', async ({ page }) => {
  await page.goto(endereco('horizon'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Entrar');
  await page.keyboard.press('Tab');
  const pular = page.getByRole('link', { name: 'Pular para o conteúdo' });
  await expect(pular).toBeFocused();
  await expect(pular).toBeInViewport();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('CPF, matrícula ou e-mail')).toBeFocused();
  await page.keyboard.type('1001');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Senha', { exact: true })).toBeFocused();
  await page.keyboard.type(SENHA_HORIZON);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Mostrar' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Esqueci minha senha' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  // A lista chega depois do título; com a API real, o Tab antes dela passava do primeiro holerite.
  const primeiroAbrir = page.getByRole('button', { name: /^Abrir holerite de Novembro de 2026, 13º/ });
  await expect(primeiroAbrir).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(primeiroAbrir).toBeFocused();
});

test('PWA: manifest com o nome de cada empresa e ícones genéricos', async ({ page }) => {
  for (const [subdominio, nome, curto] of [
    ['horizon', 'Horizon', 'Horizon'],
    ['demo', 'Empresa Demonstração', 'Empresa Demo'],
  ]) {
    await page.goto(endereco(subdominio));
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await page.request.get(endereco(subdominio, href!))).json();
    expect(manifest).toMatchObject({ name: nome, short_name: curto, start_url: '/', display: 'standalone', lang: 'pt-BR' });
    for (const icone of manifest.icons as { src: string }[]) {
      const resposta = await page.request.get(endereco(subdominio, icone.src));
      expect(resposta.headers()['content-type']).toBe('image/png');
    }
  }
});
