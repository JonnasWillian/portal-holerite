import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { useAplicacao } from '../aplicacao';

/** Link de navegação dentro da aplicação: `<a>` de verdade, trocando a tela sem recarregar. */
export function LinkInterno({ href, onClick, ...resto }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navegar } = useAplicacao();
  function aoClicar(evento: MouseEvent<HTMLAnchorElement>) {
    onClick?.(evento);
    if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    navegar(href);
  }
  return <a href={href} onClick={aoClicar} {...resto} />;
}
