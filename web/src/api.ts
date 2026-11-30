/**
 * Cliente da API (contrato em api/openapi.yaml). Mesmo código com a API real ou com a simulação:
 * a troca é só configuração do servidor de desenvolvimento (API_SIMULADA).
 * A decisão é sempre pelo status e pelo `type` do problema (RFC 9457), nunca pelo texto.
 */

export interface Contexto {
  subdominio: string;
  nome: string;
  logoUrl: string | null;
}

export interface Holerite {
  id: string;
  competencia: string;
  tipo: string;
  tipoRotulo: string;
}

export type Falha =
  | 'sem-conexao'
  | 'sem-sessao'
  | 'credenciais-invalidas'
  | 'acesso-desativado'
  | 'empresa-suspensa'
  | 'nao-encontrado'
  | 'inesperado';

/** Falhas que encerram a tela atual, tratadas pelo App em qualquer lugar (G-01, G-04, CA8). */
export const FALHAS_GERAIS: ReadonlySet<Falha> = new Set(['sem-sessao', 'acesso-desativado', 'empresa-suspensa']);

export class ErroDaApi extends Error {
  constructor(readonly falha: Falha) {
    super(falha);
    this.name = 'ErroDaApi';
  }
}

const PREFIXO = 'urn:portal-holerite:problema:';

async function classificar(resposta: Response): Promise<Falha> {
  let tipo = '';
  try {
    const corpo = (await resposta.json()) as { type?: unknown };
    if (typeof corpo.type === 'string') tipo = corpo.type;
  } catch {
    // corpo ausente ou não JSON: decide só pelo status
  }
  switch (resposta.status) {
    case 401:
      return tipo === `${PREFIXO}credenciais-invalidas` ? 'credenciais-invalidas' : 'sem-sessao';
    case 429:
      return 'credenciais-invalidas';
    case 403:
      if (tipo === `${PREFIXO}acesso-desativado`) return 'acesso-desativado';
      if (tipo === `${PREFIXO}empresa-suspensa`) return 'empresa-suspensa';
      return 'inesperado';
    case 404:
      return 'nao-encontrado';
    default:
      return 'inesperado';
  }
}

async function chamar(caminho: string, init?: RequestInit): Promise<Response> {
  let resposta: Response;
  try {
    resposta = await fetch(caminho, { ...init, credentials: 'same-origin' });
  } catch (erro) {
    if (init?.signal?.aborted) throw erro;
    throw new ErroDaApi('sem-conexao');
  }
  if (!resposta.ok) throw new ErroDaApi(await classificar(resposta));
  return resposta;
}

export async function obterContexto(): Promise<Contexto> {
  return (await chamar('/api/contexto')).json() as Promise<Contexto>;
}

/** true se há sessão de funcionário nesta empresa; false sem sessão. */
export async function haSessao(): Promise<boolean> {
  try {
    await chamar('/api/sessao');
    return true;
  } catch (erro) {
    if (erro instanceof ErroDaApi && erro.falha === 'sem-sessao') return false;
    throw erro;
  }
}

export async function entrar(identificador: string, senha: string): Promise<void> {
  await chamar('/api/sessao', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identificador, senha }),
  });
}

export async function sair(): Promise<void> {
  await chamar('/api/sessao', { method: 'DELETE' });
}

export async function listarHolerites(signal?: AbortSignal): Promise<Holerite[]> {
  const { itens } = (await (await chamar('/api/holerites', { signal })).json()) as { itens: Holerite[] };
  return itens;
}

/** Nome do arquivo do cabeçalho Content-Disposition, se houver. */
export function nomeDoArquivo(contentDisposition: string | null): string | null {
  const achado = /filename="([^"]+)"/.exec(contentDisposition ?? '');
  return achado ? achado[1] : null;
}

export async function obterPdf(id: string, baixar: boolean): Promise<{ arquivo: Blob; nome: string | null }> {
  const resposta = await chamar(`/api/holerites/${encodeURIComponent(id)}/pdf${baixar ? '?download=1' : ''}`);
  return { arquivo: await resposta.blob(), nome: nomeDoArquivo(resposta.headers.get('Content-Disposition')) };
}
