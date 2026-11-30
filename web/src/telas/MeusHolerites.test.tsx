import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aplicacaoFalsa, problema, renderizarCom, simularApi } from '../teste-apoio';
import { MeusHolerites } from './MeusHolerites';

const P = 'urn:portal-holerite:problema:';
const ITENS = [
  { id: 'a', competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' },
  { id: 'b', competencia: '2026-10', tipo: 'adiantamento', tipoRotulo: 'Adiantamento' },
  { id: 'c', competencia: '2025-12', tipo: 'decimo-terceiro-2', tipoRotulo: '13º salário – 2ª parcela' },
];
const LISTA = 'GET /api/holerites';

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:falso'), revokeObjectURL: vi.fn() }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('F-10 Meus holerites', () => {
  it('lista por ano, na ordem da API, com nomes acessíveis completos (CA2)', async () => {
    simularApi({ [LISTA]: { status: 200, corpo: { itens: ITENS } } });
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    expect(await screen.findByRole('heading', { level: 2, name: '2026' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['2026', '2025']);
    const listas = screen.getAllByRole('list');
    expect(within(listas[0]).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Abrir holerite de Novembro de 2026, Mensal (abre em nova aba)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Baixar holerite de Dezembro de 2025, 13º salário – 2ª parcela' })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('Meus holerites – Horizon'));
  });

  it('vazio (CA9): "Nenhum holerite disponível ainda"', async () => {
    simularApi({ [LISTA]: { status: 200, corpo: { itens: [] } } });
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    expect(await screen.findByText('Nenhum holerite disponível ainda')).toBeTruthy();
    expect(screen.getByText('Quando o RH publicar seu holerite, ele aparece aqui.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('carregando: esqueleto e anúncio só depois de 300 ms', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    expect(screen.queryByText('Carregando seus holerites…')).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByText('Carregando seus holerites…').getAttribute('role')).toBe('status');
  });

  it('erro na lista: aviso e "Tentar de novo" carrega de novo', async () => {
    let falhar = true;
    simularApi({ [LISTA]: () => (falhar ? problema(500) : { status: 200, corpo: { itens: ITENS } }) });
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível carregar seus holerites. Confira sua conexão e tente de novo.',
    );
    falhar = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { level: 2, name: '2026' })).toBeTruthy();
  });

  it.each([
    [problema(401, `${P}sem-sessao`), 'sem-sessao'],
    [problema(403, `${P}acesso-desativado`), 'acesso-desativado'],
    [problema(403, `${P}empresa-suspensa`), 'empresa-suspensa'],
  ])('falha geral na lista (%j) vai para o App', async (rota, falha) => {
    simularApi({ [LISTA]: rota });
    const aplicacao = aplicacaoFalsa({ comSessao: true });
    renderizarCom(aplicacao, <MeusHolerites />);
    await waitFor(() => expect(aplicacao.aoFalhaGeral).toHaveBeenCalledWith(falha));
  });

  it('Abrir: abre a aba no toque e carrega nela o PDF (CA3)', async () => {
    const janela = { location: { href: '' }, closed: false, opener: {}, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    simularApi({
      [LISTA]: { status: 200, corpo: { itens: ITENS } },
      'GET /api/holerites/a/pdf': { status: 200, corpo: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) },
    });
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    fireEvent.click(await screen.findByRole('button', { name: /^Abrir holerite de Novembro de 2026/ }));
    expect(window.open).toHaveBeenCalledWith('', '_blank');
    expect(janela.opener).toBeNull();
    await waitFor(() => expect(janela.location.href).toBe('blob:falso'));
  });

  it('Abrir com erro: fecha a aba e mostra o aviso dentro do cartão', async () => {
    const janela = { location: { href: '' }, closed: false, opener: null, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    simularApi({ [LISTA]: { status: 200, corpo: { itens: ITENS } }, 'GET /api/holerites/a/pdf': problema(404) });
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    fireEvent.click(await screen.findByRole('button', { name: /^Abrir holerite de Novembro de 2026/ }));
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toBe('Não foi possível abrir este holerite. Tente de novo em instantes.');
    expect(aviso.closest('li')?.textContent).toContain('Novembro de 2026');
    expect(janela.close).toHaveBeenCalled();
  });

  it('Baixar: mostra "Baixando…" e salva com o nome da API', async () => {
    const cliques: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      cliques.push(this.download);
    });
    let responder: (r: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/holerites'
          ? Promise.resolve(new Response(JSON.stringify({ itens: ITENS }), { status: 200 }))
          : new Promise<Response>((r) => (responder = r)),
      ),
    );
    renderizarCom(aplicacaoFalsa({ comSessao: true }), <MeusHolerites />);
    fireEvent.click(await screen.findByRole('button', { name: /^Baixar holerite de Novembro de 2026/ }));
    expect(screen.getByRole('button', { name: /^Baixando… holerite de Novembro de 2026/ }).getAttribute('aria-busy')).toBe('true');
    responder(
      new Response(new Blob(['%PDF']), {
        status: 200,
        headers: { 'Content-Disposition': 'attachment; filename="holerite-2026-11-mensal.pdf"' },
      }),
    );
    await waitFor(() => expect(cliques).toEqual(['holerite-2026-11-mensal.pdf']));
  });
});
