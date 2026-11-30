# Portal do colaborador (holerite), multi-tenant

Portal web instalável no celular (PWA) para funcionários de várias empresas clientes consultarem
holerites. Cada empresa é acessada pelo próprio subdomínio.

- Plano aprovado: `/home/jonnas-willian/OpenBot/Shared/planos/2026-11-30-portal-holerite-plano-de-acao.md`
- Stack: TypeScript, NestJS (API), React + Vite (web), Kysely sobre `pg` (PostgreSQL).
- Arquitetura: monólito modular (ADR-001), empresa pelo subdomínio (ADR-008), banco compartilhado com RLS (ADR-007).
