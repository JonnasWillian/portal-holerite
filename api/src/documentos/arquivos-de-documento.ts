import { Injectable } from '@nestjs/common';
import type { Trx } from '../banco/index.js';

/**
 * Onde fica o conteúdo do PDF (ADR-009). No piloto, no PostgreSQL; a troca por armazenamento de
 * objetos é uma nova implementação desta interface. Sempre dentro da transação da empresa.
 */
export interface ArquivosDeDocumento {
  gravar(trx: Trx, empresaId: string, documentoId: string, conteudo: Buffer): Promise<void>;
  ler(trx: Trx, documentoId: string): Promise<Buffer | null>;
  apagar(trx: Trx, documentoId: string): Promise<void>;
}

export const ARQUIVOS_DE_DOCUMENTO = Symbol('ARQUIVOS_DE_DOCUMENTO');

/** Tabela documento_arquivo, com RLS: o arquivo de outra empresa não existe para esta transação. */
@Injectable()
export class ArquivosNoPostgres implements ArquivosDeDocumento {
  async gravar(trx: Trx, empresaId: string, documentoId: string, conteudo: Buffer): Promise<void> {
    await trx.insertInto('documento_arquivo').values({ empresa_id: empresaId, documento_id: documentoId, conteudo }).execute();
  }

  async ler(trx: Trx, documentoId: string): Promise<Buffer | null> {
    const linha = await trx.selectFrom('documento_arquivo').select('conteudo').where('documento_id', '=', documentoId).executeTakeFirst();
    return linha?.conteudo ?? null;
  }

  async apagar(trx: Trx, documentoId: string): Promise<void> {
    await trx.deleteFrom('documento_arquivo').where('documento_id', '=', documentoId).execute();
  }
}
