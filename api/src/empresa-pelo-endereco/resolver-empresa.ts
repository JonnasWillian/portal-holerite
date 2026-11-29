import type { NextFunction, Request, Response } from 'express';
import type { Banco, EmpresaDoEndereco } from '../banco/index.js';
import { enviarProblema, PREFIXO_DO_PROBLEMA, type Problema } from '../http/problema.js';
import { ENDERECO_NAO_ENCONTRADO } from './exigir-subdominio.js';

/** G-01 e CA16: o texto, lido em sequência, é exatamente o do critério. */
export const EMPRESA_SUSPENSA: Problema = {
  type: `${PREFIXO_DO_PROBLEMA}empresa-suspensa`,
  title: 'Acesso suspenso.',
  status: 403,
  detail: 'Procure o RH da sua empresa.',
};

export type EmpresaDaRequisicao = Omit<EmpresaDoEndereco, 'situacao'> & { subdominio: string };

/**
 * Depois de exigirSubdominio: resolve a empresa do endereço a cada requisição.
 * - Empresa que não existe recebe o mesmo 404 de um endereço inválido (G-02), sem revelar nada.
 * - Empresa suspensa recebe a mensagem do CA16 (G-01) antes de qualquer outra coisa, com ou sem
 *   sessão. Reativada, volta a responder normalmente.
 */
export function resolverEmpresa(banco: Banco) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const subdominio = res.locals.subdominio as string;
      const empresa = await banco.empresaDoEndereco(subdominio);
      if (!empresa) {
        res.status(404).type('application/problem+json').send(JSON.stringify(ENDERECO_NAO_ENCONTRADO));
        return;
      }
      if (empresa.situacao === 'suspensa') {
        enviarProblema(res, EMPRESA_SUSPENSA);
        return;
      }
      res.locals.empresa = { id: empresa.id, nome: empresa.nome, subdominio } satisfies EmpresaDaRequisicao;
      next();
    } catch (erro) {
      next(erro);
    }
  };
}

export function empresaDaRequisicao(res: Response): EmpresaDaRequisicao {
  return res.locals.empresa as EmpresaDaRequisicao;
}
