import { forwardRef, type ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './Icone';

export type TipoDeAviso = 'erro' | 'sucesso' | 'informacao' | 'alerta';

const ICONE: Record<TipoDeAviso, NomeDoIcone> = {
  erro: 'circle-alert',
  sucesso: 'circle-check',
  informacao: 'info',
  alerta: 'triangle-alert',
};

interface Props {
  tipo: TipoDeAviso;
  titulo?: string;
  children?: ReactNode;
  /** Erro de envio recebe o foco (design 5.4); por isso aceita ref e tabIndex -1. */
  focavel?: boolean;
  /** Sem papel próprio quando já está dentro de uma região viva (ex.: faixa de conexão). */
  semPapel?: boolean;
}

/** Aviso (design 5.4): erro com role="alert"; sucesso, informação e alerta com role="status". */
export const Aviso = forwardRef<HTMLDivElement, Props>(function Aviso({ tipo, titulo, children, focavel, semPapel }, ref) {
  return (
    <div
      ref={ref}
      className={`aviso aviso--${tipo}`}
      role={semPapel ? undefined : tipo === 'erro' ? 'alert' : 'status'}
      tabIndex={focavel ? -1 : undefined}
    >
      <Icone nome={ICONE[tipo]} className="aviso__icone" />
      <div className="aviso__corpo">
        {titulo && <p className="aviso__titulo">{titulo}</p>}
        {children && <p className="aviso__texto">{children}</p>}
      </div>
    </div>
  );
});
