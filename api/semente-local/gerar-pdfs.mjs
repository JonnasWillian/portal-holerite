// Gera os PDFs fictícios da semente local (T4). Uso: node api/semente-local/gerar-pdfs.mjs
// Dados inventados, sem nenhuma pessoa real. Os arquivos gerados ficam versionados em holerites/.
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = join(dirname(fileURLToPath(import.meta.url)), 'holerites');

const HOLERITES = [
  { arquivo: 'horizon-2026-11-decimo-terceiro-1.pdf', empresa: 'Horizon', pessoa: 'Ana Exemplo', competencia: '11/2026', tipo: '13º salário - 1ª parcela', bruto: '1.500,00', descontos: '0,00', liquido: '1.500,00' },
  { arquivo: 'horizon-2026-11-mensal.pdf', empresa: 'Horizon', pessoa: 'Ana Exemplo', competencia: '11/2026', tipo: 'Mensal', bruto: '3.000,00', descontos: '450,00', liquido: '2.550,00' },
  { arquivo: 'horizon-2025-12-decimo-terceiro-2.pdf', empresa: 'Horizon', pessoa: 'Ana Exemplo', competencia: '12/2025', tipo: '13º salário - 2ª parcela', bruto: '1.500,00', descontos: '225,00', liquido: '1.275,00' },
  { arquivo: 'demo-2026-10-mensal.pdf', empresa: 'Empresa Demonstração', pessoa: 'Bruno Exemplo', competencia: '10/2026', tipo: 'Mensal', bruto: '2.800,00', descontos: '400,00', liquido: '2.400,00' },
];

/** Texto em WinAnsi (latin1), com \, ( e ) escapados. */
function texto(s) {
  return s.replace(/[\\()]/g, (c) => `\\${c}`);
}

function pdf(h) {
  const linhas = [
    ['F2', 16, 'HOLERITE FICTÍCIO - DADOS DE TESTE'],
    ['F1', 11, `Empresa: ${h.empresa} (exemplo)`],
    ['F1', 11, `Funcionário(a): ${h.pessoa} - Matrícula 1001`],
    ['F1', 11, `Competência: ${h.competencia} - ${h.tipo}`],
    ['F1', 11, ''],
    ['F1', 11, `Total de proventos: R$ ${h.bruto}`],
    ['F1', 11, `Total de descontos: R$ ${h.descontos}`],
    ['F2', 12, `Líquido a receber: R$ ${h.liquido}`],
    ['F1', 9, ''],
    ['F1', 9, 'Documento gerado só para testes do portal. Nenhum valor é real.'],
  ];
  let y = 780;
  const fluxo = linhas
    .map(([fonte, tamanho, t]) => {
      const cmd = `BT /${fonte} ${tamanho} Tf 56 ${y} Td (${texto(t)}) Tj ET`;
      y -= tamanho + 12;
      return cmd;
    })
    .join('\n');
  const conteudo = Buffer.from(fluxo, 'latin1');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    null,
  ];
  const partes = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const deslocamentos = [];
  let tamanho = partes[0].length;
  objetos.forEach((obj, i) => {
    deslocamentos.push(tamanho);
    const corpo =
      obj === null
        ? Buffer.concat([Buffer.from(`${i + 1} 0 obj\n<< /Length ${conteudo.length} >>\nstream\n`, 'latin1'), conteudo, Buffer.from('\nendstream\nendobj\n', 'latin1')])
        : Buffer.from(`${i + 1} 0 obj\n${obj}\nendobj\n`, 'latin1');
    partes.push(corpo);
    tamanho += corpo.length;
  });
  const xref = [
    'xref',
    `0 ${objetos.length + 1}`,
    '0000000000 65535 f ',
    ...deslocamentos.map((d) => `${String(d).padStart(10, '0')} 00000 n `),
    'trailer',
    `<< /Size ${objetos.length + 1} /Root 1 0 R >>`,
    'startxref',
    String(tamanho),
    '%%EOF',
    '',
  ].join('\n');
  partes.push(Buffer.from(xref, 'latin1'));
  return Buffer.concat(partes);
}

mkdirSync(pasta, { recursive: true });
for (const h of HOLERITES) writeFileSync(join(pasta, h.arquivo), pdf(h));
