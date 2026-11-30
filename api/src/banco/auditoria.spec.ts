import { describe, expect, it } from 'vitest';
import {
  type NovaAcaoDoAdministrador,
  type NovoRegistroDeAcesso,
  RegistroDeAuditoriaInvalidoError,
  validarAcaoDoAdministrador,
  validarRegistroDeAcesso,
} from './auditoria.js';
import type { Trx } from './com-empresa.js';

const ID = '3f2b8a8e-6d1c-4c3e-9a1b-2f6e5d4c3b2a';
const registro: NovoRegistroDeAcesso = {
  evento: 'sessao.entrada',
  resultado: 'sucesso',
  ator: { tipo: 'funcionario', id: ID },
  alvo: { tipo: 'documento', id: ID },
  ip: '203.0.113.7',
};
const acao: NovaAcaoDoAdministrador = {
  acao: 'empresa.suspender',
  resultado: 'sucesso',
  operador: 'operador-de-teste',
  simulacao: true,
  empresaId: ID,
};

describe('validarRegistroDeAcesso', () => {
  it('aceita um registro completo e os mínimos de cada tipo de ator', () => {
    expect(() => validarRegistroDeAcesso(registro)).not.toThrow();
    expect(() =>
      validarRegistroDeAcesso({ evento: 'sessao.entrada', resultado: 'falha', ator: { tipo: 'anonimo' } }),
    ).not.toThrow();
    expect(() =>
      validarRegistroDeAcesso({ evento: 'empresa.suspensa', resultado: 'sucesso', ator: { tipo: 'administrador' } }),
    ).not.toThrow();
  });

  it.each<[string, Partial<NovoRegistroDeAcesso>]>([
    ['evento sem ponto', { evento: 'entrada' }],
    ['evento com maiúscula', { evento: 'Sessao.entrada' }],
    ['evento com texto livre', { evento: 'sessao.entrada 111.444.777-35' }],
    ['resultado desconhecido', { resultado: 'ok' as never }],
    ['tipo de ator desconhecido', { ator: { tipo: 'gestor' as never } }],
    ['funcionário sem id', { ator: { tipo: 'funcionario' } }],
    ['rh sem id', { ator: { tipo: 'rh', id: null } }],
    ['id de ator que não é uuid', { ator: { tipo: 'rh', id: '123' } }],
    ['alvo sem tipo válido', { alvo: { tipo: 'Documento', id: ID } }],
    ['alvo com id que não é uuid', { alvo: { tipo: 'documento', id: 'abc' } }],
  ])('recusa %s antes de tocar no banco', (_caso, mudanca) => {
    expect(() => validarRegistroDeAcesso({ ...registro, ...mudanca })).toThrow(RegistroDeAuditoriaInvalidoError);
  });
});

describe('validarAcaoDoAdministrador', () => {
  it('aceita uma ação completa e sem empresa', () => {
    expect(() => validarAcaoDoAdministrador(acao)).not.toThrow();
    expect(() => validarAcaoDoAdministrador({ ...acao, empresaId: null })).not.toThrow();
  });

  it.each<[string, Partial<NovaAcaoDoAdministrador>]>([
    ['ação sem ponto', { acao: 'suspender' }],
    ['operador vazio', { operador: '  ' }],
    ['operador longo demais', { operador: 'x'.repeat(101) }],
    ['simulação ausente', { simulacao: undefined as never }],
    ['empresa que não é uuid', { empresaId: 'horizon' }],
  ])('recusa %s', (_caso, mudanca) => {
    expect(() => validarAcaoDoAdministrador({ ...acao, ...mudanca })).toThrow(RegistroDeAuditoriaInvalidoError);
  });
});

describe('Trx', () => {
  it('não enxerga auditoria_administrador, que é só do admin_plataforma (conferido pelo tsc)', () => {
    const consultaProibida = (trx: Trx) =>
      // @ts-expect-error auditoria_administrador é tabela da plataforma, fora do Trx.
      trx.selectFrom('auditoria_administrador').selectAll();
    const consultaPermitida = (trx: Trx) => trx.selectFrom('registro_acesso').select(['id', 'evento']);
    expect([typeof consultaProibida, typeof consultaPermitida]).toEqual(['function', 'function']);
  });
});
