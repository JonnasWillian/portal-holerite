// T4: lista e PDF dos próprios holerites (CA2, CA3, CA4, CA9, CA14), pela API, com PostgreSQL real
// e o papel app. Dados e PDFs fictícios.
import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule, configurarHttp } from '../app.module.js';
import { type ApoioDeContas, criarApoioDeContas, type EmpresaDeTeste } from '../banco/contas.apoio.js';
import type { Config } from '../config/config.js';

const NAO_ENCONTRADO = { type: 'about:blank', title: 'Não encontrado', status: 404 };
const SENHA = 'frase-de-teste-t4';

/** PDF fictício com todos os 256 valores de byte, para provar que nada é convertido no caminho. */
function pdfFicticio(rotulo: string): Buffer {
  return Buffer.concat([
    Buffer.from(`%PDF-1.4\n% holerite fictício ${rotulo}\n`),
    Buffer.from(Array.from({ length: 256 }, (_, i) => i)),
    randomBytes(4096),
    Buffer.from('\n%%EOF\n'),
  ]);
}

let app: INestApplication;
let apoio: ApoioDeContas;
let x: EmpresaDeTeste;
let y: EmpresaDeTeste;
const pdfs: Record<string, Buffer> = {};
const ids: Record<string, string> = {};

const host = (e: EmpresaDeTeste) => `${e.subdominio}.localhost:5173`;
const api = () => request(app.getHttpServer());

async function entrar(empresa: EmpresaDeTeste, identificador: string): Promise<string> {
  const resposta = await api().post('/api/sessao/funcionario').set('Host', host(empresa)).send({ identificador, senha: SENHA }).expect(200);
  const cookie = ([] as string[]).concat(resposta.headers['set-cookie'] ?? []).find((c) => c.startsWith('__Host-sessao='));
  return (cookie as string).split(';')[0];
}

/** Lê o corpo como bytes, sem conversão de texto. */
function bytes(pedido: request.Test): request.Test {
  return pedido.buffer(true).parse((res, fim) => {
    const partes: Buffer[] = [];
    res.on('data', (c: Buffer) => partes.push(c));
    res.on('end', () => fim(null, Buffer.concat(partes)));
  });
}

let cookieA: string;
let cookieSemHolerite: string;
let anaId: string;

beforeAll(async () => {
  apoio = criarApoioDeContas();
  x = await apoio.empresa('t4-x', 'Empresa X (teste)');
  y = await apoio.empresa('t4-y', 'Empresa Y (teste)');
  const a = await apoio.funcionario(x.id, { nome: 'Ana Teste', cpf: '11144477735', matricula: '1001', senha: SENHA });
  anaId = a;
  const b = await apoio.funcionario(x.id, { nome: 'Bia Teste', cpf: '22233344405', matricula: '1002', senha: SENHA });
  await apoio.funcionario(x.id, { nome: 'Caio Teste', cpf: '33344455566', matricula: '1003', senha: SENHA });
  const c = await apoio.funcionario(y.id, { nome: 'Davi Teste', cpf: '11144477735', matricula: '1001', senha: SENHA });
  await apoio.rh(x.id, { nome: 'Rita Teste', email: 'rh@x.exemplo.test', senha: SENHA });

  // Ana (X): fora de ordem de propósito, mais um não publicado.
  for (const [chave, competencia, tipo, tipoRotulo] of [
    ['a-out-mensal', '2026-10', 'mensal', 'Mensal'],
    ['a-nov-adiantamento', '2026-11', 'adiantamento', 'Adiantamento'],
    ['a-nov-mensal', '2026-11', 'mensal', 'Mensal'],
    ['a-nov-13-1', '2026-11', 'decimo-terceiro-1', '13º salário, 1ª parcela'],
    ['a-dez-13-2', '2026-12', 'decimo-terceiro-2', '13º salário, 2ª parcela'],
    ['a-2025-dez-mensal', '2025-12', 'mensal', 'Mensal'],
  ] as const) {
    pdfs[chave] = pdfFicticio(chave);
    ids[chave] = await apoio.documento(x.id, a, { competencia, tipo, tipoRotulo, conteudo: pdfs[chave] });
  }
  ids['a-rascunho'] = await apoio.documento(x.id, a, { competencia: '2027-01', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: pdfFicticio('rascunho'), publicado: false });
  ids['b-nov-mensal'] = await apoio.documento(x.id, b, { competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: pdfFicticio('b') });
  ids['c-nov-mensal'] = await apoio.documento(y.id, c, { competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: pdfFicticio('c') });

  const config: Config = { ambiente: 'test', porta: 0, dominioBase: 'localhost', databaseUrlApp: process.env.DATABASE_URL_APP as string, proxyConfiavel: 'loopback' };
  const modulo = await Test.createTestingModule({ imports: [AppModule.com(config)] }).compile();
  app = modulo.createNestApplication({ logger: false });
  configurarHttp(app, config);
  await app.init();

  cookieA = await entrar(x, '1001');
  cookieSemHolerite = await entrar(x, '1003');
});

afterAll(async () => {
  await app?.close();
  await apoio?.fechar();
});

describe('CA2 e CA9: lista dos próprios holerites', () => {
  it('só os publicados do próprio funcionário, do mais recente ao mais antigo, com competência e tipo', async () => {
    const resposta = await api().get('/api/holerites').set('Host', host(x)).set('Cookie', cookieA).expect(200);
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(resposta.body).toEqual({
      itens: [
        { id: ids['a-dez-13-2'], competencia: '2026-12', tipo: 'decimo-terceiro-2', tipoRotulo: '13º salário, 2ª parcela' },
        { id: ids['a-nov-13-1'], competencia: '2026-11', tipo: 'decimo-terceiro-1', tipoRotulo: '13º salário, 1ª parcela' },
        { id: ids['a-nov-mensal'], competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' },
        { id: ids['a-nov-adiantamento'], competencia: '2026-11', tipo: 'adiantamento', tipoRotulo: 'Adiantamento' },
        { id: ids['a-out-mensal'], competencia: '2026-10', tipo: 'mensal', tipoRotulo: 'Mensal' },
        { id: ids['a-2025-dez-mensal'], competencia: '2025-12', tipo: 'mensal', tipoRotulo: 'Mensal' },
      ],
    });
  });

  it('sem holerite: lista vazia com 200, nunca 404 (CA9)', async () => {
    await api().get('/api/holerites').set('Host', host(x)).set('Cookie', cookieSemHolerite).expect(200, { itens: [] });
  });

  it('sem sessão, ou com sessão de RH, a lista não sai', async () => {
    await api().get('/api/holerites').set('Host', host(x)).expect(401);
    const rh = await api().post('/api/sessao/rh').set('Host', host(x)).send({ email: 'rh@x.exemplo.test', senha: SENHA }).expect(200);
    const cookieRh = ([] as string[]).concat(rh.headers['set-cookie']).find((c) => c.startsWith('__Host-sessao='))!.split(';')[0];
    await api().get('/api/holerites').set('Host', host(x)).set('Cookie', cookieRh).expect(401);
  });
});

describe('CA3: o PDF abre e baixa idêntico byte a byte ao gravado', () => {
  it('Abrir: inline, application/pdf, sem cache, mesmo conteúdo', async () => {
    const resposta = await bytes(api().get(`/api/holerites/${ids['a-nov-mensal']}/pdf`).set('Host', host(x)).set('Cookie', cookieA)).expect(200);
    expect(Buffer.isBuffer(resposta.body)).toBe(true);
    expect((resposta.body as Buffer).equals(pdfs['a-nov-mensal'])).toBe(true);
    expect(resposta.headers['content-type']).toBe('application/pdf');
    expect(resposta.headers['content-length']).toBe(String(pdfs['a-nov-mensal'].length));
    expect(resposta.headers['content-disposition']).toBe('inline; filename="holerite-2026-11-mensal.pdf"');
    expect(resposta.headers['cache-control']).toBe('no-store');
    expect(resposta.headers['x-content-type-options']).toBe('nosniff');
  });

  it('Baixar (?download=1): attachment, mesmo conteúdo; o nome não leva nome nem CPF', async () => {
    const resposta = await bytes(
      api().get(`/api/holerites/${ids['a-nov-13-1']}/pdf?download=1`).set('Host', host(x)).set('Cookie', cookieA),
    ).expect(200);
    expect((resposta.body as Buffer).equals(pdfs['a-nov-13-1'])).toBe(true);
    expect(resposta.headers['content-disposition']).toBe('attachment; filename="holerite-2026-11-decimo-terceiro-1.pdf"');
    expect(resposta.headers['content-disposition']).not.toMatch(/Ana|11144477735/);
  });

  it('conteúdo alterado no banco não é entregue: 500 sem o arquivo', async () => {
    const id = await apoio.documento(x.id, anaId, { competencia: '2024-01', tipo: 'mensal', tipoRotulo: 'Mensal', conteudo: pdfFicticio('corromper') });
    await apoio.corromperArquivo(x.id, id);
    const resposta = await api().get(`/api/holerites/${id}/pdf`).set('Host', host(x)).set('Cookie', cookieA).expect(500);
    expect(resposta.headers['content-type']).toContain('application/problem+json');
    expect(resposta.text).not.toContain('%PDF');
  });
});

describe('CA4 e CA14: holerite de outra pessoa ou de outra empresa é igual a inexistente', () => {
  async function respostaDe(caminho: string, empresa = x, cookie = cookieA) {
    const r = await api().get(caminho).set('Host', host(empresa)).set('Cookie', cookie);
    return { status: r.status, tipo: r.headers['content-type'], corpo: r.text };
  }

  it('A pede o holerite de B, um id inexistente, um id malformado e o próprio não publicado: mesma resposta', async () => {
    const inexistente = await respostaDe('/api/holerites/00000000-0000-4000-8000-000000000000/pdf');
    expect(inexistente.status).toBe(404);
    expect(JSON.parse(inexistente.corpo)).toEqual(NAO_ENCONTRADO);
    for (const caminho of [
      `/api/holerites/${ids['b-nov-mensal']}/pdf`,
      `/api/holerites/${ids['b-nov-mensal']}/pdf?download=1`,
      '/api/holerites/nao-e-um-id/pdf',
      `/api/holerites/${ids['a-rascunho']}/pdf`,
    ]) {
      expect({ caminho, ...(await respostaDe(caminho)) }).toEqual({ caminho, ...inexistente });
    }
  });

  it('X tenta Y: o holerite de outra empresa também é igual a inexistente', async () => {
    const inexistente = await respostaDe('/api/holerites/00000000-0000-4000-8000-000000000000/pdf');
    expect(await respostaDe(`/api/holerites/${ids['c-nov-mensal']}/pdf`)).toEqual(inexistente);
  });

  it('X tenta Y: o cookie de X não lista nem abre nada no endereço de Y', async () => {
    await api().get('/api/holerites').set('Host', host(y)).set('Cookie', cookieA).expect(401);
    await api().get(`/api/holerites/${ids['a-nov-mensal']}/pdf`).set('Host', host(y)).set('Cookie', cookieA).expect(401);
  });

  it('o funcionário de Y, com o mesmo CPF, vê só o holerite de Y', async () => {
    const cookieC = await entrar(y, '111.444.777-35');
    const lista = await api().get('/api/holerites').set('Host', host(y)).set('Cookie', cookieC).expect(200);
    expect(lista.body.itens.map((i: { id: string }) => i.id)).toEqual([ids['c-nov-mensal']]);
    const deA = await api().get(`/api/holerites/${ids['a-nov-mensal']}/pdf`).set('Host', host(y)).set('Cookie', cookieC).expect(404);
    expect(JSON.parse(deA.text)).toEqual(NAO_ENCONTRADO);
  });
});
