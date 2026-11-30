import { PREFIXO_DO_PROBLEMA, type Problema } from '../http/problema.js';

// Corpos do contrato do Front-end (api/openapi.yaml, T6).

/** Mensagem única (CA5): dado errado, conta inexistente e conta sem senha respondem igual. */
export const CREDENCIAIS_INVALIDAS: Problema = {
  type: `${PREFIXO_DO_PROBLEMA}credenciais-invalidas`,
  title: 'Não foi possível entrar',
  status: 401,
};

/** CA8: no login só com a senha certa (S-3), ou durante a sessão, que então é encerrada. */
export const ACESSO_DESATIVADO: Problema = {
  type: `${PREFIXO_DO_PROBLEMA}acesso-desativado`,
  title: 'Acesso desativado',
  status: 403,
};

/** G-04: sem sessão, sessão vencida, encerrada ou de outra empresa. */
export const SEM_SESSAO: Problema = {
  type: `${PREFIXO_DO_PROBLEMA}sem-sessao`,
  title: 'Sem sessão',
  status: 401,
};

/** Corpo que não é JSON: um formulário de outro site não consegue enviar JSON sem pré-verificação. */
export const TIPO_DE_CONTEUDO: Problema = { type: 'about:blank', title: 'Tipo de conteúdo não suportado', status: 415 };

export function requisicaoInvalida(campos: { campo: string; mensagem: string }[]): Problema {
  return { type: 'about:blank', title: 'Requisição inválida', status: 400, campos };
}
