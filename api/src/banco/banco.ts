import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'kysely';
import { CONFIG, type Config } from '../config/config.js';
import { criarKysely } from './conexao.js';

/**
 * Único dono do pool da aplicação. A T19 acrescenta aqui `comEmpresa(empresaId, trx => ...)`,
 * que passa a ser o único caminho para consultar dados.
 */
@Injectable()
export class Banco implements OnModuleDestroy {
  private readonly db;

  constructor(@Inject(CONFIG) config: Config) {
    this.db = criarKysely(config.databaseUrlApp);
  }

  async verificarConexao(): Promise<void> {
    await sql`select 1`.execute(this.db);
  }

  async onModuleDestroy(): Promise<void> {
    await this.db.destroy();
  }
}
