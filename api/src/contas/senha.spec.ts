import { describe, expect, it } from 'vitest';
import { conferirSenha, gerarHashDeSenha, SENHA_MAXIMA, SENHA_MINIMA, SenhaForaDaRegraError } from './senha.js';

describe('senha (Argon2id)', () => {
  it('gera hash PHC Argon2id com sal próprio e confere só a senha certa', async () => {
    const [a, b] = await Promise.all([gerarHashDeSenha('uma frase longa'), gerarHashDeSenha('uma frase longa')]);
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
    expect(a).not.toBe(b);
    expect(await conferirSenha('uma frase longa', a)).toBe(true);
    expect(await conferirSenha('uma frase longA', a)).toBe(false);
  });

  it('o mínimo e o máximo vêm de um único ponto (mínimo 8 até o P.O. decidir)', async () => {
    expect(SENHA_MINIMA).toBe(8);
    await expect(gerarHashDeSenha('x'.repeat(SENHA_MINIMA - 1))).rejects.toBeInstanceOf(SenhaForaDaRegraError);
    await expect(gerarHashDeSenha('x'.repeat(SENHA_MAXIMA + 1))).rejects.toBeInstanceOf(SenhaForaDaRegraError);
    await expect(gerarHashDeSenha('x'.repeat(SENHA_MAXIMA))).resolves.toMatch(/^\$argon2id\$/);
  });

  it('sem hash (conta inexistente ou sem primeiro acesso) devolve false, depois de rodar o Argon2', async () => {
    expect(await conferirSenha('qualquer senha', null)).toBe(false);
    expect(await conferirSenha('qualquer senha', 'nao-e-um-hash')).toBe(false);
  });
});
