import type { ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './Icone';

/** Página de estado (design 5.4): centralizada, ícone decorativo, H1, texto, no máximo uma ação. */
export function PaginaDeEstado({ icone, titulo, texto, acao }: { icone: NomeDoIcone; titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="pagina-estado">
      <Icone nome={icone} tamanho={48} className="pagina-estado__icone" />
      <h1 className="pagina-estado__titulo" tabIndex={-1}>
        {titulo}
      </h1>
      <p className="pagina-estado__texto">{texto}</p>
      {acao}
    </div>
  );
}
