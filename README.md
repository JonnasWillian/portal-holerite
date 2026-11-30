# Portal do colaborador (holerite), multi-tenant

Portal web instalável no celular (PWA) para funcionários de várias empresas clientes consultarem
holerites. Cada empresa é acessada pelo próprio subdomínio.

- Plano aprovado: `/home/jonnas-willian/OpenBot/Shared/planos/2026-11-30-portal-holerite-plano-de-acao.md`
- Stack: TypeScript, NestJS (API), React + Vite (web), Kysely sobre `pg` (PostgreSQL).
- Arquitetura: monólito modular (ADR-001), empresa pelo subdomínio (ADR-008), banco compartilhado com RLS (ADR-007).

## Estrutura

| Pasta | O que é |
|---|---|
| `api/` | API NestJS. Rotas de empresa ficam sob `/api` e exigem subdomínio; `/health` não. Contrato em `api/openapi.yaml`. |
| `api/src/banco/` | Único lugar onde existe o pool do PostgreSQL. Fora daqui, importe só `banco/index.js` (o lint reprova o resto). |
| `api/src/banco/migracoes/` | Migrações Kysely, cada uma com `up` e `down`. |
| `web/` | Interface React + Vite, servida em HTTPS local. |
| `e2e/` | Testes de ponta a ponta (Playwright) em dois subdomínios. |

## Rodar localmente

Requisitos: Node 26 LTS (`.nvmrc`) e Docker.

```bash
cp .env.example .env
npm install
npm run banco:subir          # PostgreSQL 18 em localhost:55432
npm run banco:preparar       # papéis dono e app e migrações (lê as variáveis do .env exportadas)
npm run dev -w api           # API em http://localhost:3000
npm run dev -w web           # web em https://<empresa>.localhost:5173
```

Abra `https://horizon.localhost:5173` e `https://demo.localhost:5173`. Qualquer `<nome>.localhost`
funciona sem editar o arquivo de hosts. O certificado local é autoassinado: o navegador pede
confirmação na primeira vez. O HTTPS local existe porque o cookie de sessão `__Host-` exige HTTPS.

Em produção, `DOMINIO_BASE` não pode ser local (a API recusa iniciar) e o cookie é sempre
`__Host-sessao` com `Secure`, `HttpOnly`, `SameSite=Lax` e `Path=/`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run lint` | ESLint, incluindo a fronteira do módulo `banco` |
| `npm run typecheck` | Tipos da API e da web |
| `npm run test:unidade` | Testes de unidade (API e web) |
| `npm run test:integracao` | Testes da API contra o PostgreSQL (precisa das variáveis do `.env`) |
| `npm run test:e2e` | Sobe API e web e roda o Playwright em `horizon` e `demo` |
| `npm run migrar -- <up\|down\|latest\|reset\|status>` | Migrações, com `DATABASE_URL_DONO` |
| `npm run banco:preparar` | Só local e CI: cria o papel `dono`, aplica as migrações e define a senha do `app` |

## Isolamento entre empresas (T19)

- Dados de empresa só se acessam por `banco.comEmpresa(empresaId, trx => ...)`: abre a transação e
  define a empresa com `set_config('app.empresa_id', ..., true)`, que vale só para ela.
- Toda tabela de empresa tem `empresa_id uuid NOT NULL`, chaves estrangeiras com `empresa_id` e a
  política padrão: na migração, chame `aplicarIsolamentoPorEmpresa(db, 'tabela')`
  (`api/src/banco/isolamento.ts`) e conceda ao `app` só o que ele precisa.
- Fora do RLS, só a lista fechada de `api/src/banco/catalogo.ts` (`empresa`, `tarefa` e as tabelas
  do migrador). O teste de catálogo reprova qualquer tabela nova que não siga a regra.
- Papéis: `dono` (migrações), `app` (aplicação, sem BYPASSRLS, dono de nada) e `admin_plataforma`
  (comandos do administrador, sem permissão em tabelas de empresa). Senhas ficam fora das migrações.
- Tarefas em segundo plano: `enfileirarTarefa(trx, tipo)` dentro de `comEmpresa` grava a empresa da
  transação; o executor roda o manipulador dentro dessa empresa.

O CI (`.github/workflows/ci.yml`) roda lint, tipos, unidade, integração com PostgreSQL 18, build e E2E.
