import { Logger } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ExecutorDeTarefas } from './executor-de-tarefas.js';

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('ExecutorDeTarefas', () => {
  beforeAll(() => Logger.overrideLogger(false));
  afterAll(() => Logger.overrideLogger(['log', 'error', 'warn']));

  it('executa em sequência enquanto há tarefa e espera quando a fila esvazia', async () => {
    const fila = [true, true, true];
    let chamadas = 0;
    const executor = new ExecutorDeTarefas(async () => {
      chamadas++;
      return fila.shift() ?? false;
    }, 60_000);

    executor.iniciar();
    await esperar(20);
    await executor.parar();

    // 3 tarefas e uma consulta vazia; depois fica esperando, e parar() acorda e encerra.
    expect(chamadas).toBe(4);
  });

  it('um erro não derruba o laço', async () => {
    let chamadas = 0;
    const executor = new ExecutorDeTarefas(async () => {
      chamadas++;
      if (chamadas === 1) throw new Error('banco fora do ar');
      return false;
    }, 5);

    executor.iniciar();
    await esperar(30);
    await executor.parar();

    expect(chamadas).toBeGreaterThan(1);
  });

  it('parar() espera a tarefa em andamento terminar', async () => {
    let terminou = false;
    const executor = new ExecutorDeTarefas(async () => {
      await esperar(30);
      terminou = true;
      return false;
    }, 60_000);

    executor.iniciar();
    await esperar(5);
    await executor.parar();

    expect(terminou).toBe(true);
  });
});
