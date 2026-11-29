import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { Banco } from '../banco/index.js';
import { ARQUIVOS_DE_DOCUMENTO, type ArquivosDeDocumento } from './arquivos-de-documento.js';

export interface ItemDaLista {
  id: string;
  competencia: string;
  tipo: string;
  tipoRotulo: string;
}

export interface Pdf {
  competencia: string;
  tipo: string;
  conteudo: Buffer;
}

/** Na mesma competência, a ordem do contrato (F-10); tipos desconhecidos vêm depois. */
const ORDEM_DOS_TIPOS = ['decimo-terceiro-2', 'decimo-terceiro-1', 'mensal', 'adiantamento'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ArquivoCorrompidoError extends Error {
  constructor(readonly documentoId: string) {
    super('O conteúdo do PDF não confere com o hash gravado');
    this.name = 'ArquivoCorrompidoError';
  }
}

/**
 * Holerites do próprio funcionário (CA2, CA3, CA4). Tudo dentro de comEmpresa, com a empresa do
 * endereço, e sempre filtrado pelo funcionário da sessão: o holerite de outra pessoa ou de outra
 * empresa simplesmente não é encontrado.
 */
@Injectable()
export class Holerites {
  constructor(
    private readonly banco: Banco,
    @Inject(ARQUIVOS_DE_DOCUMENTO) private readonly arquivos: ArquivosDeDocumento,
  ) {}

  listar(empresaId: string, funcionarioId: string): Promise<ItemDaLista[]> {
    return this.banco.comEmpresa(empresaId, (trx) =>
      trx
        .selectFrom('documento')
        .select(['id', 'competencia', 'tipo', 'tipo_rotulo as tipoRotulo'])
        .where('funcionario_id', '=', funcionarioId)
        .where('publicado_em', 'is not', null)
        .orderBy('competencia', 'desc')
        .orderBy(sql`array_position(${sql.val(ORDEM_DOS_TIPOS)}::text[], tipo)`, sql`asc nulls last`)
        .orderBy('tipo')
        .orderBy('criado_em', 'desc')
        .execute(),
    );
  }

  /** null para inexistente, não publicado, de outro funcionário ou de outra empresa (CA4, CA14). */
  async abrir(empresaId: string, funcionarioId: string, documentoId: string): Promise<Pdf | null> {
    if (!UUID.test(documentoId)) return null;
    return this.banco.comEmpresa(empresaId, async (trx) => {
      const documento = await trx
        .selectFrom('documento')
        .select(['competencia', 'tipo', 'sha256'])
        .where('id', '=', documentoId)
        .where('funcionario_id', '=', funcionarioId)
        .where('publicado_em', 'is not', null)
        .executeTakeFirst();
      if (!documento) return null;
      const conteudo = await this.arquivos.ler(trx, documentoId);
      if (!conteudo) return null;
      // CA3: o que sai é o que foi gravado. Um conteúdo alterado no banco não é entregue.
      if (createHash('sha256').update(conteudo).digest('hex') !== documento.sha256) throw new ArquivoCorrompidoError(documentoId);
      return { competencia: documento.competencia, tipo: documento.tipo, conteudo };
    });
  }
}
