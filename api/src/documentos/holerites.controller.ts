import { Controller, Get, Logger, Param, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { SessaoGuard, sessaoDaRequisicao } from '../contas/sessao.guard.js';
import { SESSAO_AUSENTE } from '../contas/respostas.js';
import { empresaDaRequisicao } from '../empresa-pelo-endereco/resolver-empresa.js';
import { type Problema, ProblemaHttp } from '../http/problema.js';
import { ArquivoCorrompidoError, Holerites, type ItemDaLista } from './holerites.js';

/** Corpo único de "não encontrado" (contrato NaoEncontrado): inexistente e alheio são iguais. */
export const NAO_ENCONTRADO: Problema = { type: 'about:blank', title: 'Não encontrado', status: 404 };

const ERRO_INTERNO: Problema = { type: 'about:blank', title: 'Erro interno', status: 500 };

/** Holerite é só do funcionário: a sessão de RH não lista nem abre holerites aqui. */
function funcionarioDaSessao(res: Response): string {
  const sessao = sessaoDaRequisicao(res);
  if (sessao.tipo !== 'funcionario' || !sessao.funcionarioId) throw new ProblemaHttp(SESSAO_AUSENTE);
  return sessao.funcionarioId;
}

@Controller('holerites')
@UseGuards(SessaoGuard)
export class HoleritesController {
  private readonly logger = new Logger('Holerites');

  constructor(private readonly holerites: Holerites) {}

  /** F-10, CA2 e CA9: do mais recente ao mais antigo; sem holerite, lista vazia. */
  @Get()
  async listar(@Res({ passthrough: true }) res: Response): Promise<{ itens: ItemDaLista[] }> {
    const funcionarioId = funcionarioDaSessao(res);
    res.setHeader('Cache-Control', 'no-store');
    return { itens: await this.holerites.listar(empresaDaRequisicao(res).id, funcionarioId) };
  }

  /** CA3 e CA4: o PDF byte a byte; "Abrir" (inline) ou "Baixar" (?download=1). */
  @Get(':id/pdf')
  async pdf(@Param('id') id: string, @Query('download') download: string | undefined, @Res() res: Response): Promise<void> {
    const funcionarioId = funcionarioDaSessao(res);
    const empresa = empresaDaRequisicao(res);
    let pdf;
    try {
      pdf = await this.holerites.abrir(empresa.id, funcionarioId, id);
    } catch (erro) {
      if (!(erro instanceof ArquivoCorrompidoError)) throw erro;
      this.logger.error(`empresa_id=${empresa.id} documento_id=${erro.documentoId} conteúdo não confere com o sha256`);
      throw new ProblemaHttp(ERRO_INTERNO);
    }
    if (!pdf) throw new ProblemaHttp(NAO_ENCONTRADO);

    // Nome sem nome da pessoa nem CPF.
    const nome = `holerite-${pdf.competencia}-${pdf.tipo}.pdf`;
    res
      .status(200)
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download === '1' ? 'attachment' : 'inline'}; filename="${nome}"`,
        'Content-Length': String(pdf.conteudo.length),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .end(pdf.conteudo);
  }
}
