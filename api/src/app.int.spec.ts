import 'reflect-metadata';
import { Controller, Get, type INestApplication, Module, Post, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule, configurarHttp } from './app.module.js';
import { type ApoioDeContas, criarApoioDeContas, type EmpresaDeTeste } from './banco/contas.apoio.js';
import type { Config } from './config/config.js';

const ENDERECO_NAO_ENCONTRADO = { type: 'about:blank', title: 'Endereço não encontrado', status: 404 };
const EMPRESA_SUSPENSA = {
  type: 'urn:portal-holerite:problema:empresa-suspensa',
  title: 'Acesso suspenso.',
  status: 403,
  detail: 'Procure o RH da sua empresa.',
};

// Empresas fictícias criadas para estes testes e apagadas no fim.
let apoio: ApoioDeContas;
let horizon: EmpresaDeTeste;
let demo: EmpresaDeTeste;
let suspensa: EmpresaDeTeste;

beforeAll(async () => {
  apoio = criarApoioDeContas();
  horizon = await apoio.empresa('horizon', 'Horizon (teste)');
  demo = await apoio.empresa('demo', 'Demo (teste)');
  suspensa = await apoio.empresa('suspensa', 'Suspensa (teste)');
  await apoio.situacaoDaEmpresa(suspensa.id, 'suspensa');
});
afterAll(() => apoio.fechar());

/** Controller novo declarado sem "api/": precisa cair sob /api e exigir subdomínio mesmo assim. */
@Controller('rota-nova')
class RotaNovaDeTesteController {
  @Get(':id')
  obter() {
    return { ok: true };
  }

  @Post()
  criar() {
    return { ok: true };
  }
}

@Module({ controllers: [RotaNovaDeTesteController] })
class ModuloDeTeste {}

async function criarApp(databaseUrlApp: string, extras: Type[] = []): Promise<INestApplication> {
  const config: Config = { ambiente: 'test', porta: 0, dominioBase: 'localhost', databaseUrlApp, proxyConfiavel: 'loopback' };
  const modulo = await Test.createTestingModule({ imports: [AppModule.com(config), ...extras] }).compile();
  const app = modulo.createNestApplication({ logger: false });
  configurarHttp(app, config);
  await app.init();
  return app;
}

describe('API (PostgreSQL real)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await criarApp(process.env.DATABASE_URL_APP as string);
  });
  afterAll(() => app.close());

  it('GET /health responde ok com o banco no ar, sem exigir subdomínio', async () => {
    await request(app.getHttpServer()).get('/health').set('Host', 'localhost').expect(200, { status: 'ok' });
  });

  it('GET /api/contexto em duas empresas devolve o subdomínio e o nome de cada uma', async () => {
    for (const [empresa, nome] of [
      [horizon, 'Horizon (teste)'],
      [demo, 'Demo (teste)'],
    ] as const) {
      await request(app.getHttpServer())
        .get('/api/contexto')
        .set('Host', `${empresa.subdominio}.localhost:5173`)
        .expect(200, { subdominio: empresa.subdominio, nome, logoUrl: null });
    }
  });

  it.each(['localhost:5173', 'www.localhost', 'horizon.outro.com.br'])(
    'GET /api/contexto em %s responde 404 genérico',
    async (host) => {
      const resposta = await request(app.getHttpServer()).get('/api/contexto').set('Host', host).expect(404);
      expect(resposta.headers['content-type']).toContain('application/problem+json');
      expect(JSON.parse(resposta.text)).toEqual(ENDERECO_NAO_ENCONTRADO);
    },
  );

  it('não envia o cabeçalho X-Powered-By', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/contexto').set('Host', `${horizon.subdominio}.localhost`);
    expect(resposta.headers['x-powered-by']).toBeUndefined();
  });
});

interface Rota {
  caminho: string;
  metodos: string[];
}

/** Lê as rotas que o Nest registrou no Express (não uma lista mantida à mão). */
function rotasRegistradas(app: INestApplication): Rota[] {
  type Camada = { route?: { path: string; methods: Record<string, boolean> } };
  // Formato interno do roteador do Express 5 (pacote router); os tipos públicos não o descrevem.
  const express = app.getHttpAdapter().getInstance() as unknown as { router: { stack: Camada[] } };
  return express.router.stack.flatMap((camada) =>
    camada.route ? [{ caminho: camada.route.path, metodos: Object.keys(camada.route.methods) }] : [],
  );
}

describe('todas as rotas registradas (PostgreSQL real)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await criarApp(process.env.DATABASE_URL_APP as string, [ModuloDeTeste]);
  });
  afterAll(() => app.close());

  it('só /health fica fora de /api; o controller novo sem prefixo próprio cai sob /api', () => {
    const caminhos = rotasRegistradas(app).map((r) => r.caminho);
    expect([...new Set(caminhos.filter((c) => !c.startsWith('/api/')))]).toEqual(['/health']);
    expect(caminhos).toEqual(expect.arrayContaining(['/api/contexto', '/api/rota-nova/:id', '/api/rota-nova']));
  });

  it('toda rota menos /health responde o 404 genérico sem subdomínio de empresa', async () => {
    const rotas = rotasRegistradas(app).filter((r) => r.caminho !== '/health');
    expect(rotas.length).toBeGreaterThanOrEqual(3);
    const servidor = request(app.getHttpServer());
    const pedir = { get: servidor.get, post: servidor.post, put: servidor.put, patch: servidor.patch, delete: servidor.delete };
    for (const { caminho, metodos } of rotas) {
      const url = caminho.replace(/:[^/]+/g, 'qualquer');
      for (const metodo of metodos) {
        expect(Object.keys(pedir), `método ${metodo} sem cobertura no teste`).toContain(metodo);
        // Sem subdomínio, nome reservado, outro domínio e empresa que não existe: o mesmo 404 (G-02).
        for (const host of ['localhost:5173', 'www.localhost', 'horizon.outro.com.br', 'nao-existe-t3.localhost']) {
          const resposta = await pedir[metodo as keyof typeof pedir].call(servidor, url).set('Host', host);
          expect({ metodo, url, host, status: resposta.status }).toEqual({ metodo, url, host, status: 404 });
          expect(JSON.parse(resposta.text)).toEqual(ENDERECO_NAO_ENCONTRADO);
        }
        // Empresa suspensa: a mensagem do CA16 em toda rota, antes de qualquer outra coisa.
        const suspensaResposta = await pedir[metodo as keyof typeof pedir]
          .call(servidor, url)
          .set('Host', `${suspensa.subdominio}.localhost`);
        expect({ metodo, url, status: suspensaResposta.status }).toEqual({ metodo, url, status: 403 });
        expect(JSON.parse(suspensaResposta.text)).toEqual(EMPRESA_SUSPENSA);
      }
    }
  });

  it('a mesma rota nova responde com subdomínio de empresa', async () => {
    await request(app.getHttpServer())
      .get('/api/rota-nova/1')
      .set('Host', `${horizon.subdominio}.localhost`)
      .expect(200, { ok: true });
  });
});

describe('API sem banco', () => {
  it('GET /health responde 503', async () => {
    const app = await criarApp('postgres://ninguem:x@127.0.0.1:1/nenhum');
    try {
      await request(app.getHttpServer()).get('/health').expect(503);
    } finally {
      await app.close();
    }
  });
});
