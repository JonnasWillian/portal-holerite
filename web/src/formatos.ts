import type { Holerite } from './api';
import { TEXTOS } from './textos';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

/** "2026-11" → "Novembro de 2026" (design 5.6). */
export function competenciaPorExtenso(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  const nome = MESES[Number(mes) - 1];
  return nome ? `${nome} de ${ano}` : competencia;
}

/** Rótulo do tipo; tipo desconhecido usa o rótulo vindo do índice (design 5.6). */
export function rotuloDoTipo(holerite: Pick<Holerite, 'tipo' | 'tipoRotulo'>): string {
  return TEXTOS.tipos[holerite.tipo] ?? holerite.tipoRotulo;
}

/** Agrupa por ano mantendo a ordem recebida da API (mais recente primeiro). */
export function agruparPorAno(itens: readonly Holerite[]): { ano: string; itens: Holerite[] }[] {
  const grupos: { ano: string; itens: Holerite[] }[] = [];
  for (const item of itens) {
    const ano = item.competencia.slice(0, 4);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.ano === ano) ultimo.itens.push(item);
    else grupos.push({ ano, itens: [item] });
  }
  return grupos;
}

/** Nome do arquivo baixado quando a API não informar: sem nome nem CPF. */
export function nomePadraoDoArquivo(holerite: Pick<Holerite, 'competencia' | 'tipo'>): string {
  return `holerite-${holerite.competencia}-${holerite.tipo}.pdf`;
}
