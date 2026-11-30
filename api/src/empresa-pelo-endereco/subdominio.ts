/** Nomes que nunca identificam uma empresa (ADR-008). */
export const SUBDOMINIOS_RESERVADOS: ReadonlySet<string> = new Set(['www', 'api', 'admin', 'app', 'status']);

const ROTULO_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Extrai o subdomínio da empresa do cabeçalho Host. Devolve null quando o endereço não pertence a
 * uma empresa: outro domínio, o domínio base sem subdomínio, mais de um nível, nome reservado ou
 * rótulo inválido. Não consulta o banco: saber se a empresa existe fica para a T19/T3.
 */
export function subdominioDoHost(host: string | undefined, dominioBase: string): string | null {
  if (!host) return null;
  const semPorta = host.trim().toLowerCase().replace(/:\d+$/, '');
  const sufixo = `.${dominioBase.toLowerCase()}`;
  if (!semPorta.endsWith(sufixo)) return null;

  const rotulo = semPorta.slice(0, -sufixo.length);
  if (!ROTULO_VALIDO.test(rotulo) || SUBDOMINIOS_RESERVADOS.has(rotulo)) return null;
  return rotulo;
}
