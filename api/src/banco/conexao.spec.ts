import { Logger } from '@nestjs/common';
import pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tratarErrosDoPool } from './conexao.js';

function erroDeConexao(): Error & { code: string } {
  return Object.assign(new Error('falha em db.interno.exemplo para o usuário app'), { code: '57P01' });
}

afterEach(() => vi.restoreAllMocks());

describe('tratarErrosDoPool', () => {
  it('sem o tratamento, o erro do pool seria lançado (é o que derrubaria o processo)', () => {
    const pool = new pg.Pool({ max: 1 });
    expect(() => pool.emit('error', erroDeConexao())).toThrow();
  });

  it('com o tratamento, o erro não é lançado e vira um log sem a mensagem original', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const pool = new pg.Pool({ max: 1 });
    tratarErrosDoPool(pool);

    expect(() => pool.emit('error', erroDeConexao())).not.toThrow();
    expect(log).toHaveBeenCalledTimes(1);
    const mensagem = String(log.mock.calls[0][0]);
    expect(mensagem).toContain('57P01');
    expect(mensagem).not.toMatch(/db\.interno|usuário app/);
  });

  it('sem código, registra o nome do erro', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const pool = new pg.Pool({ max: 1 });
    tratarErrosDoPool(pool);
    pool.emit('error', new TypeError('detalhe interno'));
    expect(String(log.mock.calls[0][0])).toContain('TypeError');
    expect(String(log.mock.calls[0][0])).not.toContain('detalhe interno');
  });
});
