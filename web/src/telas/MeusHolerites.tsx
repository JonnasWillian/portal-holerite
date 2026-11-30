import { useEffect, useState } from 'react';
import { useAplicacao, useAtraso, useTituloDaJanela } from '../aplicacao';
import { ErroDaApi, FALHAS_GERAIS, listarHolerites, obterPdf, type Falha, type Holerite } from '../api';
import { Aviso } from '../componentes/Aviso';
import { Icone } from '../componentes/Icone';
import { Girando, Leiaute } from '../componentes/Leiaute';
import { agruparPorAno, competenciaPorExtenso, nomePadraoDoArquivo, rotuloDoTipo } from '../formatos';
import { TEXTOS, tituloDaJanela } from '../textos';

const T = TEXTOS.holerites;
/** Tempo para liberar o endereço temporário do PDF depois de entregue ao navegador. */
const LIBERAR_APOS_MS = 60_000;

function falhaDe(erro: unknown): Falha {
  return erro instanceof ErroDaApi ? erro.falha : 'inesperado';
}

function liberarDepois(url: string) {
  setTimeout(() => URL.revokeObjectURL(url), LIBERAR_APOS_MS);
}

function clicarEmLink(url: string, configurar: (a: HTMLAnchorElement) => void) {
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener';
  configurar(link);
  document.body.append(link);
  link.click();
  link.remove();
}

type Ocupado = 'abrindo' | 'baixando' | null;

/** Cartão de holerite (design 5.4): competência, tipo, "Abrir" e "Baixar". */
function CartaoDeHolerite({ holerite }: { holerite: Holerite }) {
  const { aoFalhaGeral } = useAplicacao();
  const [ocupado, setOcupado] = useState<Ocupado>(null);
  const [erro, setErro] = useState<string | null>(null);
  const competencia = competenciaPorExtenso(holerite.competencia);
  const tipo = rotuloDoTipo(holerite);

  function tratarFalha(falha: Falha) {
    if (FALHAS_GERAIS.has(falha)) return aoFalhaGeral(falha);
    setErro(falha === 'sem-conexao' ? TEXTOS.semConexao.texto : T.erroAbrir);
  }

  /** CA3: abre o PDF numa nova aba, no visualizador do navegador ou do aparelho, sem cache. */
  async function abrir() {
    if (ocupado) return;
    setErro(null);
    // A aba é aberta já no toque; depois do download, o navegador bloquearia a janela nova.
    const janela = window.open('', '_blank');
    if (janela) janela.opener = null;
    setOcupado('abrindo');
    try {
      const { arquivo } = await obterPdf(holerite.id, false);
      const url = URL.createObjectURL(arquivo);
      if (janela && !janela.closed) janela.location.href = url;
      else clicarEmLink(url, (a) => (a.target = '_blank'));
      liberarDepois(url);
    } catch (e) {
      janela?.close();
      tratarFalha(falhaDe(e));
    } finally {
      setOcupado(null);
    }
  }

  /** CA3: salva o arquivo, com o nome que a API indicar (sem nome nem CPF). */
  async function baixar() {
    if (ocupado) return;
    setErro(null);
    setOcupado('baixando');
    try {
      const { arquivo, nome } = await obterPdf(holerite.id, true);
      const url = URL.createObjectURL(arquivo);
      clicarEmLink(url, (a) => (a.download = nome ?? nomePadraoDoArquivo(holerite)));
      liberarDepois(url);
    } catch (e) {
      tratarFalha(falhaDe(e));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <li className="cartao-holerite">
      <div className="cartao-holerite__texto">
        <p className="cartao-holerite__competencia">{competencia}</p>
        <p className="cartao-holerite__tipo">{tipo}</p>
      </div>
      <div className="cartao-holerite__acoes">
        <button
          type="button"
          className="botao botao--secundario"
          onClick={abrir}
          aria-busy={ocupado === 'abrindo' || undefined}
          aria-disabled={ocupado ? true : undefined}
        >
          {ocupado === 'abrindo' ? (
            <>
              <Girando />
              {T.abrindo}
            </>
          ) : (
            T.abrir
          )}
          {/* Nome acessível completo em texto, não só aria-label, para tradutores automáticos. */}
          {' '}
          <span className="vh">{T.complementoAbrir(competencia, tipo)}</span>
        </button>
        <button
          type="button"
          className="botao botao--secundario"
          onClick={baixar}
          aria-busy={ocupado === 'baixando' || undefined}
          aria-disabled={ocupado ? true : undefined}
        >
          {ocupado === 'baixando' ? <Girando /> : <Icone nome="download" />}
          {ocupado === 'baixando' ? T.baixando : T.baixar}
          {' '}
          <span className="vh">{T.complementoBaixar(competencia, tipo)}</span>
        </button>
      </div>
      {erro && (
        <div className="cartao-holerite__erro">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </li>
  );
}

type Estado = { fase: 'carregando' } | { fase: 'pronto'; itens: Holerite[] } | { fase: 'erro' };

/** F-10 Meus holerites: CA2 (só os próprios, do mais recente), CA3 (abrir e baixar), CA9 (vazio). */
export function MeusHolerites() {
  const { empresa, aoFalhaGeral } = useAplicacao();
  useTituloDaJanela(tituloDaJanela(T.titulo, empresa.nome));
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const mostrarEsqueleto = useAtraso(estado.fase === 'carregando');

  useEffect(() => {
    const controle = new AbortController();
    listarHolerites(controle.signal)
      .then((itens) => setEstado({ fase: 'pronto', itens }))
      .catch((erro: unknown) => {
        if (controle.signal.aborted) return;
        const falha = falhaDe(erro);
        if (FALHAS_GERAIS.has(falha)) return aoFalhaGeral(falha);
        setEstado({ fase: 'erro' });
      });
    return () => controle.abort();
  }, [tentativa, aoFalhaGeral]);

  function tentarDeNovo() {
    setEstado({ fase: 'carregando' });
    setTentativa((n) => n + 1);
  }

  return (
    <Leiaute>
      <h1 tabIndex={-1}>{T.titulo}</h1>

      {estado.fase === 'carregando' && (
        <>
          <div role="status" className="vh">
            {mostrarEsqueleto ? T.carregando : ''}
          </div>
          {mostrarEsqueleto && (
            <ul className="lista-holerites" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="cartao-holerite cartao-holerite--esqueleto">
                  <div className="cartao-holerite__texto">
                    <span className="esqueleto esqueleto--titulo" />
                    <span className="esqueleto esqueleto--linha" />
                  </div>
                  <span className="esqueleto esqueleto--acoes" />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {estado.fase === 'erro' && (
        <>
          <Aviso tipo="erro">{T.erroLista}</Aviso>
          <button type="button" className="botao botao--secundario" onClick={tentarDeNovo}>
            {TEXTOS.geral.tentarDeNovo}
          </button>
        </>
      )}

      {estado.fase === 'pronto' && estado.itens.length === 0 && (
        <div className="vazio">
          <Icone nome="file-text" tamanho={48} className="vazio__icone" />
          <p className="vazio__titulo">{T.vazioTitulo}</p>
          <p className="vazio__texto">{T.vazioTexto}</p>
        </div>
      )}

      {estado.fase === 'pronto' &&
        agruparPorAno(estado.itens).map((grupo) => (
          <section key={grupo.ano} aria-labelledby={`ano-${grupo.ano}`}>
            <h2 id={`ano-${grupo.ano}`}>{grupo.ano}</h2>
            <ul className="lista-holerites">
              {grupo.itens.map((holerite) => (
                <CartaoDeHolerite key={holerite.id} holerite={holerite} />
              ))}
            </ul>
          </section>
        ))}
    </Leiaute>
  );
}
