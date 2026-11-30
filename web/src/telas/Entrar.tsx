import { forwardRef, useEffect, useRef, useState, type FormEvent } from 'react';
import { useAplicacao, useTituloDaJanela } from '../aplicacao';
import { entrar, ErroDaApi } from '../api';
import { Aviso } from '../componentes/Aviso';
import { CampoSenha, CampoTexto } from '../componentes/Campos';
import { Girando, Leiaute } from '../componentes/Leiaute';
import { LinkInterno } from '../componentes/LinkInterno';
import { TEXTOS, tituloDaJanela } from '../textos';

/** Aviso com que F-02 abre, vindo de outra tela (design F-02, G-04, CA8). */
export type AvisoDeEntrada = 'saiu' | 'sessao-encerrada' | 'desativado';

type ErroDeEnvio = 'credenciais' | 'desativado' | 'sem-conexao' | 'inesperado';

const T = TEXTOS.entrar;

const AvisoDoEnvio = forwardRef<HTMLDivElement, { erro: ErroDeEnvio }>(function AvisoDoEnvio({ erro }, ref) {
  if (erro === 'credenciais')
    return (
      <Aviso ref={ref} focavel tipo="erro" titulo={T.erroTitulo}>
        {T.erroTexto}
      </Aviso>
    );
  if (erro === 'desativado')
    return (
      <Aviso ref={ref} focavel tipo="erro" titulo={T.desativadoTitulo}>
        {T.desativadoTexto}
      </Aviso>
    );
  return (
    <Aviso ref={ref} focavel tipo="erro">
      {erro === 'sem-conexao' ? TEXTOS.semConexao.texto : TEXTOS.erroInesperado.texto}
    </Aviso>
  );
});

/** F-02 Entrar (funcionário): CPF, matrícula ou e-mail e senha (T3c, #10). */
export function Entrar({ aviso }: { aviso: AvisoDeEntrada | null }) {
  const { empresa, aoEntrar, aoFalhaGeral } = useAplicacao();
  useTituloDaJanela(tituloDaJanela(T.titulo, empresa.nome));

  const [identificador, setIdentificador] = useState('');
  const [senha, setSenha] = useState('');
  const [erros, setErros] = useState<{ identificador?: string; senha?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [erroDeEnvio, setErroDeEnvio] = useState<ErroDeEnvio | null>(aviso === 'desativado' ? 'desativado' : null);
  const [avisoDeEntrada, setAvisoDeEntrada] = useState<AvisoDeEntrada | null>(aviso === 'desativado' ? null : aviso);
  const [tentativa, setTentativa] = useState(0);

  const refIdentificador = useRef<HTMLInputElement>(null);
  const refSenha = useRef<HTMLInputElement>(null);
  const refAviso = useRef<HTMLDivElement>(null);

  // O aviso de erro do envio recebe o foco (design 5.4), a cada tentativa.
  useEffect(() => {
    if (tentativa > 0 && erroDeEnvio) refAviso.current?.focus();
  }, [tentativa, erroDeEnvio]);

  async function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    if (enviando) return;
    const novosErros = {
      identificador: identificador.trim() ? undefined : T.informeIdentificador,
      senha: senha ? undefined : T.informeSenha,
    };
    setErros(novosErros);
    if (novosErros.identificador) return refIdentificador.current?.focus();
    if (novosErros.senha) return refSenha.current?.focus();

    setAvisoDeEntrada(null);
    setErroDeEnvio(null);
    setEnviando(true);
    try {
      await entrar(identificador.trim(), senha);
      aoEntrar();
    } catch (erro) {
      setEnviando(false);
      const falha = erro instanceof ErroDaApi ? erro.falha : 'inesperado';
      if (falha === 'empresa-suspensa') return aoFalhaGeral(falha);
      const tipo: ErroDeEnvio =
        falha === 'credenciais-invalidas'
          ? 'credenciais'
          : falha === 'acesso-desativado'
            ? 'desativado'
            : falha === 'sem-conexao'
              ? 'sem-conexao'
              : 'inesperado';
      // Mantém o que foi digitado, exceto a senha, quando a credencial não confere (design F-02).
      if (tipo === 'credenciais' || tipo === 'desativado') setSenha('');
      setErroDeEnvio(tipo);
      setTentativa((n) => n + 1);
    }
  }

  return (
    <Leiaute comAcessoDoRh>
      <div className="formulario-cartao">
        <p className="sobretitulo">{T.holeritesDa(empresa.nome)}</p>
        <h1 tabIndex={-1}>{T.titulo}</h1>

        {erroDeEnvio && <AvisoDoEnvio ref={refAviso} erro={erroDeEnvio} />}
        {!erroDeEnvio && avisoDeEntrada === 'sessao-encerrada' && <Aviso tipo="informacao">{T.sessaoEncerrada}</Aviso>}
        {!erroDeEnvio && avisoDeEntrada === 'saiu' && <Aviso tipo="informacao">{T.saiu}</Aviso>}

        <form noValidate onSubmit={aoEnviar}>
          <CampoTexto
            ref={refIdentificador}
            rotulo={T.rotuloIdentificador}
            name="identificador"
            autoComplete="username"
            inputMode="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={254}
            value={identificador}
            onChange={(e) => setIdentificador(e.target.value)}
            erro={erros.identificador}
          />
          <CampoSenha
            ref={refSenha}
            rotulo={T.rotuloSenha}
            name="senha"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            erro={erros.senha}
          />
          <p className="linha-acao">
            <LinkInterno href="/recuperar-senha" className="botao-texto">
              {T.esqueciSenha}
            </LinkInterno>
          </p>
          <button type="submit" className="botao botao--principal botao--largo" aria-busy={enviando || undefined} aria-disabled={enviando || undefined}>
            {enviando ? (
              <>
                <Girando />
                {T.botaoCarregando}
              </>
            ) : (
              T.botao
            )}
          </button>
        </form>

        <p className="divisor">{T.primeiroAcesso}</p>
        <LinkInterno href="/primeiro-acesso" className="botao botao--secundario botao--largo">
          {T.criarAcesso}
        </LinkInterno>
      </div>
    </Leiaute>
  );
}
