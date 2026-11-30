/**
 * Dados da simulação da API (T6). TODOS FICTÍCIOS: nenhuma pessoa, CPF ou holerite real.
 * Só existem no servidor de desenvolvimento com API_SIMULADA=1; nunca entram no build da interface.
 * As contas espelham a semente local proposta para a T3/T4 (3 holerites na horizon, 1 na demo),
 * para o mesmo E2E rodar contra a API real trocando só a configuração.
 */

export type SituacaoEmpresa = 'ativa' | 'suspensa';

export interface EmpresaSimulada {
  subdominio: string;
  nome: string;
  logoUrl: string | null;
  situacao: SituacaoEmpresa;
}

export interface HoleriteSimulado {
  id: string;
  competencia: string;
  tipo: string;
  tipoRotulo: string;
}

export interface ContaSimulada {
  id: string;
  subdominio: string;
  matricula: string;
  cpf: string;
  /** E-mail para entrar (T3c); só a 1001 da horizon tem, como na semente local. */
  email: string | null;
  senha: string;
  desativada: boolean;
  holerites: HoleriteSimulado[];
}

/** Logo fictício (só símbolo e a palavra "Logo"), para exercitar a área do logo no cabeçalho. */
const LOGO_FICTICIO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="32" viewBox="0 0 120 32">' +
      '<rect width="32" height="32" rx="8" fill="#4A5160"/>' +
      '<path d="M8 21l8-10 8 10" fill="none" stroke="#fff" stroke-width="3"/>' +
      '<text x="40" y="22" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#1A1D23">Logo</text>' +
      '</svg>',
  );

export const EMPRESAS: readonly EmpresaSimulada[] = [
  { subdominio: 'horizon', nome: 'Horizon', logoUrl: LOGO_FICTICIO, situacao: 'ativa' },
  { subdominio: 'demo', nome: 'Empresa Demonstração', logoUrl: null, situacao: 'ativa' },
  { subdominio: 'suspensa', nome: 'Empresa Suspensa Fictícia', logoUrl: null, situacao: 'suspensa' },
];

/** Senhas fictícias, só da simulação. */
export const SENHA_HORIZON = 'senha-ficticia-horizon';
export const SENHA_DEMO = 'senha-ficticia-demo';

/** O mesmo CPF e a mesma matrícula nas duas empresas, com senhas diferentes (CA15). */
export const CPF_FICTICIO = '111.444.777-35';

/** E-mail fictício da 1001 da horizon: o mesmo SEMENTE_RH_EMAIL que o CI usa na semente local. */
export const EMAIL_FICTICIO = 'rh@exemplo.test';

export const CONTAS: readonly ContaSimulada[] = [
  {
    id: 'c-horizon-1001',
    subdominio: 'horizon',
    matricula: '1001',
    cpf: '11144477735',
    email: EMAIL_FICTICIO,
    senha: SENHA_HORIZON,
    desativada: false,
    holerites: [
      { id: '6f1d2c3a-0001-4a7b-9c1d-000000000001', competencia: '2026-11', tipo: 'decimo-terceiro-1', tipoRotulo: '13º salário – 1ª parcela' },
      { id: '6f1d2c3a-0001-4a7b-9c1d-000000000002', competencia: '2026-11', tipo: 'mensal', tipoRotulo: 'Mensal' },
      { id: '6f1d2c3a-0001-4a7b-9c1d-000000000003', competencia: '2025-12', tipo: 'decimo-terceiro-2', tipoRotulo: '13º salário – 2ª parcela' },
    ],
  },
  {
    id: 'c-horizon-2002',
    subdominio: 'horizon',
    matricula: '2002',
    cpf: '52998224725',
    email: null,
    senha: SENHA_HORIZON,
    desativada: true,
    holerites: [],
  },
  {
    id: 'c-horizon-3003',
    subdominio: 'horizon',
    matricula: '3003',
    cpf: '39053344705',
    email: null,
    senha: SENHA_HORIZON,
    desativada: false,
    holerites: [],
  },
  {
    id: 'c-demo-1001',
    subdominio: 'demo',
    matricula: '1001',
    cpf: '11144477735',
    email: null,
    senha: SENHA_DEMO,
    desativada: false,
    holerites: [
      { id: '6f1d2c3a-0002-4a7b-9c1d-000000000001', competencia: '2026-10', tipo: 'mensal', tipoRotulo: 'Mensal' },
    ],
  },
];

/** Ordem de exibição dentro da mesma competência (design F-10, item 5). */
const ORDEM_DO_TIPO = ['decimo-terceiro-2', 'decimo-terceiro-1', 'mensal', 'adiantamento'];

/** Ordena como a API deve devolver: competência decrescente; na mesma, pela ordem do tipo. */
export function ordenarHolerites(itens: readonly HoleriteSimulado[]): HoleriteSimulado[] {
  const posicao = (tipo: string) => {
    const i = ORDEM_DO_TIPO.indexOf(tipo);
    return i === -1 ? ORDEM_DO_TIPO.length : i;
  };
  return [...itens].sort((a, b) =>
    a.competencia === b.competencia ? posicao(a.tipo) - posicao(b.tipo) : b.competencia.localeCompare(a.competencia),
  );
}

/** PDF mínimo e válido (1 página, texto ASCII), determinístico para comparar byte a byte (CA3). */
export function pdfFicticio(empresa: string, holerite: HoleriteSimulado): Buffer {
  const texto = `Holerite FICTICIO - ${empresa} - ${holerite.competencia} - ${holerite.tipo}`.replace(/[^\x20-\x7e]/g, '?');
  const conteudo = `BT /F1 14 Tf 40 780 Td (${texto.replace(/[()\\]/g, '\\$&')}) Tj ET`;
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((corpo, i) => {
    posicoes.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${corpo}\nendobj\n`;
  });
  const inicioXref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  pdf += posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
