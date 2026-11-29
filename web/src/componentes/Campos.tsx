import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react';
import { TEXTOS } from '../textos';
import { Icone } from './Icone';

interface PropsDoCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  rotulo: string;
  erro?: string | null;
}

function MensagemDeErro({ id, texto }: { id: string; texto: string }) {
  return (
    <p className="campo__erro" id={id}>
      <Icone nome="circle-alert" tamanho={16} />
      {texto}
    </p>
  );
}

/** Campo de texto (design 5.4): rótulo visível, erro com ícone, borda de 2 px e aria-invalid. */
export const CampoTexto = forwardRef<HTMLInputElement, PropsDoCampo>(function CampoTexto({ rotulo, erro, ...resto }, ref) {
  const id = useId();
  const idErro = `${id}-erro`;
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={id}>
        {rotulo}
      </label>
      <input
        ref={ref}
        id={id}
        className="campo__entrada"
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? idErro : undefined}
        {...resto}
      />
      {erro && <MensagemDeErro id={idErro} texto={erro} />}
    </div>
  );
});

/** Campo de senha (design 5.4): botão "Mostrar"/"Ocultar" dentro do campo, com aria-pressed. */
export const CampoSenha = forwardRef<HTMLInputElement, PropsDoCampo>(function CampoSenha({ rotulo, erro, ...resto }, ref) {
  const id = useId();
  const idErro = `${id}-erro`;
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="campo">
      <label className="campo__rotulo" htmlFor={id}>
        {rotulo}
      </label>
      <div className="campo-senha">
        <input
          ref={ref}
          id={id}
          type={visivel ? 'text' : 'password'}
          className="campo__entrada"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
          {...resto}
        />
        <button type="button" className="campo-senha__botao" aria-pressed={visivel} onClick={() => setVisivel((v) => !v)}>
          {visivel ? TEXTOS.geral.ocultar : TEXTOS.geral.mostrar}
        </button>
      </div>
      {erro && <MensagemDeErro id={idErro} texto={erro} />}
    </div>
  );
});
