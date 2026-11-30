import type { NextFunction, Request, Response } from 'express';
import { subdominioDoHost } from './subdominio.js';

/** Corpo único (RFC 9457) para qualquer endereço que não é de empresa; não revela o motivo. */
export const ENDERECO_NAO_ENCONTRADO = {
  type: 'about:blank',
  title: 'Endereço não encontrado',
  status: 404,
} as const;

/**
 * Toda rota sob /api exige um subdomínio de empresa. O subdomínio fica em res.locals.subdominio;
 * a empresa nunca vem do corpo nem dos parâmetros da requisição.
 */
export function exigirSubdominio(dominioBase: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const subdominio = subdominioDoHost(req.headers.host, dominioBase);
    if (!subdominio) {
      res.status(404).type('application/problem+json').send(JSON.stringify(ENDERECO_NAO_ENCONTRADO));
      return;
    }
    res.locals.subdominio = subdominio;
    next();
  };
}
