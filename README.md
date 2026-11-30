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
| `web/` | Interface React + Vite (PWA do funcionário), servida em HTTPS local. Um único build para todas as empresas. |
| `web/simulacao-api/` | Simulação da API para desenvolvimento e E2E (`API_SIMULADA=1`); não entra no build. |
| `e2e/` | Testes de ponta a ponta (Playwright) em dois subdomínios. |

## Rodar localmente

Requisitos: Node 26 LTS (`.nvmrc`) e Docker.

```bash
cp .env.example .env
npm install
npm run banco:subir          # PostgreSQL 18 em localhost:55432
npm run banco:preparar       # papéis dono e app e migrações (lê as variáveis do .env exportadas)
npm run banco:semente-local  # empresas horizon, demo e suspensa, contas e holerites fictícios (SEMENTE_* do seu .env)
npm run dev -w api           # API em http://localhost:3000
npm run dev -w web           # web em https://<empresa>.localhost:5173
```

Abra `https://horizon.localhost:5173` e `https://demo.localhost:5173`. Qualquer `<nome>.localhost`
funciona sem editar o arquivo de hosts. O certificado local é autoassinado: o navegador pede
confirmação na primeira vez. O HTTPS local existe porque o cookie de sessão `__Host-` exige HTTPS.

Em produção, `DOMINIO_BASE` não pode ser local (a API recusa iniciar) e o cookie é sempre
`__Host-sessao` com `Secure`, `HttpOnly`, `SameSite=Lax` e `Path=/`.

### Interface com a simulação da API (sem banco)

Enquanto as rotas de login e holerites (T3 e T4) não estão prontas, a interface roda sobre uma
simulação no mesmo contrato (`api/openapi.yaml`), em `web/simulacao-api/`. A troca é só a variável
`API_SIMULADA` do servidor da web; o código da interface é o mesmo.

```bash
npm install
npm run dev:simulada -w web   # API_SIMULADA=1: /api responde pela simulação
npm run dev -w web            # sem a variável: /api vai para a API real (API_URL, padrão localhost:3000)
```

Contas da simulação, todas fictícias (senhas em `web/simulacao-api/dados.ts`):

| Endereço | Entrar com | Situação |
|---|---|---|
| `https://horizon.localhost:5173` | matrícula `1001` ou CPF `111.444.777-35` | 3 holerites em 2 anos; com logo fictício |
| `https://horizon.localhost:5173` | matrícula `3003` | sem holerite (CA9) |
| `https://horizon.localhost:5173` | matrícula `2002` | acesso desativado (CA8) |
| `https://demo.localhost:5173` | matrícula `1001` ou o mesmo CPF, com outra senha | 1 holerite; sem logo (CA15) |
| `https://suspensa.localhost:5173` | — | empresa suspensa (G-01) |
| qualquer outro `<nome>.localhost` | — | endereço não encontrado (G-02) |

O E2E usa a simulação por padrão. Para rodá-lo contra a API real, com a semente local das mesmas
contas: `API_SIMULADA=0 npm run test:e2e`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run lint` | ESLint, incluindo a fronteira do módulo `banco` |
| `npm run typecheck` | Tipos da API e da web |
| `npm run test:unidade` | Testes de unidade (API e web) |
| `npm run test:integracao` | Testes da API contra o PostgreSQL (precisa das variáveis do `.env`) |
| `npm run test:e2e` | Sobe a web (com a simulação; com `API_SIMULADA=0`, também a API real) e roda o Playwright em 360 px, com axe, em `horizon` e `demo` |
| `npm run migrar -- <up\|down\|latest\|reset\|status>` | Migrações, com `DATABASE_URL_DONO` |
| `npm run banco:preparar` | Só local e CI: cria o papel `dono`, aplica as migrações e define a senha do `app` |
| `npm run banco:semente-local` | Só local e CI: os mesmos casos do E2E da interface. Em `horizon` (senha de `SEMENTE_SENHA`): matrícula `1001` com 3 holerites, que também entra com o e-mail de `SEMENTE_RH_EMAIL`, `2002` desativada, `3003` sem holerite e um RH com o e-mail de `SEMENTE_RH_EMAIL`. Em `demo` (senha de `SEMENTE_SENHA_DEMO`, ou a de `SEMENTE_SENHA`): matrícula `1001`, com o mesmo CPF de teste, e 1 holerite. `suspensa`: empresa suspensa |

## Contas e sessão (T3)

- Contrato em `api/openapi.yaml`, o mesmo da interface (T6): `POST /api/sessao` para o funcionário
  (CPF, matrícula ou e-mail), `POST /api/sessao/rh` para o RH (e-mail), `GET /api/sessao` (`{perfil}`) e
  `DELETE /api/sessao`. Erros na RFC 9457, com `type` `urn:portal-holerite:problema:*`.
  `GET /api/contexto` e `GET /api/manifest.webmanifest` trazem o nome da empresa (logo: T25).
- Funcionário entra com CPF, matrícula ou e-mail (aprovado em 2026-11-29); RH entra com e-mail. Com `@`, o
  identificador é sempre e-mail, sem diferenciar maiúsculas, e a matrícula não aceita `@`. O e-mail
  do funcionário é opcional e único dentro da empresa. A conta pertence a uma empresa
  (ADR-011): o mesmo CPF em duas empresas são duas contas, com senhas independentes (CA15).
- Senhas com Argon2id nativo do Node (`node:crypto`). O tamanho mínimo fica num único ponto,
  `SENHA_MINIMA` em `api/src/contas/senha.ts` (8 por enquanto; o P.O. decide entre 8 e 15).
- Sessão no servidor (tabela `sessao`, com RLS): o cookie `__Host-sessao` leva um token aleatório,
  e o banco guarda só o hash. Vale 12 horas (`SESSAO_HORAS`). O cookie de uma empresa não acha
  sessão em outra.
- Empresa que não existe recebe o mesmo 404 de um endereço inválido; empresa suspensa recebe
  "Acesso suspenso. Procure o RH da sua empresa." em toda rota (CA16).
- `PROXY_CONFIAVEL` (padrão `loopback`) define o `trust proxy` do Express.
- Pendências da T3: bloqueio por tentativas e limite por IP (T13), primeiro acesso (T11), recuperação
  (T14) e verificação em duas etapas do RH (T15): o RH entra só com e-mail e senha por enquanto.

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

## Auditoria (T5)

- Tudo é só de inclusão: nenhum papel além do `dono` tem UPDATE, DELETE ou TRUNCATE nas tabelas de
  auditoria, e o teste de catálogo reprova quem conceder (CA10).
- `registro_acesso` é tabela de empresa (RLS): acessos e ações dentro de uma empresa, inclusive as do
  administrador sobre ela. Grave com `registrarAcesso(trx, { evento, resultado, ator, alvo?, ip? })`
  dentro de `comEmpresa`; a empresa e a data vêm da transação e do banco. Eventos no formato
  `recurso.acao` (ex.: `sessao.entrada`). Só ids e códigos: nada de CPF, nome ou texto livre.
- O registro faz parte da transação: para registrar uma falha (senha errada), grave numa transação
  que termine sem lançar erro.
- `auditoria_administrador` é tabela da plataforma (ADR-007), fora do RLS: todo comando do
  administrador, com o operador e a marca de simulação. Grave com
  `registrarAcaoDoAdministrador(db, { acao, resultado, operador, simulacao, empresaId? })` usando a
  conexão do papel `admin_plataforma`. O `app` não enxerga essa tabela.

O CI (`.github/workflows/ci.yml`) roda lint, tipos, unidade, integração com PostgreSQL 18, build e E2E.

## Holerites: lista e PDF (T4)

- `GET /api/holerites` lista só os holerites publicados do funcionário da sessão, do mais recente
  ao mais antigo. `GET /api/holerites/{id}/pdf` devolve o PDF byte a byte (`?download=1` para
  baixar). Holerite de outra pessoa ou de outra empresa responde igual a um inexistente (404).
- Metadados em `documento` e conteúdo em `documento_arquivo` (bytea), as duas com RLS. O conteúdo
  passa pela interface `ArquivosDeDocumento` (`api/src/documentos/arquivos-de-documento.ts`), que
  troca de implementação se os PDFs saírem do banco (ADR-009). O SHA-256 gravado é conferido a
  cada download.
- A semente local grava 3 holerites fictícios para a funcionária `1001` de `horizon` e 1 para o de `demo`.
  Os PDFs ficam em `api/semente-local/holerites/` e são gerados por
  `node api/semente-local/gerar-pdfs.mjs`. Todos os dados são inventados.
- Carga, publicação e versões são da T7, T8 e T9.
