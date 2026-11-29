import { useCallback, useEffect, useMemo, useState } from 'react';
import { ContextoDaAplicacao, useAtraso, type Aplicacao } from './aplicacao';
import { ErroDaApi, haSessao, obterContexto, type Contexto, type Falha } from './api';
import { Entrar, type AvisoDeEntrada } from './telas/Entrar';
import { MeusHolerites } from './telas/MeusHolerites';
import { Carregando, EmpresaSuspensa, EnderecoNaoEncontrado, ErroAoCarregar, NaoEncontrado } from './telas/TelasGerais';

type Inicio =
  | { fase: 'carregando' }
  | { fase: 'empresa'; empresa: Contexto }
  | { fase: 'suspensa' }
  | { fase: 'desconhecida' }
  | { fase: 'erro' };

const INICIO = '/';
const ENTRAR = '/entrar';

/**
 * Um único build para todas as empresas: a empresa vem do endereço, pela API (/api/contexto).
 * Rotas: /entrar (F-02, sem sessão) e / (F-10, com sessão); o resto é G-03.
 */
export function App() {
  const [inicio, setInicio] = useState<Inicio>({ fase: 'carregando' });
  const [comSessao, setComSessao] = useState(false);
  const [caminho, setCaminho] = useState(() => window.location.pathname);
  const [aviso, setAviso] = useState<AvisoDeEntrada | null>(null);
  const [trocas, setTrocas] = useState(0);
  const mostrarCarregando = useAtraso(inicio.fase === 'carregando');

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const empresa = await obterContexto();
        let sessao = false;
        try {
          sessao = await haSessao();
        } catch (erro) {
          if (!(erro instanceof ErroDaApi) || erro.falha !== 'acesso-desativado') throw erro;
          if (ativo) setAviso('desativado');
        }
        if (!ativo) return;
        setComSessao(sessao);
        setInicio({ fase: 'empresa', empresa });
      } catch (erro) {
        if (!ativo) return;
        const falha = erro instanceof ErroDaApi ? erro.falha : 'inesperado';
        if (falha === 'empresa-suspensa') setInicio({ fase: 'suspensa' });
        else if (falha === 'nao-encontrado') setInicio({ fase: 'desconhecida' });
        else setInicio({ fase: 'erro' });
      }
    })();
    return () => {
      ativo = false;
    };
  }, []);

  const navegar = useCallback((destino: string) => {
    if (destino !== window.location.pathname) window.history.pushState(null, '', destino);
    setCaminho(destino);
    setTrocas((n) => n + 1);
  }, []);

  useEffect(() => {
    const aoVoltar = () => {
      setAviso(null);
      setCaminho(window.location.pathname);
      setTrocas((n) => n + 1);
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);

  // Sem sessão, "/" mostra F-02; com sessão, "/entrar" mostra F-10. O endereço é corrigido sem
  // entrar no histórico.
  const rota =
    inicio.fase !== 'empresa'
      ? caminho
      : caminho === INICIO && !comSessao
        ? ENTRAR
        : caminho === ENTRAR && comSessao
          ? INICIO
          : caminho;
  useEffect(() => {
    if (inicio.fase === 'empresa' && rota !== window.location.pathname) window.history.replaceState(null, '', rota);
  }, [inicio.fase, rota]);

  // Ao trocar de tela, o foco vai para o H1 da nova tela (design 6.0).
  // A carga inicial não move o foco; só as trocas (trocas > 0).
  useEffect(() => {
    if (trocas > 0) document.querySelector<HTMLElement>('h1')?.focus();
  }, [trocas, inicio.fase]);

  const aoFalhaGeral = useCallback(
    (falha: Falha) => {
      if (falha === 'empresa-suspensa') {
        setInicio({ fase: 'suspensa' });
        setTrocas((n) => n + 1);
        return;
      }
      setComSessao(false);
      setAviso(falha === 'acesso-desativado' ? 'desativado' : 'sessao-encerrada');
      navegar(ENTRAR);
    },
    [navegar],
  );

  const aplicacao = useMemo<Aplicacao | null>(
    () =>
      inicio.fase === 'empresa'
        ? {
            empresa: inicio.empresa,
            comSessao,
            navegar,
            aoFalhaGeral,
            aoEntrar: () => {
              setComSessao(true);
              setAviso(null);
              navegar(INICIO);
            },
            aoSair: () => {
              setComSessao(false);
              setAviso('saiu');
              navegar(ENTRAR);
            },
          }
        : null,
    [inicio, comSessao, navegar, aoFalhaGeral],
  );

  if (inicio.fase === 'carregando') return <Carregando visivel={mostrarCarregando} />;
  if (inicio.fase === 'suspensa') return <EmpresaSuspensa />;
  if (inicio.fase === 'desconhecida') return <EnderecoNaoEncontrado />;
  if (inicio.fase === 'erro' || !aplicacao) return <ErroAoCarregar />;

  const tela =
    rota === ENTRAR ? <Entrar key={trocas} aviso={aviso} /> : rota === INICIO ? <MeusHolerites key={trocas} /> : <NaoEncontrado />;

  return <ContextoDaAplicacao.Provider value={aplicacao}>{tela}</ContextoDaAplicacao.Provider>;
}
