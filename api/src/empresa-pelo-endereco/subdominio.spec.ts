import { describe, expect, it } from 'vitest';
import { subdominioDoHost } from './subdominio.js';

describe('subdominioDoHost', () => {
  it.each([
    ['horizon.localhost:5173', 'localhost', 'horizon'],
    ['demo.localhost', 'localhost', 'demo'],
    ['HORIZON.Portal.Exemplo.com.br', 'portal.exemplo.com.br', 'horizon'],
    ['empresa-2.portal.exemplo.com.br:443', 'portal.exemplo.com.br', 'empresa-2'],
  ])('%s em %s → %s', (host, dominio, esperado) => {
    expect(subdominioDoHost(host, dominio)).toBe(esperado);
  });

  it.each([
    [undefined, 'sem Host'],
    ['', 'Host vazio'],
    ['localhost:5173', 'domínio base sem subdomínio'],
    ['horizon.outro.com', 'outro domínio'],
    ['horizonlocalhost', 'sufixo sem ponto'],
    ['a.b.localhost', 'mais de um nível'],
    ['www.localhost', 'reservado'],
    ['admin.localhost', 'reservado'],
    ['-x.localhost', 'rótulo inválido'],
    ['x_y.localhost', 'rótulo inválido'],
    ['[::1]:3000', 'IP'],
  ])('%s → null (%s)', (host: string | undefined, _motivo: string) => {
    expect(subdominioDoHost(host, 'localhost')).toBeNull();
  });
});
