// Entrada pública do módulo banco: fora de src/banco, importe só daqui.
export { Banco, type EmpresaDoEndereco } from './banco.js';
export { BancoModule } from './banco.module.js';
export { EmpresaInvalidaError, enfileirarTarefa, type Trx } from './com-empresa.js';
export type { Manipulador, OpcoesDoExecutor, ResultadoDaTarefa, TarefaEmExecucao } from './tarefas.js';
export {
  type ExecutorDoAdministrador,
  type NovaAcaoDoAdministrador,
  type NovoRegistroDeAcesso,
  RegistroDeAuditoriaInvalidoError,
  registrarAcaoDoAdministrador,
  registrarAcesso,
} from './auditoria.js';
