import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { problema, simularApi } from './teste-apoio';

const P = 'urn:portal-holerite:problema:';
const HORIZON = { status: 200, corpo: { subdominio: 'horizon', nome: 'Horizon', logoUrl: null } };

beforeEach(() => window.history.replaceState(null, '', '/'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('App: empresa pelo endereço e rotas', () => {
  it('sem sessão, "/" mostra F-02 em /entrar, com o nome da empresa e sem logo', async () => {
    simularApi({ 'GET /api/contexto': HORIZON, 'GET /api/sessao': problema(401, `${P}sem-sessao`) });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/entrar'));
    expect(screen.getAllByText('Horizon')[0].className).toBe('logo__nome');
  });

  it('com sessão, "/entrar" mostra F-10 em "/"; o logo vira link para o início', async () => {
    window.history.replaceState(null, '', '/entrar');
    simularApi({
      'GET /api/contexto': { status: 200, corpo: { subdominio: 'horizon', nome: 'Horizon', logoUrl: '/logo.svg' } },
      'GET /api/sessao': { status: 200, corpo: { perfil: 'funcionario' } },
      'GET /api/holerites': { status: 200, corpo: { itens: [] } },
    });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Meus holerites' })).toBeTruthy();
    // O endereço passa de /entrar para / num useEffect, que pode rodar depois de a tela aparecer.
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.getByRole('link', { name: 'Horizon' }).querySelector('img')?.getAttribute('alt')).toBe('Horizon');
    expect(screen.getByRole('button', { name: 'Sair' })).toBeTruthy();
  });

  it('logo que não carrega cai para o nome em texto', async () => {
    simularApi({
      'GET /api/contexto': { status: 200, corpo: { subdominio: 'horizon', nome: 'Horizon', logoUrl: '/quebrado.svg' } },
      'GET /api/sessao': problema(401, `${P}sem-sessao`),
    });
    render(<App />);
    const imagem = await screen.findByRole('img', { name: 'Horizon' });
    fireEvent.error(imagem);
    expect(screen.queryByRole('img', { name: 'Horizon' })).toBeNull();
    expect(screen.getAllByText('Horizon')[0].className).toBe('logo__nome');
  });

  it('rota desconhecida mostra G-03', async () => {
    window.history.replaceState(null, '', '/nao-existe');
    simularApi({ 'GET /api/contexto': HORIZON, 'GET /api/sessao': problema(401, `${P}sem-sessao`) });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir para o início' }).getAttribute('href')).toBe('/entrar');
    await waitFor(() => expect(document.title).toBe('Página não encontrada – Horizon'));
  });

  it('empresa suspensa: G-01, sem logo nem links (CA16)', async () => {
    simularApi({ 'GET /api/contexto': problema(403, `${P}empresa-suspensa`) });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Acesso suspenso.' })).toBeTruthy();
    expect(screen.getByText('Procure o RH da sua empresa.')).toBeTruthy();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    await waitFor(() => expect(document.title).toBe('Acesso suspenso'));
  });

  it('endereço que não é de empresa: G-02', async () => {
    simularApi({ 'GET /api/contexto': { status: 404, corpo: { type: 'about:blank', title: 'Endereço não encontrado', status: 404 } } });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Endereço não encontrado' })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('Endereço não encontrado'));
  });

  it('falha ao carregar: G-06 em tela inteira, com "Recarregar a página"', async () => {
    simularApi({ 'GET /api/contexto': 'falha-de-rede' });
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Algo deu errado do nosso lado.' })).toBeTruthy();
    expect(screen.getByText('Tente de novo em alguns minutos.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recarregar a página' })).toBeTruthy();
  });

  it('sessão que termina durante o uso volta a F-02 com o aviso de G-04', async () => {
    simularApi({
      'GET /api/contexto': HORIZON,
      'GET /api/sessao': { status: 200, corpo: { perfil: 'funcionario' } },
      'GET /api/holerites': problema(401, `${P}sem-sessao`),
    });
    render(<App />);
    expect(await screen.findByText('Sua sessão terminou. Entre de novo para continuar.')).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/entrar'));
    // O foco vai para o H1 num useEffect, que pode rodar depois de o texto aparecer.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Entrar'));
  });

  it('Sair encerra a sessão e mostra "Você saiu da sua conta."', async () => {
    const fetchFalso = simularApi({
      'GET /api/contexto': HORIZON,
      'GET /api/sessao': { status: 200, corpo: { perfil: 'funcionario' } },
      'GET /api/holerites': { status: 200, corpo: { itens: [] } },
      'DELETE /api/sessao': { status: 204 },
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));
    expect(await screen.findByText('Você saiu da sua conta.')).toBeTruthy();
    expect(fetchFalso).toHaveBeenCalledWith('/api/sessao', expect.objectContaining({ method: 'DELETE' }));
    await waitFor(() => expect(window.location.pathname).toBe('/entrar'));
  });
});
