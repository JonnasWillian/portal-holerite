import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { ContextoDaAplicacao, type Aplicacao } from './aplicacao';

type Rota = { status: number; corpo?: unknown; cabecalhos?: Record<string, string> } | 'falha-de-rede';

/** Simula o fetch por "MÉTODO caminho"; o que não estiver na tabela responde 500. */
export function simularApi(rotas: Record<string, Rota | (() => Rota)>) {
  const fetchFalso = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const chave = `${init?.method ?? 'GET'} ${String(entrada)}`;
    const definida = rotas[chave];
    const rota = typeof definida === 'function' ? definida() : (definida ?? { status: 500 });
    if (rota === 'falha-de-rede') throw new TypeError('Failed to fetch');
    const corpo =
      rota.corpo instanceof Blob ? rota.corpo : rota.corpo === undefined ? null : JSON.stringify(rota.corpo);
    return new Response(corpo, { status: rota.status, headers: rota.cabecalhos });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

export const problema = (status: number, type = 'about:blank') => ({ status, corpo: { type, title: 'x', status } });

export function aplicacaoFalsa(parcial: Partial<Aplicacao> = {}): Aplicacao {
  return {
    empresa: { subdominio: 'horizon', nome: 'Horizon', logoUrl: null },
    comSessao: false,
    navegar: vi.fn(),
    aoEntrar: vi.fn(),
    aoSair: vi.fn(),
    aoFalhaGeral: vi.fn(),
    ...parcial,
  };
}

export function renderizarCom(aplicacao: Aplicacao, elemento: ReactNode) {
  return render(<ContextoDaAplicacao.Provider value={aplicacao}>{elemento}</ContextoDaAplicacao.Provider>);
}
