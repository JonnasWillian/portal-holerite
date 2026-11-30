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

/** Tabelas de empresa (RLS pela empresa da transação). */
export interface TabelaFuncionario {
  empresa_id: string;
  id: Generated<string>;
  nome: string;
  cpf: string;
  matricula: string;
  email: string | null;
  senha_hash: string | null;
  situacao: Generated<'ativo' | 'desativado'>;
  criado_em: Generated<Date>;
}

export interface TabelaUsuarioRh {
  empresa_id: string;
  id: Generated<string>;
  nome: string;
  email: string;
  senha_hash: string;
  situacao: Generated<'ativo' | 'desativado'>;
  criado_em: Generated<Date>;
}

export interface TabelaSessao {
  empresa_id: string;
  token_hash: string;
  tipo: 'funcionario' | 'rh';
  funcionario_id: string | null;
  usuario_rh_id: string | null;
  criada_em: Generated<Date>;
  expira_em: Date;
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

export interface TabelaDocumento {
  empresa_id: string;
  id: Generated<string>;
  funcionario_id: string;
  competencia: string;
  tipo: string;
  tipo_rotulo: string;
  sha256: string;
  tamanho_bytes: number;
  publicado_em: Date | null;
  criado_em: Generated<Date>;
}

export interface TabelaDocumentoArquivo {
  empresa_id: string;
  documento_id: string;
  conteudo: Buffer;
}

export interface Tabelas {
  empresa: TabelaEmpresa;
  tarefa: TabelaTarefa;
  funcionario: TabelaFuncionario;
  usuario_rh: TabelaUsuarioRh;
  sessao: TabelaSessao;
  registro_acesso: TabelaRegistroAcesso;
  auditoria_administrador: TabelaAuditoriaAdministrador;
  documento: TabelaDocumento;
  documento_arquivo: TabelaDocumentoArquivo;
}
