// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONTAS, CPF_FICTICIO, EMAIL_FICTICIO, SENHA_DEMO, SENHA_HORIZON } from './dados';
import { criarSimulacao } from './simulacao';

let servidor: Server;
let porta: number;

beforeAll(async () => {
  const simulacao = criarSimulacao();
  servidor = createServer((req, res) =>
    simulacao(req, res, () => {
      res.statusCode = 418;
      res.end();
    }),
  );
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto));
  porta = (servidor.address() as AddressInfo).port;
});

afterAll(() => servidor.close());

interface Resposta {
  status: number;
  cabecalhos: Record<string, string | string[] | undefined>;
  corpo: Buffer;
  json: () => Record<string, unknown>;
}

function pedir(metodo: string, caminho: string, opcoes: { empresa?: string; cookie?: string; corpo?: unknown } = {}) {
  return new Promise<Resposta>((resolver, rejeitar) => {
    const corpo = opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo);
    const req = request(
      {
        host: '127.0.0.1',
        port: porta,
        method: metodo,
        path: caminho,
        headers: {
          host: `${opcoes.empresa ?? 'horizon'}.localhost:5173`,
          ...(opcoes.cookie ? { cookie: opcoes.cookie } : {}),
          ...(corpo ? { 'content-type': 'application/json' } : {}),
        },
      },
      (res) => {
        const pedacos: Buffer[] = [];
        res.on('data', (p: Buffer) => pedacos.push(p));
        res.on('end', () => {
          const tudo = Buffer.concat(pedacos);
          resolver({ status: res.statusCode ?? 0, cabecalhos: res.headers, corpo: tudo, json: () => JSON.parse(tudo.toString('utf8')) });
        });
      },
    );
    req.on('error', rejeitar);
    req.end(corpo);
  });
}

async function entrar(empresa: string, identificador: string, senha: string): Promise<string> {
  const resposta = await pedir('POST', '/api/sessao', { empresa, corpo: { identificador, senha } });
  expect(resposta.status).toBe(200);
  const cookie = String(resposta.cabecalhos['set-cookie']);
  expect(cookie).toMatch(/^__Host-sessao=[^;]+; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
  return cookie.split(';')[0];
}

describe('simulação da API (contrato de api/openapi.yaml)', () => {
  // Rotas que a interface do funcionário (T6) usa. O contrato pode ter outras (ex.: o login do
  // RH, da T10); elas não reprovam, porque a simulação só precisa servir a interface da T6.
  const ROTAS_DA_INTERFACE: [metodo: string, caminho: string, status: number][] = [
    ['GET', '/api/contexto', 200],
    ['GET', '/api/manifest.webmanifest', 200],
    ['GET', '/api/sessao', 200],
    ['POST', '/api/sessao', 200],
    ['DELETE', '/api/sessao', 204],
    ['GET', '/api/holerites', 200],
    ['GET', '/api/holerites/{id}/pdf', 200],
  ];

  it('as rotas que a interface usa estão no contrato e a simulação responde a cada uma', async () => {
    const contrato = readFileSync(new URL('../../api/openapi.yaml', import.meta.url), 'utf8');
    const caminhosDoContrato = new Set([...contrato.matchAll(/^ {2}(\/api\/[^:]+):$/gm)].map((m) => m[1]));
    for (const [metodo, caminho, status] of ROTAS_DA_INTERFACE) {
      expect(caminhosDoContrato.has(caminho), `${caminho} no openapi.yaml`).toBe(true);
      const cookie = await entrar('horizon', '1001', SENHA_HORIZON);
      const real = caminho.replace('{id}', CONTAS[0].holerites[0].id);
      const corpo = metodo === 'POST' ? { identificador: '1001', senha: SENHA_HORIZON } : undefined;
      expect((await pedir(metodo, real, { cookie, corpo })).status, `${metodo} ${caminho}`).toBe(status);
    }
  });

  it('fora de /api passa adiante (o Vite serve a interface)', async () => {
    expect((await pedir('GET', '/entrar')).status).toBe(418);
  });

  it('contexto e manifest vêm da empresa do endereço', async () => {
    expect((await pedir('GET', '/api/contexto', { empresa: 'demo' })).json()).toEqual({
      subdominio: 'demo',
      nome: 'Empresa Demonstração',
      logoUrl: null,
    });
    const manifest = await pedir('GET', '/api/manifest.webmanifest', { empresa: 'demo' });
    expect(manifest.cabecalhos['content-type']).toBe('application/manifest+json');
    expect(manifest.json()).toMatchObject({ name: 'Empresa Demonstração', short_name: 'Empresa Demo', start_url: '/', display: 'standalone' });
  });

  it.each(['www', 'nao-existe', 'a.b'])('endereço %s: 404 genérico (G-02)', async (empresa) => {
    const resposta = await pedir('GET', '/api/contexto', { empresa });
    expect(resposta.status).toBe(404);
    expect(resposta.json()).toEqual({ type: 'about:blank', title: 'Endereço não encontrado', status: 404 });
  });

  it('empresa suspensa: 403 em qualquer rota (CA16)', async () => {
    for (const [metodo, caminho] of [['GET', '/api/contexto'], ['POST', '/api/sessao'], ['GET', '/api/holerites']]) {
      const resposta = await pedir(metodo, caminho, { empresa: 'suspensa', corpo: metodo === 'POST' ? {} : undefined });
      expect(resposta.status).toBe(403);
      expect(resposta.json().type).toBe('urn:portal-holerite:problema:empresa-suspensa');
    }
  });

  it('login com CPF (com ou sem pontuação) ou matrícula; mensagem única para erro e inexistente (CA5)', async () => {
    await entrar('horizon', CPF_FICTICIO, SENHA_HORIZON);
    await entrar('horizon', '11144477735', SENHA_HORIZON);
    const errada = await pedir('POST', '/api/sessao', { corpo: { identificador: '1001', senha: 'errada' } });
    const inexistente = await pedir('POST', '/api/sessao', { corpo: { identificador: '9999', senha: 'errada' } });
    expect(errada.status).toBe(401);
    expect(errada.corpo.equals(inexistente.corpo)).toBe(true);
    expect((await pedir('POST', '/api/sessao', { corpo: { identificador: '' } })).status).toBe(400);
  });

  it('login por e-mail (T3c), como a API: sem diferenciar maiúsculas, sem espaços nas pontas, só na empresa do endereço', async () => {
    await entrar('horizon', EMAIL_FICTICIO, SENHA_HORIZON);
    await entrar('horizon', `  ${EMAIL_FICTICIO.toUpperCase()} `, SENHA_HORIZON);
    const naDemo = await pedir('POST', '/api/sessao', { empresa: 'demo', corpo: { identificador: EMAIL_FICTICIO, senha: SENHA_DEMO } });
    const inexistente = await pedir('POST', '/api/sessao', { corpo: { identificador: 'ninguem@exemplo.test', senha: SENHA_HORIZON } });
    const senhaErrada = await pedir('POST', '/api/sessao', { corpo: { identificador: EMAIL_FICTICIO, senha: 'errada' } });
    expect(naDemo.status).toBe(401);
    expect(inexistente.status).toBe(401);
    expect(senhaErrada.status).toBe(401);
    expect(inexistente.corpo.equals(senhaErrada.corpo)).toBe(true);
    // Até 254 caracteres (maxLength do contrato) o pedido é aceito e só não encontra a conta.
    const longo = `${'a'.repeat(254 - '@exemplo.test'.length)}@exemplo.test`;
    expect(longo).toHaveLength(254);
    expect((await pedir('POST', '/api/sessao', { corpo: { identificador: longo, senha: SENHA_HORIZON } })).status).toBe(401);
  });

  it('conta desativada: 403 só com a senha correta (CA8)', async () => {
    const certa = await pedir('POST', '/api/sessao', { corpo: { identificador: '2002', senha: SENHA_HORIZON } });
    expect(certa.status).toBe(403);
    expect(certa.json().type).toBe('urn:portal-holerite:problema:acesso-desativado');
    expect((await pedir('POST', '/api/sessao', { corpo: { identificador: '2002', senha: 'errada' } })).status).toBe(401);
  });

  it('X tenta Y: mesmo CPF com senhas independentes; cookie de X não vale em Y (CA15)', async () => {
    const naDemoComSenhaDaHorizon = await pedir('POST', '/api/sessao', {
      empresa: 'demo',
      corpo: { identificador: CPF_FICTICIO, senha: SENHA_HORIZON },
    });
    expect(naDemoComSenhaDaHorizon.status).toBe(401);
    await entrar('demo', CPF_FICTICIO, SENHA_DEMO);
    const cookieDaHorizon = await entrar('horizon', CPF_FICTICIO, SENHA_HORIZON);
    expect((await pedir('GET', '/api/holerites', { empresa: 'demo', cookie: cookieDaHorizon })).status).toBe(401);
  });

  it('lista só os próprios, do mais recente ao mais antigo (CA2); vazia é 200 (CA9)', async () => {
    const cookie = await entrar('horizon', '1001', SENHA_HORIZON);
    const itens = (await pedir('GET', '/api/holerites', { cookie })).json().itens as { competencia: string; tipo: string }[];
    expect(itens.map((i) => `${i.competencia} ${i.tipo}`)).toEqual(['2026-11 decimo-terceiro-1', '2026-11 mensal', '2025-12 decimo-terceiro-2']);
    const vazia = await pedir('GET', '/api/holerites', { cookie: await entrar('horizon', '3003', SENHA_HORIZON) });
    expect(vazia.json()).toEqual({ itens: [] });
  });

  it('PDF: inline ou attachment, sem cache; de outra pessoa ou empresa igual a inexistente (CA3, CA4, CA14)', async () => {
    const cookie = await entrar('horizon', '1001', SENHA_HORIZON);
    const id = CONTAS[0].holerites[1].id;
    const abrir = await pedir('GET', `/api/holerites/${id}/pdf`, { cookie });
    expect(abrir.cabecalhos['content-type']).toBe('application/pdf');
    expect(abrir.cabecalhos['content-disposition']).toBe('inline; filename="holerite-2026-11-mensal.pdf"');
    expect(abrir.cabecalhos['cache-control']).toBe('no-store');
    expect(abrir.corpo.subarray(0, 5).toString()).toBe('%PDF-');
    const baixar = await pedir('GET', `/api/holerites/${id}/pdf?download=1`, { cookie });
    expect(baixar.cabecalhos['content-disposition']).toBe('attachment; filename="holerite-2026-11-mensal.pdf"');
    expect(baixar.corpo.equals(abrir.corpo)).toBe(true);

    const daDemo = CONTAS.find((c) => c.subdominio === 'demo')!.holerites[0].id;
    const deOutra = await pedir('GET', `/api/holerites/${daDemo}/pdf`, { cookie });
    const inexistente = await pedir('GET', '/api/holerites/00000000-0000-4000-8000-000000000000/pdf', { cookie });
    expect(deOutra.status).toBe(404);
    expect(deOutra.corpo.equals(inexistente.corpo)).toBe(true);
    expect((await pedir('GET', `/api/holerites/${id}/pdf`)).status).toBe(401);
  });

  it('sair encerra a sessão no servidor', async () => {
    const cookie = await entrar('horizon', '1001', SENHA_HORIZON);
    const saida = await pedir('DELETE', '/api/sessao', { cookie });
    expect(saida.status).toBe(204);
    expect(String(saida.cabecalhos['set-cookie'])).toContain('Max-Age=0');
    expect((await pedir('GET', '/api/sessao', { cookie })).status).toBe(401);
  });
});
