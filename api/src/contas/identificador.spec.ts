import { describe, expect, it } from 'vitest';
import { normalizarEmail, normalizarIdentificador } from './identificador.js';

describe('normalizarIdentificador', () => {
  it.each([
    ['111.444.777-35', { email: null, cpf: '11144477735', matricula: '111.444.777-35' }],
    [' 11144477735 ', { email: null, cpf: '11144477735', matricula: '11144477735' }],
    ['1001', { email: null, cpf: null, matricula: '1001' }],
    ['MAT-77', { email: null, cpf: null, matricula: 'MAT-77' }],
    // Com @ é e-mail e só e-mail: nunca CPF nem matrícula. Sem diferenciar maiúsculas.
    [' Ana.Teste@Exemplo.TEST ', { email: 'ana.teste@exemplo.test', cpf: null, matricula: null }],
  ])('%j → %j', (texto, esperado) => {
    expect(normalizarIdentificador(texto)).toEqual(esperado);
  });

  it.each(['', '   ', 'x'.repeat(41), 'sem@', '@exemplo.test', 'a b@c.d', `${'a'.repeat(251)}@x.y`])('recusa %j', (texto) => {
    expect(normalizarIdentificador(texto)).toBeNull();
  });
});

describe('normalizarEmail', () => {
  it('apara e põe em minúsculas', () => {
    expect(normalizarEmail('  RH@Empresa.Exemplo ')).toBe('rh@empresa.exemplo');
  });

  it.each(['', 'sem-arroba', 'a b@c.d', '@x', `${'a'.repeat(251)}@x.y`])('recusa %j', (texto) => {
    expect(normalizarEmail(texto)).toBeNull();
  });
});
