import { afterEach, describe, expect, it, vi } from 'vitest';
import { entrar, ErroDaApi, haSessao, listarHolerites } from './api';
import { problema, simularApi } from './teste-apoio';

const P = 'urn:portal-holerite:problema:';

async function falhaDe(promessa: Promise<unknown>) {
  try {
    await promessa;
  } catch (erro) {
    return erro instanceof ErroDaApi ? erro.falha : erro;
  }
  return 'sem erro';
}

afterEach(() => vi.unstubAllGlobals());

describe('cliente da API', () => {
  it.each([
    [problema(401, `${P}credenciais-invalidas`), 'credenciais-invalidas'],
    [problema(429, `${P}credenciais-invalidas`), 'credenciais-invalidas'],
    [problema(403, `${P}acesso-desativado`), 'acesso-desativado'],
    [problema(403, `${P}empresa-suspensa`), 'empresa-suspensa'],
    [problema(500), 'inesperado'],
    [{ status: 502 }, 'inesperado'],
    ['falha-de-rede' as const, 'sem-conexao'],
  ])('entrar: %j → %s', async (rota, esperado) => {
    simularApi({ 'POST /api/sessao': rota });
    expect(await falhaDe(entrar('1001', 'x'))).toBe(esperado);
  });

  it('entrar envia JSON com identificador e senha', async () => {
    const fetchFalso = simularApi({ 'POST /api/sessao': { status: 200, corpo: { perfil: 'funcionario' } } });
    await entrar('111.444.777-35', 'segredo');
    const [, init] = fetchFalso.mock.calls[0];
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init?.body))).toEqual({ identificador: '111.444.777-35', senha: 'segredo' });
  });

  it('haSessao: 401 é "sem sessão", não erro', async () => {
    simularApi({ 'GET /api/sessao': problema(401, `${P}sem-sessao`) });
    expect(await haSessao()).toBe(false);
  });

  it('lista: 401 sem tipo de credencial é "sem sessão" (G-04); 404 é "não encontrado"', async () => {
    simularApi({ 'GET /api/holerites': problema(401, `${P}sem-sessao`) });
    expect(await falhaDe(listarHolerites())).toBe('sem-sessao');
    simularApi({ 'GET /api/holerites': problema(404) });
    expect(await falhaDe(listarHolerites())).toBe('nao-encontrado');
  });
});
