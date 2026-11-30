import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';

/**
 * Corpo de erro único da API (RFC 9457). A interface decide pelo `status` e pelo `type`
 * (`urn:portal-holerite:problema:*` quando há um caso a tratar), nunca pelo texto.
 */
export interface Problema {
  type: string;
  title: string;
  status: number;
  detail?: string;
  campos?: { campo: string; mensagem: string }[];
}

export const PREFIXO_DO_PROBLEMA = 'urn:portal-holerite:problema:';

export class ProblemaHttp extends Error {
  constructor(readonly corpo: Problema) {
    super(corpo.title);
    this.name = 'ProblemaHttp';
  }
}

export function enviarProblema(res: Response, corpo: Problema): void {
  res.status(corpo.status).type('application/problem+json').send(JSON.stringify(corpo));
}

/** Converte ProblemaHttp na resposta application/problem+json. */
@Catch(ProblemaHttp)
export class FiltroDeProblemas implements ExceptionFilter {
  catch(erro: ProblemaHttp, host: ArgumentsHost): void {
    enviarProblema(host.switchToHttp().getResponse<Response>(), erro.corpo);
  }
}
