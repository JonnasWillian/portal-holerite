import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { COOKIE_DE_SESSAO } from '../config/config.js';
import { empresaDaRequisicao } from '../empresa-pelo-endereco/resolver-empresa.js';
import { ProblemaHttp } from '../http/problema.js';
import { lerCookie } from './cookie.js';
import { CONTA_DESATIVADA, SESSAO_AUSENTE } from './respostas.js';
import { type Sessao, Sessoes } from './sessoes.js';

/**
 * Exige sessão da empresa do endereço (CA15): o cookie de outra empresa não acha sessão aqui.
 * Rotas que usam a guarda leem a sessão com sessaoDaRequisicao(res).
 */
@Injectable()
export class SessaoGuard implements CanActivate {
  constructor(private readonly sessoes: Sessoes) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const req = contexto.switchToHttp().getRequest<Request>();
    const res = contexto.switchToHttp().getResponse<Response>();
    const token = lerCookie(req.headers.cookie, COOKIE_DE_SESSAO.nome);
    const resultado = await this.sessoes.sessaoDoToken(empresaDaRequisicao(res).id, token);
    if (resultado.resultado === 'ok') {
      res.locals.sessao = resultado.sessao;
      return true;
    }
    if (token) res.clearCookie(COOKIE_DE_SESSAO.nome, COOKIE_DE_SESSAO.opcoes);
    throw new ProblemaHttp(resultado.resultado === 'conta_desativada' ? CONTA_DESATIVADA : SESSAO_AUSENTE);
  }
}

export function sessaoDaRequisicao(res: Response): Sessao {
  return res.locals.sessao as Sessao;
}
