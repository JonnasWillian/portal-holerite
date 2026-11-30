import 'reflect-metadata';
import { Controller, Get, type INestApplication, Module, Post, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule, configurarHttp } from './app.module.js';
import type { Config } from './config/config.js';

const ENDERECO_NAO_ENCONTRADO = { type: 'about:blank', title: 'Endereço não encontrado', status: 404 };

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
  const config: Config = { ambiente: 'test', porta: 0, dominioBase: 'localhost', databaseUrlApp };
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

  it.each(['horizon', 'demo'])('GET /api/contexto em %s.localhost devolve o subdomínio', async (sub) => {
    await request(app.getHttpServer())
      .get('/api/contexto')
      .set('Host', `${sub}.localhost:5173`)
      .expect(200, { subdominio: sub });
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
    const resposta = await request(app.getHttpServer()).get('/api/contexto').set('Host', 'horizon.localhost');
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
        for (const host of ['localhost:5173', 'www.localhost', 'horizon.outro.com.br']) {
          const resposta = await pedir[metodo as keyof typeof pedir].call(servidor, url).set('Host', host);
          expect({ metodo, url, host, status: resposta.status }).toEqual({ metodo, url, host, status: 404 });
          expect(JSON.parse(resposta.text)).toEqual(ENDERECO_NAO_ENCONTRADO);
        }
      }
    }
  });

  it('a mesma rota nova responde com subdomínio de empresa', async () => {
    await request(app.getHttpServer()).get('/api/rota-nova/1').set('Host', 'horizon.localhost').expect(200, { ok: true });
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
