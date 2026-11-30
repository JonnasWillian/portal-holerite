// Só desenvolvimento e CI. Na produção, quem cria o papel dono e define as senhas é o DevOps.
// Uso: node dist/banco/preparar-banco-local.js
// Lê DATABASE_URL_SUPERUSUARIO, DATABASE_URL_DONO e DATABASE_URL_APP. É idempotente:
//   1. cria (ou atualiza a senha de) o papel dono, com CREATEROLE, e o torna dono do banco;
//   2. aplica as migrações com o dono;
//   3. define a senha do papel app, criado pela migração, com o dono.
import pg from 'pg';
import { migrar } from './migrador.js';

function obrigatoria(nome: string): URL {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente obrigatória ausente: ${nome}`);
  return new URL(valor);
}

async function comCliente(url: URL, fn: (c: pg.Client) => Promise<void>): Promise<void> {
  const cliente = new pg.Client({ connectionString: url.toString() });
  await cliente.connect();
  try {
    await fn(cliente);
  } finally {
    await cliente.end();
  }
}

async function preparar(): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('banco:preparar não roda em produção');
  const superusuario = obrigatoria('DATABASE_URL_SUPERUSUARIO');
  const dono = obrigatoria('DATABASE_URL_DONO');
  const app = obrigatoria('DATABASE_URL_APP');
  if (decodeURIComponent(app.username) !== 'app') throw new Error('DATABASE_URL_APP precisa usar o papel app');

  const nomeDono = decodeURIComponent(dono.username);
  const banco = decodeURIComponent(dono.pathname.slice(1));
  await comCliente(superusuario, async (c) => {
    const papel = c.escapeIdentifier(nomeDono);
    const senha = c.escapeLiteral(decodeURIComponent(dono.password));
    const { rowCount } = await c.query('select 1 from pg_roles where rolname = $1', [nomeDono]);
    await c.query(
      rowCount
        ? `alter role ${papel} with login createrole password ${senha}`
        : `create role ${papel} with login createrole password ${senha}`,
    );
    // Dono do banco é dono do schema public (pg_database_owner), então pode criar as tabelas.
    await c.query(`alter database ${c.escapeIdentifier(banco)} owner to ${papel}`);
  });

  const resultado = await migrar(dono.toString(), 'latest');
  if (resultado.comando !== 'status') {
    for (const m of resultado.aplicadas) console.log(`↑ ${m.nome}`);
  }

  await comCliente(dono, async (c) => {
    await c.query(`alter role app with password ${c.escapeLiteral(decodeURIComponent(app.password))}`);
  });
  console.log('Banco local pronto: papéis dono e app, migrações aplicadas.');
}

try {
  await preparar();
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
}
