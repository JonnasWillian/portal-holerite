/** Lê um cookie do cabeçalho Cookie, sem dependência nova. Devolve null se não houver. */
export function lerCookie(cabecalho: string | undefined, nome: string): string | null {
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(';')) {
    const igual = parte.indexOf('=');
    if (igual < 0) continue;
    if (parte.slice(0, igual).trim() === nome) {
      const valor = parte.slice(igual + 1).trim();
      return valor || null;
    }
  }
  return null;
}
