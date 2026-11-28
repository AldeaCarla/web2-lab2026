# Architecture — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Keep this page grounded in project files. The code wins when this page is stale.
<!-- graffino-agentic:end -->

## Overview
Approved target architecture for P25. Stages 0–8 are complete, including server-rendered reports and on-demand PDF exports under D-015. Stage 2's data model is accepted as a design basis, while the relational design remains a proposal and is not the definitive or fully implemented database schema. Each installation serves one association; multi-tenancy is out of scope (D-009). Product and financial contracts are recorded in [P25-FINANCIAL-CONTRACTS.md](../contracts/P25-FINANCIAL-CONTRACTS.md); unresolved accounting rules remain blocked by their open questions. The repository contains the initial Next.js/TypeScript foundation, Prisma/PostgreSQL configuration, a DEMO dashboard, authentication and account administration, fictional statement fixtures, and a separate PostgreSQL test cluster with fail-closed DB tests. Stage 5 implements the Excel and PDF teaching imports in D-012. Stage 6 implements one-to-one reconciliation under D-013. Stage 7 extends those links to partial payments and adds grouped bank expenses and a didactic penalty estimate. Stage 9 adds a read-only REAL member portal and scoped audit under D-016. The full expense module follows later. See [P25 implementation plan](../P25-PLAN.md). The application uses Next.js with TypeScript, PostgreSQL through Prisma, and server-side services for financial operations. Code takes precedence over this plan if the implementation later differs; such differences must be reviewed against approved decisions.

## Parts
- Next.js user interface for association administration, reconciliation, reporting, and member access.
- Server-side services for authentication and authorization, statement import, matching, allocations, penalties, and reports.
- PostgreSQL data store accessed through Prisma.
- Isolated bank statement parsers, one per supported format.
- Stage 5 seeds 19 Bloc A apartments and an association bank account in `p25_demo_stage5`. The historical Build 2 seed and CSV/JSON examples remain available for their existing tests.
- Full expense module: suppliers, invoices, categories, supporting documents, full and partial supplier payments, unpaid balances, corrections, and reports.
- Separate test PostgreSQL cluster: `p25_test` on localhost port 5433, a non-superuser `p25_test` role, its own volume, and a verified connection preflight before DB test writes.

## Data flow
The Stage 5 import page checks the DEMO staff grant on the server. The format parser validates the upload and returns a preview. Confirmation validates it again and stores obligations, association movements, or a resident supporting PDF atomically, with unique import keys. Stage 6 confirms unique exact DEMO matches and lets authorized staff associate or cancel a link manually. The link uses environment-scoped foreign keys and leaves source transactions intact. Stage 7 derives principal balances and DEMO penalty estimates from the same associations. The expense workflow records supplier invoices, categories and supporting documents, tracks full/partial payments, unpaid balances and corrections, and links a supplier payment to its representing bank transaction so the outflow is counted once (D-010). Accounting recognition and correction/reporting details remain open in Q-015 until confirmed by the administrator or accountant. Report pages and PDF endpoints independently authorize administrator/cashier access to their server-selected environment and read the same report model from PostgreSQL. PDFKit embeds the bundled Noto Sans font. The member portal resolves the REAL member from the session through the verified account link and checks the active assignment. Existing account audit is extended with scopes and transactionally records financial and assignment actions.

## State and storage
The initial operational PostgreSQL schema stores users, roles, environment-scoped role grants, apartments, members, historical apartment assignments, bank accounts, statements, transactions, obligations, and imported document records. The isolated `p25_test` cluster is not a DEMO or REAL data store and is protected by a dedicated non-superuser role and fail-closed test preflight. The dashboard aggregates DEMO obligations and imports, including credits and the latest association statement balance. The reconciliation screen uses one link per credit, with multiple credits per obligation. The finance screen derives balances and grouped expenses, and estimates DEMO penalties from explicit due dates and an environment-scoped rule. Monetary values use integer bani (`BIGINT`). Composite primary/foreign keys include the environment for domain records so PostgreSQL can reject cross-environment relations. Server-side authorization and scoping are required by D-006/D-007 but are not implemented by this schema.

## Configuration
Penalty behavior and matching rules are configured rather than hardcoded. Real bank formats and statutory parameters remain open under Q-004–Q-009; financial and accounting treatment for expenses remains open under Q-015. Demo fixtures are fictional and visibly labeled DEMO. Each installation contains one association and no tenant selector.

## Build, deploy, runtime
Planned stack and quality tools are listed in D-001; local versions and commands are recorded in README.md. Release and deployment process remains unknown under Q-003. Typecheck, lint, and Webpack build run sequentially because Next and TypeScript generate files under `.next`. No deployment is included in the approved plan.

## Boundaries
Authorization and data-environment checks happen on the server. Bank parsers are isolated by format. Stage 9.2 (D-018) adds synthetic CSV/XLSX profiles, an atomic per-account import workflow and source occurrence links to disjoint canonical statement segments. Initial activation is limited to logical DEMO in the isolated p25_test database. DB integration tests must use the dedicated test cluster and verify database, role, and grants before writes. API route details are specified in [P25 implementation plan](../P25-PLAN.md) and will be refined when implementation begins. Real-world matching, penalty parameters, and expense accounting treatment remain blocked by the open questions.
