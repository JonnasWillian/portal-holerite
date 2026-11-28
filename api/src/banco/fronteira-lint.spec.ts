import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Garante que a regra de lint da fronteira do banco continua reprovando o import proibido.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const eslint = new ESLint({ cwd: raiz });

async function errosDeImport(codigo: string, arquivo: string): Promise<string[]> {
  const [resultado] = await eslint.lintText(codigo, { filePath: path.join(raiz, arquivo) });
  return resultado.messages.filter((m) => m.ruleId === 'no-restricted-imports').map((m) => m.message);
}

describe('fronteira do módulo banco (lint)', () => {
  it.each([
    ["import pg from 'pg';", 'pacote pg'],
    ["import { criarKysely } from '../banco/conexao.js';", 'arquivo interno do banco'],
    ["import { migrar } from '../../banco/migrador.js';", 'arquivo interno do banco, mais fundo'],
  ])('reprova fora de src/banco: %s (%s)', async (codigo) => {
    const erros = await errosDeImport(`${codigo}\nexport {};\n`, 'api/src/funcionarios/exemplo.ts');
    expect(erros).toHaveLength(1);
  });

  it('aceita a entrada pública do banco fora de src/banco', async () => {
    const erros = await errosDeImport(
      "import { Banco } from '../banco/index.js';\nexport { Banco };\n",
      'api/src/funcionarios/exemplo.ts',
    );
    expect(erros).toEqual([]);
  });

  it('aceita pg dentro de src/banco', async () => {
    const erros = await errosDeImport("import pg from 'pg';\nexport { pg };\n", 'api/src/banco/outro.ts');
    expect(erros).toEqual([]);
  });
});
