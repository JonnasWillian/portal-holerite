import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { sql } from 'kysely';
import { CONFIG, type Config } from '../config/config.js';
import { comEmpresa, type Trx } from './com-empresa.js';
import { criarKysely } from './conexao.js';
import { executarProximaTarefa, type Manipulador, type OpcoesDoExecutor, type ResultadoDaTarefa } from './tarefas.js';

export interface EmpresaDoEndereco {
  id: string;
  nome: string;
  situacao: 'ativa' | 'suspensa';
}

/**
 * Único dono do pool da aplicação. Dados de empresa só se acessam por `comEmpresa`; o pool nunca
 * sai daqui.
 */
@Injectable()
export class Banco implements OnModuleDestroy {
  private readonly db;

  constructor(@Inject(CONFIG) config: Config) {
    this.db = criarKysely(config.databaseUrlApp);
  }

  /** A empresa vem do subdomínio resolvido no servidor ou da linha da tarefa, nunca da requisição. */
  comEmpresa<T>(empresaId: string, callback: (trx: Trx) => Promise<T>): Promise<T> {
    return comEmpresa(this.db, empresaId, callback);
  }

  executarProximaTarefa(
    manipuladores: Readonly<Record<string, Manipulador>>,
    opcoes?: OpcoesDoExecutor,
  ): Promise<ResultadoDaTarefa | null> {
    return executarProximaTarefa(this.db, manipuladores, opcoes);
  }

  /**
   * Empresa do endereço de acesso. Lê só colunas da plataforma (o app não tem acesso às demais) e
   * roda fora de comEmpresa, porque é ela que diz qual empresa a requisição vai usar.
   */
  async empresaDoEndereco(subdominio: string): Promise<EmpresaDoEndereco | null> {
    const empresa = await this.db
      .selectFrom('empresa')
      .select(['id', 'nome', 'situacao'])
      .where('subdominio', '=', subdominio)
      .executeTakeFirst();
    return empresa ?? null;
  }

  async verificarConexao(): Promise<void> {
    await sql`select 1`.execute(this.db);
  }

  async onModuleDestroy(): Promise<void> {
    await this.db.destroy();
  }
}
