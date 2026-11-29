import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { COOKIE_DE_SESSAO } from '../config/config.js';
import { empresaDaRequisicao } from '../empresa-pelo-endereco/resolver-empresa.js';
import { ProblemaHttp } from '../http/problema.js';
import { lerCookie } from './cookie.js';
import { CONTA_DESATIVADA, CREDENCIAIS_INVALIDAS, dadosInvalidos, PRECISA_JSON } from './respostas.js';
import { SessaoGuard, sessaoDaRequisicao } from './sessao.guard.js';
import { type ResultadoDeEntrada, SESSAO_HORAS, Sessoes, type TipoDeConta } from './sessoes.js';

interface ContaDaSessao {
  tipo: TipoDeConta;
  nome: string;
}

/** Só JSON: um formulário de outro site não consegue enviar JSON sem pré-verificação (CSRF). */
function lerCorpo(req: Request, corpo: unknown, campos: { nome: string; vazio: string }[]): Record<string, string> {
  if (!req.is('application/json')) throw new ProblemaHttp(PRECISA_JSON);
  const dados = (typeof corpo === 'object' && corpo !== null ? corpo : {}) as Record<string, unknown>;
  const erros = campos
    .filter((c) => typeof dados[c.nome] !== 'string' || (dados[c.nome] as string).trim() === '')
    .map((c) => ({ campo: c.nome, mensagem: c.vazio }));
  if (erros.length) throw new ProblemaHttp(dadosInvalidos(erros));
  return Object.fromEntries(campos.map((c) => [c.nome, dados[c.nome] as string]));
}

@Controller('sessao')
export class SessaoController {
  constructor(private readonly sessoes: Sessoes) {}

  /** F-02: funcionário entra com CPF ou matrícula. */
  @Post('funcionario')
  @HttpCode(200)
  async entrarFuncionario(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() corpo: unknown) {
    const { identificador, senha } = lerCorpo(req, corpo, [
      { nome: 'identificador', vazio: 'Informe seu CPF ou sua matrícula.' },
      { nome: 'senha', vazio: 'Informe sua senha.' },
    ]);
    const empresa = empresaDaRequisicao(res);
    return this.abrir(req, res, await this.sessoes.entrarFuncionario(empresa.id, identificador, senha));
  }

  /** R-01: RH entra com e-mail. Sem verificação em duas etapas por enquanto (pendência da T15). */
  @Post('rh')
  @HttpCode(200)
  async entrarRh(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() corpo: unknown) {
    const { email, senha } = lerCorpo(req, corpo, [
      { nome: 'email', vazio: 'Informe seu e-mail.' },
      { nome: 'senha', vazio: 'Informe sua senha.' },
    ]);
    const empresa = empresaDaRequisicao(res);
    return this.abrir(req, res, await this.sessoes.entrarRh(empresa.id, email, senha));
  }

  @Get()
  @UseGuards(SessaoGuard)
  consultar(@Res({ passthrough: true }) res: Response): ContaDaSessao {
    const { tipo, nome } = sessaoDaRequisicao(res);
    return { tipo, nome };
  }

  /** Sair: idempotente, sempre 204. */
  @Delete()
  @HttpCode(204)
  async sair(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessoes.encerrar(empresaDaRequisicao(res).id, lerCookie(req.headers.cookie, COOKIE_DE_SESSAO.nome));
    res.clearCookie(COOKIE_DE_SESSAO.nome, COOKIE_DE_SESSAO.opcoes);
  }

  private async abrir(req: Request, res: Response, entrada: ResultadoDeEntrada): Promise<ContaDaSessao> {
    if (entrada.resultado === 'credenciais_invalidas') throw new ProblemaHttp(CREDENCIAIS_INVALIDAS);
    if (entrada.resultado === 'conta_desativada') throw new ProblemaHttp(CONTA_DESATIVADA);
    // Uma sessão anterior neste navegador é encerrada: cada entrada abre um token novo.
    await this.sessoes.encerrar(empresaDaRequisicao(res).id, lerCookie(req.headers.cookie, COOKIE_DE_SESSAO.nome));
    res.cookie(COOKIE_DE_SESSAO.nome, entrada.token, { ...COOKIE_DE_SESSAO.opcoes, maxAge: SESSAO_HORAS * 3600 * 1000 });
    return entrada.conta;
  }
}
