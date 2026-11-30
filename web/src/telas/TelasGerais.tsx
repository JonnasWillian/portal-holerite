import { useAplicacao, useTituloDaJanela } from '../aplicacao';
import { Leiaute } from '../componentes/Leiaute';
import { LinkInterno } from '../componentes/LinkInterno';
import { PaginaDeEstado } from '../componentes/PaginaDeEstado';
import { TEXTOS, tituloDaJanela } from '../textos';

/** G-01 Empresa suspensa (CA16): sem logo, sem formulário, sem links. */
export function EmpresaSuspensa() {
  useTituloDaJanela(TEXTOS.empresaSuspensa.tituloJanela);
  return (
    <main className="tela-estado">
      <PaginaDeEstado icone="lock" titulo={TEXTOS.empresaSuspensa.titulo} texto={TEXTOS.empresaSuspensa.texto} />
    </main>
  );
}

/** G-02 Empresa desconhecida: genérica, sem logo nem nome de empresa. */
export function EnderecoNaoEncontrado() {
  useTituloDaJanela(TEXTOS.enderecoNaoEncontrado.titulo);
  return (
    <main className="tela-estado">
      <PaginaDeEstado icone="map-pin-off" titulo={TEXTOS.enderecoNaoEncontrado.titulo} texto={TEXTOS.enderecoNaoEncontrado.texto} />
    </main>
  );
}

/** G-06 em tela inteira: a aplicação não conseguiu carregar. */
export function ErroAoCarregar() {
  const T = TEXTOS.erroInesperado;
  useTituloDaJanela(T.tituloJanela);
  return (
    <main className="tela-estado">
      <PaginaDeEstado
        icone="circle-alert"
        titulo={T.tituloPagina}
        texto={T.textoPagina}
        acao={
          <button type="button" className="botao botao--principal botao--largo" onClick={() => window.location.reload()}>
            {T.recarregar}
          </button>
        }
      />
    </main>
  );
}

/** G-03 Não encontrado (dentro de uma empresa): rota inexistente ou sem permissão, sempre igual. */
export function NaoEncontrado() {
  const { empresa, comSessao } = useAplicacao();
  const T = TEXTOS.naoEncontrado;
  useTituloDaJanela(tituloDaJanela(T.titulo, empresa.nome));
  return (
    <Leiaute>
      <PaginaDeEstado
        icone="file-text"
        titulo={T.titulo}
        texto={T.texto}
        acao={
          <LinkInterno href={comSessao ? '/' : '/entrar'} className="botao botao--principal botao--largo">
            {T.irParaInicio}
          </LinkInterno>
        }
      />
    </Leiaute>
  );
}

/** Carregamento inicial (antes de saber a empresa): só aparece depois de 300 ms. */
export function Carregando({ visivel }: { visivel: boolean }) {
  return (
    <main className="tela-estado">
      <p role="status" className="carregando-inicial">
        {visivel ? TEXTOS.geral.carregando : ''}
      </p>
    </main>
  );
}
