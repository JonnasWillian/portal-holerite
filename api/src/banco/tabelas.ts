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

export type ResultadoDeAuditoria = 'sucesso' | 'falha';
export type TipoDeAtor = 'funcionario' | 'rh' | 'administrador' | 'sistema' | 'anonimo';

/** Tabela de empresa (RLS), só de inclusão: o app tem SELECT e INSERT, nunca UPDATE nem DELETE. */
export interface TabelaRegistroAcesso {
  empresa_id: string;
  id: Generated<string>;
  ocorrido_em: Generated<Date>;
  evento: string;
  resultado: ResultadoDeAuditoria;
  ator_tipo: TipoDeAtor;
  ator_id: string | null;
  alvo_tipo: string | null;
  alvo_id: string | null;
  ip: string | null;
}

/** Tabela da plataforma (fora do RLS), só de inclusão e só do admin_plataforma (ADR-007). */
export interface TabelaAuditoriaAdministrador {
  id: Generated<string>;
  ocorrido_em: Generated<Date>;
  operador: string;
  acao: string;
  resultado: ResultadoDeAuditoria;
  simulacao: boolean;
  empresa_id: string | null;
}

export interface Tabelas {
  empresa: TabelaEmpresa;
  tarefa: TabelaTarefa;
  registro_acesso: TabelaRegistroAcesso;
  auditoria_administrador: TabelaAuditoriaAdministrador;
}
