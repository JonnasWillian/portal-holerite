import { Body, Controller, Delete, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { COOKIE_DE_SESSAO } from '../config/config.js';
import { empresaDaRequisicao } from '../empresa-pelo-endereco/resolver-empresa.js';
import { ProblemaHttp } from '../http/problema.js';
import { lerCookie } from './cookie.js';
import { ACESSO_DESATIVADO, CREDENCIAIS_INVALIDAS, requisicaoInvalida, TIPO_DE_CONTEUDO } from './respostas.js';
import { SessaoGuard, sessaoDaRequisicao } from './sessao.guard.js';
import { type ResultadoDeEntrada, SESSAO_HORAS, Sessoes, type TipoDeConta } from './sessoes.js';

/** Contrato do Front-end (Sessao): só o perfil. O nome não entra, porque o esquema é fechado. */
interface Sessao {
  perfil: TipoDeConta;
}

function lerCorpo(req: Request, corpo: unknown, campos: { nome: string; vazio: string }[]): Record<string, string> {
  if (!req.is('application/json')) throw new ProblemaHttp(TIPO_DE_CONTEUDO);
  const dados = (typeof corpo === 'object' && corpo !== null ? corpo : {}) as Record<string, unknown>;
  const erros = campos
    .filter((c) => typeof dados[c.nome] !== 'string' || (dados[c.nome] as string).trim() === '')
    .map((c) => ({ campo: c.nome, mensagem: c.vazio }));
  if (erros.length) throw new ProblemaHttp(requisicaoInvalida(erros));
  return Object.fromEntries(campos.map((c) => [c.nome, dados[c.nome] as string]));
}

@Controller('sessao')
export class SessaoController {
  constructor(private readonly sessoes: Sessoes) {}

  /** F-02: funcionário entra com CPF, matrícula ou e-mail (contrato do Front-end, POST /api/sessao). */
  @Post()
  @HttpCode(200)
  async entrarFuncionario(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() corpo: unknown): Promise<Sessao> {
    const { identificador, senha } = lerCorpo(req, corpo, [
      { nome: 'identificador', vazio: 'Informe seu CPF, sua matrícula ou seu e-mail.' },
      { nome: 'senha', vazio: 'Informe sua senha.' },
    ]);
    return this.abrir(req, res, await this.sessoes.entrarFuncionario(empresaDaRequisicao(res).id, identificador, senha));
  }

  /** R-01: RH entra com e-mail. Fora do contrato da T6. Sem verificação em duas etapas até a T15. */
  @Post('rh')
  @HttpCode(200)
  async entrarRh(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() corpo: unknown): Promise<Sessao> {
    const { email, senha } = lerCorpo(req, corpo, [
      { nome: 'email', vazio: 'Informe seu e-mail.' },
      { nome: 'senha', vazio: 'Informe sua senha.' },
    ]);
    return this.abrir(req, res, await this.sessoes.entrarRh(empresaDaRequisicao(res).id, email, senha));
  }

  @Get()
  @UseGuards(SessaoGuard)
  consultar(@Res({ passthrough: true }) res: Response): Sessao {
    return { perfil: sessaoDaRequisicao(res).tipo };
  }

  /** Sair: idempotente, sempre 204. */
  @Delete()
  @HttpCode(204)
  async sair(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessoes.encerrar(empresaDaRequisicao(res).id, lerCookie(req.headers.cookie, COOKIE_DE_SESSAO.nome));
    res.clearCookie(COOKIE_DE_SESSAO.nome, COOKIE_DE_SESSAO.opcoes);
  }

  private async abrir(req: Request, res: Response, entrada: ResultadoDeEntrada): Promise<Sessao> {
    if (entrada.resultado === 'credenciais_invalidas') throw new ProblemaHttp(CREDENCIAIS_INVALIDAS);
    if (entrada.resultado === 'conta_desativada') throw new ProblemaHttp(ACESSO_DESATIVADO);
    // Uma sessão anterior neste navegador é encerrada: cada entrada abre um token novo.
    await this.sessoes.encerrar(empresaDaRequisicao(res).id, lerCookie(req.headers.cookie, COOKIE_DE_SESSAO.nome));
    res.cookie(COOKIE_DE_SESSAO.nome, entrada.token, { ...COOKIE_DE_SESSAO.opcoes, maxAge: SESSAO_HORAS * 3600 * 1000 });
    return { perfil: entrada.conta.tipo };
  }
}
