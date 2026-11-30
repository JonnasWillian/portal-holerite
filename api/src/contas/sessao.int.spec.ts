// T3: contas por empresa e sessão (CA8, CA14, CA15, CA16, G-02), pela API, com PostgreSQL real e o
// papel app. Os dados são fictícios.
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule, configurarHttp } from '../app.module.js';
import { type ApoioDeContas, criarApoioDeContas, type EmpresaDeTeste } from '../banco/contas.apoio.js';
import type { Config } from '../config/config.js';

const ENDERECO_NAO_ENCONTRADO = { type: 'about:blank', title: 'Endereço não encontrado', status: 404 };
// Corpos do contrato do Front-end (api/openapi.yaml, T6).
const EMPRESA_SUSPENSA = {
  type: 'urn:portal-holerite:problema:empresa-suspensa',
  title: 'Acesso suspenso.',
  status: 403,
  detail: 'Procure o RH da sua empresa.',
};
const CREDENCIAIS_INVALIDAS = { type: 'urn:portal-holerite:problema:credenciais-invalidas', title: 'Não foi possível entrar', status: 401 };
const CONTA_DESATIVADA = { type: 'urn:portal-holerite:problema:acesso-desativado', title: 'Acesso desativado', status: 403 };
const SESSAO_AUSENTE = { type: 'urn:portal-holerite:problema:sem-sessao', title: 'Sem sessão', status: 401 };

// Mesmo CPF e mesma matrícula nas duas empresas (CA15), com senhas diferentes.
const CPF = '11144477735';
const SENHA_X = 'frase-de-teste-x';
const SENHA_Y = 'frase-de-teste-y';
const EMAIL = 'ana.teste@exemplo.test';

let app: INestApplication;
let apoio: ApoioDeContas;
let x: EmpresaDeTeste;
let y: EmpresaDeTeste;
let funcionarioX: string;
let desativadoX: string;

const host = (e: EmpresaDeTeste) => `${e.subdominio}.localhost:5173`;
const api = () => request(app.getHttpServer());

function corpo(resposta: request.Response): unknown {
  return JSON.parse(resposta.text);
}

function cookieDeSessao(resposta: request.Response): string | undefined {
  const cabecalhos = ([] as string[]).concat(resposta.headers['set-cookie'] ?? []);
  return cabecalhos.find((c) => c.startsWith('__Host-sessao='));
}

/** Só o par nome=valor, como o navegador manda de volta. */
function parDoCookie(setCookie: string | undefined): string {
  expect(setCookie, 'Set-Cookie da sessão').toBeTruthy();
  return (setCookie as string).split(';')[0];
}

function entrarFuncionario(empresa: EmpresaDeTeste, identificador: string, senha: string) {
  return api().post('/api/sessao').set('Host', host(empresa)).send({ identificador, senha });
}

beforeAll(async () => {
  apoio = criarApoioDeContas();
  x = await apoio.empresa('t3-x', 'Empresa X (teste)');
  y = await apoio.empresa('t3-y', 'Empresa Y (teste)');
  // Mesmo e-mail nas duas empresas, como o mesmo CPF (CA15).
  funcionarioX = await apoio.funcionario(x.id, { nome: 'Ana Teste', cpf: CPF, matricula: '1001', senha: SENHA_X, email: EMAIL });
  await apoio.funcionario(y.id, { nome: 'Bruno Teste', cpf: CPF, matricula: '1001', senha: SENHA_Y, email: EMAIL });
  desativadoX = await apoio.funcionario(x.id, { nome: 'Caio Teste', cpf: '22233344405', matricula: '1002', senha: SENHA_X, situacao: 'desativado' });
  await apoio.funcionario(x.id, { nome: 'Dora Teste', cpf: '33344455566', matricula: '1003', senha: null });
  await apoio.rh(x.id, { nome: 'Rita RH Teste', email: 'rh@x.exemplo.test', senha: SENHA_X });

  const config: Config = { ambiente: 'test', porta: 0, dominioBase: 'localhost', databaseUrlApp: process.env.DATABASE_URL_APP as string, proxyConfiavel: 'loopback' };
  const modulo = await Test.createTestingModule({ imports: [AppModule.com(config)] }).compile();
  app = modulo.createNestApplication({ logger: false });
  configurarHttp(app, config);
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await apoio?.fechar();
});

describe('empresa pelo endereço', () => {
  it('GET /api/contexto devolve subdomínio, nome e logoUrl nulo (sem logo até a T25)', async () => {
    await api().get('/api/contexto').set('Host', host(x)).expect(200, { subdominio: x.subdominio, nome: 'Empresa X (teste)', logoUrl: null });
  });

  it('GET /api/manifest.webmanifest traz o nome da empresa do endereço, sem cache', async () => {
    const resposta = await api().get('/api/manifest.webmanifest').set('Host', host(x)).expect(200);
    expect(resposta.headers['content-type']).toContain('application/manifest+json');
    expect(resposta.headers['cache-control']).toBe('no-cache');
    expect(JSON.parse(resposta.text)).toEqual({
      name: 'Empresa X (teste)',
      short_name: 'Empresa X (t',
      lang: 'pt-BR',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#F4F5F7',
      theme_color: '#FFFFFF',
      icons: [
        { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    });
    // X tenta Y: cada endereço tem o seu nome.
    expect(JSON.parse((await api().get('/api/manifest.webmanifest').set('Host', host(y)).expect(200)).text).name).toBe('Empresa Y (teste)');
  });

  it('(a) empresa inexistente recebe o mesmo 404 de um endereço inválido, em toda rota (G-02)', async () => {
    for (const [metodo, caminho] of [
      ['get', '/api/contexto'],
      ['post', '/api/sessao'],
      ['get', '/api/manifest.webmanifest'],
      ['get', '/api/sessao'],
      ['delete', '/api/sessao'],
    ] as const) {
      const resposta = await api()[metodo](caminho).set('Host', 'nao-existe-t3.localhost').send({});
      expect({ caminho, status: resposta.status }).toEqual({ caminho, status: 404 });
      expect(resposta.headers['content-type']).toContain('application/problem+json');
      expect(corpo(resposta)).toEqual(ENDERECO_NAO_ENCONTRADO);
    }
  });

  it('(b) empresa suspensa responde a mensagem do CA16 antes de tudo; reativada, a sessão volta sem perda', async () => {
    const cookie = parDoCookie(cookieDeSessao(await entrarFuncionario(x, CPF, SENHA_X).expect(200)));
    await apoio.situacaoDaEmpresa(x.id, 'suspensa');
    try {
      for (const pedido of [
        api().get('/api/contexto').set('Host', host(x)),
        api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookie),
        api().post('/api/sessao').set('Host', host(x)).send({ identificador: CPF, senha: SENHA_X }),
      ]) {
        const resposta = await pedido.expect(403);
        expect(corpo(resposta)).toEqual(EMPRESA_SUSPENSA);
      }
      // A outra empresa continua normal.
      await api().get('/api/contexto').set('Host', host(y)).expect(200);
    } finally {
      await apoio.situacaoDaEmpresa(x.id, 'ativa');
    }
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookie).expect(200, { perfil: 'funcionario' });
  });

  it('(c) trust proxy confia só no proxy local, e X-Forwarded-Host não troca a empresa', async () => {
    const confia = (app.getHttpAdapter().getInstance() as Express).get('trust proxy fn') as (ip: string, i: number) => boolean;
    expect(confia('127.0.0.1', 0)).toBe(true);
    expect(confia('::1', 0)).toBe(true);
    expect(confia('203.0.113.7', 0)).toBe(false);
    await api()
      .get('/api/contexto')
      .set('Host', host(x))
      .set('X-Forwarded-Host', host(y))
      .set('X-Forwarded-Proto', 'https')
      .expect(200, { subdominio: x.subdominio, nome: 'Empresa X (teste)', logoUrl: null });
  });
});

describe('entrar como funcionário (F-02)', () => {
  it('CPF com pontuação e senha certas abrem a sessão, com o cookie __Host- seguro', async () => {
    const resposta = await entrarFuncionario(x, '111.444.777-35', SENHA_X).expect(200);
    expect(corpo(resposta)).toEqual({ perfil: 'funcionario' });
    const cookie = cookieDeSessao(resposta) as string;
    expect(cookie).toMatch(/^__Host-sessao=[A-Za-z0-9_-]{43};/);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toMatch(/; SameSite=Lax/);
    expect(cookie).toMatch(/; Path=\//);
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it('a matrícula também serve de identificador', async () => {
    await entrarFuncionario(x, ' 1001 ', SENHA_X).expect(200, { perfil: 'funcionario' });
  });

  it('o e-mail cadastrado também serve, sem diferenciar maiúsculas', async () => {
    for (const email of [EMAIL, ' Ana.Teste@EXEMPLO.test ', EMAIL.toUpperCase()]) {
      const resposta = await entrarFuncionario(x, email, SENHA_X);
      expect({ email, status: resposta.status, corpo: corpo(resposta) }).toEqual({ email, status: 200, corpo: { perfil: 'funcionario' } });
      expect(cookieDeSessao(resposta)).toMatch(/^__Host-sessao=/);
    }
  });

  it('e-mail desconhecido, e-mail com senha errada e e-mail de conta sem e-mail dão a mesma resposta (CA5)', async () => {
    const respostas = await Promise.all([
      entrarFuncionario(x, 'ninguem@exemplo.test', SENHA_X),
      entrarFuncionario(x, EMAIL, 'senha-errada-123'),
      entrarFuncionario(x, 'caio@exemplo.test', SENHA_X),
    ]);
    for (const r of respostas) {
      expect(r.status).toBe(401);
      expect(corpo(r)).toEqual(CREDENCIAIS_INVALIDAS);
      expect(cookieDeSessao(r)).toBeUndefined();
    }
  });

  it('senha errada, conta inexistente e conta sem primeiro acesso dão a mesma resposta (CA5)', async () => {
    const respostas = await Promise.all([
      entrarFuncionario(x, CPF, 'senha-errada-123'),
      entrarFuncionario(x, '99988877766', SENHA_X),
      entrarFuncionario(x, '1003', SENHA_X),
    ]);
    for (const r of respostas) {
      expect(r.status).toBe(401);
      expect(corpo(r)).toEqual(CREDENCIAIS_INVALIDAS);
      expect(cookieDeSessao(r)).toBeUndefined();
    }
  });

  it('campos vazios dizem qual campo falta; corpo que não é JSON é recusado', async () => {
    const vazio = await api().post('/api/sessao').set('Host', host(x)).send({ identificador: ' ' }).expect(400);
    expect(corpo(vazio)).toMatchObject({
      type: 'about:blank',
      title: 'Requisição inválida',
      status: 400,
      campos: [
        { campo: 'identificador', mensagem: 'Informe seu CPF, sua matrícula ou seu e-mail.' },
        { campo: 'senha', mensagem: 'Informe sua senha.' },
      ],
    });
    await api()
      .post('/api/sessao')
      .set('Host', host(x))
      .type('form')
      .send(`identificador=${CPF}&senha=${SENHA_X}`)
      .expect(415);
  });
});

describe('CA8: funcionário desativado não entra', () => {
  it('com a senha certa recebe a mensagem de acesso desativado e nenhuma sessão', async () => {
    const resposta = await entrarFuncionario(x, '22233344405', SENHA_X).expect(403);
    expect(corpo(resposta)).toEqual(CONTA_DESATIVADA);
    expect(cookieDeSessao(resposta)).toBeUndefined();
  });

  it('com a senha errada recebe a mensagem única, sem revelar que a conta existe', async () => {
    const resposta = await entrarFuncionario(x, '22233344405', 'senha-errada-123').expect(401);
    expect(corpo(resposta)).toEqual(CREDENCIAIS_INVALIDAS);
  });

  it('desativado durante a sessão: a próxima requisição encerra a sessão', async () => {
    const id = await apoio.funcionario(x.id, { nome: 'Eva Teste', cpf: '44455566677', matricula: '1004', senha: SENHA_X });
    const cookie = parDoCookie(cookieDeSessao(await entrarFuncionario(x, '1004', SENHA_X).expect(200)));
    await apoio.situacaoDoFuncionario(x.id, id, 'desativado');

    const resposta = await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookie).expect(403);
    expect(corpo(resposta)).toEqual(CONTA_DESATIVADA);
    expect(cookieDeSessao(resposta)).toMatch(/^__Host-sessao=;/);
    await apoio.situacaoDoFuncionario(x.id, id, 'ativo');
    // A sessão foi apagada: reativar a conta não a ressuscita.
    expect(corpo(await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookie).expect(401))).toEqual(SESSAO_AUSENTE);
    expect(desativadoX).toBeTruthy();
  });
});

describe('CA15: o mesmo CPF em X e Y são contas independentes', () => {
  it('cada empresa aceita só a própria senha', async () => {
    await entrarFuncionario(x, CPF, SENHA_X).expect(200, { perfil: 'funcionario' });
    await entrarFuncionario(y, CPF, SENHA_Y).expect(200, { perfil: 'funcionario' });
    expect(corpo(await entrarFuncionario(x, CPF, SENHA_Y).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
    expect(corpo(await entrarFuncionario(y, CPF, SENHA_X).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
  });

  it('X tenta Y: o cookie de X não abre sessão no endereço de Y', async () => {
    const cookieX = parDoCookie(cookieDeSessao(await entrarFuncionario(x, CPF, SENHA_X).expect(200)));
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookieX).expect(200, { perfil: 'funcionario' });
    const emY = await api().get('/api/sessao').set('Host', host(y)).set('Cookie', cookieX).expect(401);
    expect(corpo(emY)).toEqual(SESSAO_AUSENTE);
    // Sair no endereço de Y com o cookie de X não encerra a sessão de X.
    await api().delete('/api/sessao').set('Host', host(y)).set('Cookie', cookieX).expect(204);
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookieX).expect(200);
  });

  it('X tenta Y com o mesmo e-mail: cada empresa aceita só a própria senha, e a sessão não cruza', async () => {
    expect(corpo(await entrarFuncionario(y, EMAIL, SENHA_X).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
    expect(corpo(await entrarFuncionario(x, EMAIL, SENHA_Y).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
    const cookieX = parDoCookie(cookieDeSessao(await entrarFuncionario(x, EMAIL.toUpperCase(), SENHA_X).expect(200)));
    await entrarFuncionario(y, EMAIL, SENHA_Y).expect(200, { perfil: 'funcionario' });
    expect(corpo(await api().get('/api/sessao').set('Host', host(y)).set('Cookie', cookieX).expect(401))).toEqual(SESSAO_AUSENTE);
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookieX).expect(200, { perfil: 'funcionario' });
  });

  it('trocar a senha em X não altera a de Y', async () => {
    const nova = 'frase-nova-de-x-1';
    await apoio.senhaDoFuncionario(x.id, funcionarioX, nova);
    try {
      expect(corpo(await entrarFuncionario(x, CPF, SENHA_X).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
      await entrarFuncionario(x, CPF, nova).expect(200);
      await entrarFuncionario(y, CPF, SENHA_Y).expect(200);
    } finally {
      await apoio.senhaDoFuncionario(x.id, funcionarioX, SENHA_X);
    }
  });
});

describe('entrar como RH (R-01)', () => {
  it('e-mail sem diferenciar maiúsculas abre a sessão de RH', async () => {
    await api()
      .post('/api/sessao/rh')
      .set('Host', host(x))
      .send({ email: ' RH@X.Exemplo.TEST ', senha: SENHA_X })
      .expect(200, { perfil: 'rh' });
  });

  it('senha errada e e-mail desconhecido dão a mesma resposta', async () => {
    for (const dados of [
      { email: 'rh@x.exemplo.test', senha: 'senha-errada-123' },
      { email: 'outro@x.exemplo.test', senha: SENHA_X },
    ]) {
      expect(corpo(await api().post('/api/sessao/rh').set('Host', host(x)).send(dados).expect(401))).toEqual(CREDENCIAIS_INVALIDAS);
    }
  });

  it('X tenta Y: o RH de X não existe no endereço de Y', async () => {
    const resposta = await api().post('/api/sessao/rh').set('Host', host(y)).send({ email: 'rh@x.exemplo.test', senha: SENHA_X }).expect(401);
    expect(corpo(resposta)).toEqual(CREDENCIAIS_INVALIDAS);
  });
});

describe('sessão (G-04)', () => {
  it('sem cookie, com cookie malformado ou vencido: sessão ausente', async () => {
    expect(corpo(await api().get('/api/sessao').set('Host', host(x)).expect(401))).toEqual(SESSAO_AUSENTE);
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', '__Host-sessao=abc').expect(401);

    const cookie = parDoCookie(cookieDeSessao(await entrarFuncionario(y, CPF, SENHA_Y).expect(200)));
    await apoio.vencerSessoes(y.id);
    expect(corpo(await api().get('/api/sessao').set('Host', host(y)).set('Cookie', cookie).expect(401))).toEqual(SESSAO_AUSENTE);
  });

  it('sair apaga a sessão e o cookie; o mesmo cookie não vale mais', async () => {
    const cookie = parDoCookie(cookieDeSessao(await entrarFuncionario(x, CPF, SENHA_X).expect(200)));
    const saida = await api().delete('/api/sessao').set('Host', host(x)).set('Cookie', cookie).expect(204);
    expect(cookieDeSessao(saida)).toMatch(/^__Host-sessao=;/);
    await api().get('/api/sessao').set('Host', host(x)).set('Cookie', cookie).expect(401);
  });

  it('entrar de novo no mesmo navegador encerra a sessão anterior', async () => {
    const antes = await apoio.contarSessoes(y.id);
    const primeiro = parDoCookie(cookieDeSessao(await entrarFuncionario(y, CPF, SENHA_Y).expect(200)));
    await api().post('/api/sessao').set('Host', host(y)).set('Cookie', primeiro).send({ identificador: CPF, senha: SENHA_Y }).expect(200);
    expect(await apoio.contarSessoes(y.id)).toBe(antes + 1);
    await api().get('/api/sessao').set('Host', host(y)).set('Cookie', primeiro).expect(401);
  });
});
