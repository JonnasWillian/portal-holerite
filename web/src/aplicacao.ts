import { createContext, useContext, useEffect, useState } from 'react';
import type { Contexto, Falha } from './api';

/** Estado compartilhado pelas telas: empresa do endereço, sessão e navegação. */
export interface Aplicacao {
  empresa: Contexto;
  comSessao: boolean;
  navegar: (caminho: string) => void;
  aoEntrar: () => void;
  aoSair: () => void;
  /** Sessão encerrada (G-04), conta desativada (CA8) ou empresa suspensa (G-01). */
  aoFalhaGeral: (falha: Falha) => void;
}

export const ContextoDaAplicacao = createContext<Aplicacao | null>(null);

export function useAplicacao(): Aplicacao {
  const aplicacao = useContext(ContextoDaAplicacao);
  if (!aplicacao) throw new Error('useAplicacao fora do ContextoDaAplicacao');
  return aplicacao;
}

/** Título da janela (design 6.0). */
export function useTituloDaJanela(titulo: string): void {
  useEffect(() => {
    document.title = titulo;
  }, [titulo]);
}

/** true só depois de `atrasoMs` com `ativo` ligado: evita piscar o carregamento (design 5.4). */
export function useAtraso(ativo: boolean, atrasoMs = 300): boolean {
  const [passou, setPassou] = useState(false);
  useEffect(() => {
    if (!ativo) return;
    const temporizador = setTimeout(() => setPassou(true), atrasoMs);
    return () => {
      clearTimeout(temporizador);
      setPassou(false);
    };
  }, [ativo, atrasoMs]);
  return ativo && passou;
}
