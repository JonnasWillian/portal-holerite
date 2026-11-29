import { describe, expect, it } from 'vitest';
import { nomeDoArquivo } from './api';
import { agruparPorAno, competenciaPorExtenso, nomePadraoDoArquivo, rotuloDoTipo } from './formatos';

describe('formatos', () => {
  it.each([
    ['2026-11', 'Novembro de 2026'],
    ['2026-02', 'Fevereiro de 2026'],
    ['2025-03', 'Março de 2025'],
    ['2026-13', '2026-13'],
  ])('competência %s → %s', (entrada, esperado) => {
    expect(competenciaPorExtenso(entrada)).toBe(esperado);
  });

  it('usa o rótulo da especificação para os tipos conhecidos e o do índice para os outros', () => {
    expect(rotuloDoTipo({ tipo: 'mensal', tipoRotulo: 'MENSAL' })).toBe('Mensal');
    expect(rotuloDoTipo({ tipo: 'decimo-terceiro-2', tipoRotulo: '' })).toBe('13º salário – 2ª parcela');
    expect(rotuloDoTipo({ tipo: 'ferias', tipoRotulo: 'Férias' })).toBe('Férias');
  });

  it('agrupa por ano mantendo a ordem recebida', () => {
    const item = (id: string, competencia: string) => ({ id, competencia, tipo: 'mensal', tipoRotulo: 'Mensal' });
    const grupos = agruparPorAno([item('a', '2026-11'), item('b', '2026-01'), item('c', '2025-12')]);
    expect(grupos.map((g) => [g.ano, g.itens.map((i) => i.id)])).toEqual([
      ['2026', ['a', 'b']],
      ['2025', ['c']],
    ]);
  });

  it('nome do arquivo: o da API ou o padrão, sem nome nem CPF', () => {
    expect(nomeDoArquivo('attachment; filename="holerite-2026-11-mensal.pdf"')).toBe('holerite-2026-11-mensal.pdf');
    expect(nomeDoArquivo(null)).toBeNull();
    expect(nomePadraoDoArquivo({ competencia: '2026-11', tipo: 'mensal' })).toBe('holerite-2026-11-mensal.pdf');
  });
});
