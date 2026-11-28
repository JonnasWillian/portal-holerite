import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule, configurarHttp } from './app.module.js';
import type { Config } from './config/config.js';

async function criarApp(databaseUrlApp: string): Promise<INestApplication> {
  const config: Config = { ambiente: 'test', porta: 0, dominioBase: 'localhost', databaseUrlApp };
  const modulo = await Test.createTestingModule({ imports: [AppModule.com(config)] }).compile();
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
      expect(JSON.parse(resposta.text)).toEqual({ type: 'about:blank', title: 'Endereço não encontrado', status: 404 });
    },
  );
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
