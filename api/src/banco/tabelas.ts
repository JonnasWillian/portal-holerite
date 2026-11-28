import type { Generated } from 'kysely';

/** Tabelas da plataforma (fora do RLS, lista fechada em catalogo.ts). */
export interface TabelaEmpresa {
  id: Generated<string>;
  subdominio: string;
  nome: string;
  situacao: Generated<'ativa' | 'suspensa'>;
  criada_em: Generated<Date>;
}

/** Só ids e a empresa: nenhum dado pessoal (plano técnico, 1.1). */
export interface TabelaTarefa {
  id: Generated<string>;
  empresa_id: string;
  tipo: string;
  referencia_id: string | null;
  situacao: Generated<'pendente' | 'concluida' | 'falhou'>;
  tentativas: Generated<number>;
  disponivel_em: Generated<Date>;
  criada_em: Generated<Date>;
  concluida_em: Date | null;
}

export interface Tabelas {
  empresa: TabelaEmpresa;
  tarefa: TabelaTarefa;
}
