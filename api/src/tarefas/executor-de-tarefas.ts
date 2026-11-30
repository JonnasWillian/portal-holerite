import { Logger } from '@nestjs/common';

/**
 * Laço do executor de tarefas em segundo plano: chama `executarProxima` em sequência enquanto
 * houver tarefa e espera `intervaloMs` quando a fila está vazia ou dá erro. `parar()` termina a
 * tarefa em andamento antes de encerrar (desligamento limpo).
 */
export class ExecutorDeTarefas {
  private readonly logger = new Logger('ExecutorDeTarefas');
  private rodando = false;
  private laco: Promise<void> | null = null;
  private acordar: (() => void) | null = null;

  constructor(
    /** Devolve true se executou uma tarefa, false se não havia tarefa disponível. */
    private readonly executarProxima: () => Promise<boolean>,
    private readonly intervaloMs = 1000,
  ) {}

  iniciar(): void {
    if (this.rodando) return;
    this.rodando = true;
    this.laco = this.rodar();
  }

  async parar(): Promise<void> {
    this.rodando = false;
    this.acordar?.();
    await this.laco;
    this.laco = null;
  }

  private async rodar(): Promise<void> {
    while (this.rodando) {
      let executou = false;
      try {
        executou = await this.executarProxima();
      } catch (erro) {
        this.logger.error(`falha ao buscar ou registrar tarefa: ${erro instanceof Error ? erro.name : typeof erro}`);
      }
      if (!executou && this.rodando) await this.esperar();
    }
  }

  private esperar(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, this.intervaloMs);
      this.acordar = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
}
