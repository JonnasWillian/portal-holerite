import { Logger } from '@nestjs/common';
import { type ControlledTransaction, type Kysely, sql } from 'kysely';
import { definirEmpresaNaTransacao, restringir, type Trx } from './com-empresa.js';
import type { Tabelas } from './tabelas.js';

export interface TarefaEmExecucao {
  id: string;
  empresaId: string;
  tipo: string;
  referenciaId: string | null;
  /** Quantas vezes já falhou antes desta execução. */
  tentativas: number;
}

/** Roda dentro da empresa da tarefa: o trx já tem a empresa definida. */
export type Manipulador = (trx: Trx, tarefa: TarefaEmExecucao) => Promise<void>;

export interface OpcoesDoExecutor {
  maxTentativas?: number;
  esperaBaseSegundos?: number;
  esperaMaximaSegundos?: number;
}

export type ResultadoDaTarefa =
  | { id: string; situacao: 'concluida' }
  | { id: string; situacao: 'reagendada'; tentativas: number }
  | { id: string; situacao: 'falhou'; tentativas: number };

const logger = new Logger('Tarefas');

/**
 * Pega a próxima tarefa pendente de uma empresa ativa (FOR UPDATE SKIP LOCKED, então dois
 * executores não pegam a mesma) e roda o manipulador dentro da empresa da linha, na mesma
 * transação. Se o processo cair no meio, a transação é desfeita e a tarefa volta a ficar livre.
 * Se o manipulador falhar, só o trabalho dele é desfeito (savepoint) e a tarefa é reagendada com
 * espera crescente, até o limite de tentativas. Empresa suspensa deixa a tarefa parada.
 * Devolve null quando não há tarefa disponível.
 */
export async function executarProximaTarefa(
  db: Kysely<Tabelas>,
  manipuladores: Readonly<Record<string, Manipulador>>,
  opcoes: OpcoesDoExecutor = {},
): Promise<ResultadoDaTarefa | null> {
  const { maxTentativas = 5, esperaBaseSegundos = 30, esperaMaximaSegundos = 3600 } = opcoes;
  const trx = await db.startTransaction().execute();
  try {
    const { rows } = await sql<TarefaEmExecucao>`
      select t.id, t.empresa_id as "empresaId", t.tipo, t.referencia_id as "referenciaId", t.tentativas
      from tarefa t
      join empresa e on e.id = t.empresa_id
      where t.situacao = 'pendente' and t.disponivel_em <= now() and e.situacao = 'ativa'
      order by t.disponivel_em, t.id
      limit 1
      for update of t skip locked`.execute(trx);
    const tarefa = rows[0];
    if (!tarefa) {
      await trx.commit().execute();
      return null;
    }

    await definirEmpresaNaTransacao(trx, tarefa.empresaId);
    const resultado = await rodarManipulador(trx, tarefa, manipuladores, {
      maxTentativas,
      esperaBaseSegundos,
      esperaMaximaSegundos,
    });
    await trx.commit().execute();
    return resultado;
  } catch (erro) {
    await trx.rollback().execute();
    throw erro;
  }
}

async function rodarManipulador(
  trx: ControlledTransaction<Tabelas>,
  tarefa: TarefaEmExecucao,
  manipuladores: Readonly<Record<string, Manipulador>>,
  opcoes: Required<OpcoesDoExecutor>,
): Promise<ResultadoDaTarefa> {
  const comPonto = await trx.savepoint('manipulador').execute();
  try {
    const manipulador = manipuladores[tarefa.tipo];
    if (!manipulador) throw new Error(`Nenhum manipulador para o tipo ${tarefa.tipo}`);
    await manipulador(restringir(comPonto), tarefa);
    await comPonto.releaseSavepoint('manipulador').execute();
  } catch (erro) {
    await comPonto.rollbackToSavepoint('manipulador').execute();
    return registrarFalha(trx, tarefa, erro, opcoes);
  }

  await trx
    .updateTable('tarefa')
    .set({ situacao: 'concluida', concluida_em: sql<Date>`now()` })
    .where('id', '=', tarefa.id)
    .execute();
  return { id: tarefa.id, situacao: 'concluida' };
}

async function registrarFalha(
  trx: ControlledTransaction<Tabelas>,
  tarefa: TarefaEmExecucao,
  erro: unknown,
  { maxTentativas, esperaBaseSegundos, esperaMaximaSegundos }: Required<OpcoesDoExecutor>,
): Promise<ResultadoDaTarefa> {
  const tentativas = tarefa.tentativas + 1;
  const desistir = tentativas >= maxTentativas;
  const espera = Math.min(esperaBaseSegundos * 2 ** (tentativas - 1), esperaMaximaSegundos);
  await trx
    .updateTable('tarefa')
    .set({
      tentativas,
      situacao: desistir ? 'falhou' : 'pendente',
      disponivel_em: sql<Date>`now() + make_interval(secs => ${espera})`,
    })
    .where('id', '=', tarefa.id)
    .execute();

  // Só o nome do erro: a mensagem de um erro do banco pode conter valores de dados pessoais.
  const nome = erro instanceof Error ? erro.name : typeof erro;
  logger.error(
    `tarefa=${tarefa.id} empresa_id=${tarefa.empresaId} tipo=${tarefa.tipo} tentativa=${tentativas} erro=${nome}` +
      (desistir ? ' situacao=falhou' : ` reagendada_em_s=${espera}`),
  );
  return desistir
    ? { id: tarefa.id, situacao: 'falhou', tentativas }
    : { id: tarefa.id, situacao: 'reagendada', tentativas };
}
