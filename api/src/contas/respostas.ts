import type { Problema } from '../http/problema.js';

/** Mensagem única (CA5): dado errado, conta inexistente e conta sem senha respondem igual. */
export const CREDENCIAIS_INVALIDAS: Problema = {
  type: 'about:blank',
  title: 'Não foi possível entrar.',
  status: 401,
  codigo: 'credenciais_invalidas',
};

/** CA8: só com a senha certa (S-3). A interface escolhe o texto de F-02 ou de R-01 pelo tipo. */
export const CONTA_DESATIVADA: Problema = {
  type: 'about:blank',
  title: 'Seu acesso foi desativado.',
  status: 403,
  codigo: 'conta_desativada',
};

/** G-04: sem sessão, sessão vencida, encerrada ou de outra empresa. */
export const SESSAO_AUSENTE: Problema = {
  type: 'about:blank',
  title: 'Sua sessão terminou. Entre de novo para continuar.',
  status: 401,
  codigo: 'sessao_ausente',
};

export const PRECISA_JSON: Problema = {
  type: 'about:blank',
  title: 'Envie os dados em JSON.',
  status: 415,
  codigo: 'tipo_de_conteudo',
};

export function dadosInvalidos(campos: { campo: string; mensagem: string }[]): Problema {
  return { type: 'about:blank', title: 'Confira os dados enviados.', status: 400, codigo: 'dados_invalidos', campos };
}
