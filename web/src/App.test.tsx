import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function respostaDaApi(status: number, corpo?: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(corpo ? JSON.stringify(corpo) : null, { status })));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('App', () => {
  it('mostra o carregamento e depois o subdomínio informado pela API', async () => {
    respostaDaApi(200, { subdominio: 'horizon' });
    render(<App />);
    expect(screen.getByRole('status').textContent).toBe('Carregando…');
    expect((await screen.findByTestId('subdominio')).textContent).toBe('horizon');
    expect(fetch).toHaveBeenCalledWith('/api/contexto', expect.anything());
  });

  it('mostra "Endereço não encontrado" quando a API responde 404', async () => {
    respostaDaApi(404, { type: 'about:blank', title: 'Endereço não encontrado', status: 404 });
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toBe('Endereço não encontrado.');
  });

  it('mostra erro genérico quando a API falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    respostaDaApi(500);
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar');
  });
});
