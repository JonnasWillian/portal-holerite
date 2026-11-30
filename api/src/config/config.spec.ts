import { describe, expect, it } from 'vitest';
import { carregarConfig, COOKIE_DE_SESSAO } from './config.js';

const base = {
  NODE_ENV: 'production',
  DOMINIO_BASE: 'portal.exemplo.com.br',
  DATABASE_URL_APP: 'postgres://app@banco/portal',
};

describe('carregarConfig', () => {
  it('aceita a configuração de produção completa', () => {
    expect(carregarConfig(base)).toEqual({
      ambiente: 'production',
      porta: 3000,
      dominioBase: 'portal.exemplo.com.br',
      databaseUrlApp: 'postgres://app@banco/portal',
      proxyConfiavel: 'loopback',
    });
  });

  it.each([
    ['10.0.0.0/8, loopback', '10.0.0.0/8, loopback'],
    ['1', 1],
  ])('PROXY_CONFIAVEL=%s vira trust proxy %j', (valor, esperado) => {
    expect(carregarConfig({ ...base, PROXY_CONFIAVEL: valor }).proxyConfiavel).toEqual(esperado);
  });

  it.each([
    'localhost',
    'LOCALHOST',
    'app.localhost',
    '127.0.0.1',
    // DEF-001
    'localhost.',
    'app.localhost.',
    '::1',
    '[::1]',
    '0:0:0:0:0:0:0:1',
  ])(
    'recusa domínio local em produção (%s)',
    (dominio) => {
      expect(() => carregarConfig({ ...base, DOMINIO_BASE: dominio })).toThrow(
        'DOMINIO_BASE local não é permitido em produção',
      );
    },
  );

  it('aceita localhost em desenvolvimento e em teste', () => {
    expect(carregarConfig({ ...base, NODE_ENV: 'development', DOMINIO_BASE: 'localhost' }).dominioBase).toBe(
      'localhost',
    );
    expect(carregarConfig({ ...base, NODE_ENV: 'test', DOMINIO_BASE: 'localhost' }).ambiente).toBe('test');
  });

  it.each(['NODE_ENV', 'DOMINIO_BASE', 'DATABASE_URL_APP'])('exige %s', (nome) => {
    expect(() => carregarConfig({ ...base, [nome]: undefined })).toThrow(nome);
  });

  it('recusa NODE_ENV desconhecido', () => {
    expect(() => carregarConfig({ ...base, NODE_ENV: 'prod' })).toThrow('NODE_ENV inválido');
  });

  it('recusa porta inválida', () => {
    expect(() => carregarConfig({ ...base, PORTA: 'abc' })).toThrow('PORTA inválida');
  });
});

describe('COOKIE_DE_SESSAO', () => {
  it('é o cookie seguro exigido pelo ADR-008: __Host-, Secure, HttpOnly, Path=/ e sem Domain', () => {
    expect(COOKIE_DE_SESSAO.nome.startsWith('__Host-')).toBe(true);
    expect(COOKIE_DE_SESSAO.opcoes).toEqual({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
    expect(COOKIE_DE_SESSAO.opcoes).not.toHaveProperty('domain');
  });
});
