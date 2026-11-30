import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAplicacao } from '../aplicacao';
import { ErroDaApi, FALHAS_GERAIS, sair } from '../api';
import { TEXTOS } from '../textos';
import { Aviso } from './Aviso';
import { Icone } from './Icone';
import { LinkInterno } from './LinkInterno';

/** Área do logo (design 6.0): imagem com alt = nome; sem logo ou se falhar, o nome em texto. */
function Logo() {
  const { empresa, comSessao } = useAplicacao();
  const [falhou, setFalhou] = useState(false);
  const conteudo =
    empresa.logoUrl && !falhou ? (
      <img className="logo__imagem" src={empresa.logoUrl} alt={empresa.nome} onError={() => setFalhou(true)} />
    ) : (
      <span className="logo__nome">{empresa.nome}</span>
    );
  return comSessao ? (
    <LinkInterno href="/" className="logo">
      {conteudo}
    </LinkInterno>
  ) : (
    <div className="logo">{conteudo}</div>
  );
}

/** Faixa G-05: aparece sem rede; ao voltar, some e anuncia "Conexão restabelecida.". */
function FaixaDeConexao() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [voltou, setVoltou] = useState(false);
  useEffect(() => {
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const aoFicarOffline = () => {
      clearTimeout(temporizador);
      setOnline(false);
      setVoltou(false);
    };
    const aoFicarOnline = () => {
      setOnline(true);
      setVoltou(true);
      temporizador = setTimeout(() => setVoltou(false), 5000);
    };
    window.addEventListener('offline', aoFicarOffline);
    window.addEventListener('online', aoFicarOnline);
    return () => {
      clearTimeout(temporizador);
      window.removeEventListener('offline', aoFicarOffline);
      window.removeEventListener('online', aoFicarOnline);
    };
  }, []);
  return (
    <div role="status" className="faixa-conexao">
      {!online && (
        <Aviso tipo="alerta" semPapel>
          {TEXTOS.semConexao.texto}
        </Aviso>
      )}
      {online && voltou && <span className="vh">{TEXTOS.semConexao.restabelecida}</span>}
    </div>
  );
}

function BotaoSair({ aoFalhar }: { aoFalhar: (texto: string) => void }) {
  const { aoSair, aoFalhaGeral } = useAplicacao();
  const [saindo, setSaindo] = useState(false);
  async function aoClicar() {
    if (saindo) return;
    setSaindo(true);
    try {
      await sair();
      aoSair();
    } catch (erro) {
      setSaindo(false);
      const falha = erro instanceof ErroDaApi ? erro.falha : 'inesperado';
      if (FALHAS_GERAIS.has(falha)) return aoFalhaGeral(falha);
      aoFalhar(falha === 'sem-conexao' ? TEXTOS.semConexao.texto : TEXTOS.erroInesperado.texto);
    }
  }
  return (
    <button type="button" className="botao-texto botao-texto--sair" onClick={aoClicar} aria-disabled={saindo || undefined}>
      {TEXTOS.geral.sair}
    </button>
  );
}

interface Props {
  children: ReactNode;
  /** Rodapé de F-02: acrescenta "Acesso do RH" (design 6.0). */
  comAcessoDoRh?: boolean;
}

/** Estrutura comum das telas da empresa (design 6.0): pular, cabeçalho, conteúdo, rodapé. */
export function Leiaute({ children, comAcessoDoRh }: Props) {
  const { comSessao } = useAplicacao();
  const [erroDoCabecalho, setErroDoCabecalho] = useState<string | null>(null);
  const refErro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (erroDoCabecalho) refErro.current?.focus();
  }, [erroDoCabecalho]);

  return (
    <>
      <a className="pular" href="#conteudo">
        {TEXTOS.geral.pularParaConteudo}
      </a>
      <header className="cabecalho">
        <div className="cabecalho__interno">
          <Logo />
          {comSessao && <BotaoSair aoFalhar={setErroDoCabecalho} />}
        </div>
      </header>
      <FaixaDeConexao />
      <main id="conteudo" className="conteudo" tabIndex={-1}>
        {erroDoCabecalho && (
          <Aviso tipo="erro" ref={refErro} focavel>
            {erroDoCabecalho}
          </Aviso>
        )}
        {children}
      </main>
      <footer className="rodape">
        <p className="rodape__texto">{TEXTOS.geral.ajuda}</p>
        {comAcessoDoRh && (
          <LinkInterno href="/rh/entrar" className="botao-texto">
            {TEXTOS.geral.acessoDoRh}
          </LinkInterno>
        )}
      </footer>
    </>
  );
}

/** Ícone de carregamento dentro de botão; parado com prefers-reduced-motion (CSS). */
export function Girando() {
  return <Icone nome="loader-circle" className="girando" />;
}
