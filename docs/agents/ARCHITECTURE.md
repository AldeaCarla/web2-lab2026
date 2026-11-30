# Architecture — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Keep this page grounded in project files. The code wins when this page is stale.
<!-- graffino-agentic:end -->

## Overview
Approved architecture for P25. Stages 0–10 are implemented and locally validated within the documented limits, including server-rendered reports and on-demand PDF exports under D-015. Stage 2's data model is accepted as a design basis, while the relational design remains a proposal and is not the definitive or fully implemented database schema. Each installation serves one association; multi-tenancy is out of scope (D-009). Product and financial contracts are recorded in [P25-FINANCIAL-CONTRACTS.md](../contracts/P25-FINANCIAL-CONTRACTS.md); unresolved accounting rules remain blocked by their open questions. The repository contains the Next.js/TypeScript application, Prisma/PostgreSQL configuration, authentication and account administration, fictional fixtures, and a separate PostgreSQL test cluster with fail-closed DB tests. Stage 5 implements the Excel and PDF teaching imports in D-012. Stage 6 implements one-to-one reconciliation under D-013. Stage 7 extends those links to partial payments and grouped bank expenses. Stage 9 adds member portals, audit, advanced allocations and penalties. The final submission scope is governed by D-023. Supplier invoices and supplier payments remain outside the delivered scope. See [P25 implementation plan](../P25-PLAN.md). Code takes precedence over this document if the implementation differs; such differences must be reviewed against approved decisions.

## Parts
- Next.js user interface for association administration, reconciliation, reporting, and member access.
- Server-side services for authentication and authorization, statement import, matching, allocations, penalties, and reports.
- PostgreSQL data store accessed through Prisma.
- Isolated bank statement parsers, one per supported format.
- Stage 5 seeds 19 Bloc A apartments and an association bank account in `p25_demo_stage5`. The historical Build 2 seed and CSV/JSON examples remain available for their existing tests.
- Financial consultation classifies bank outflows and separates returns.
- Separate test PostgreSQL cluster: `p25_test` on localhost port 5433, a non-superuser `p25_test` role, its own volume, and a verified connection preflight before DB test writes.

## Data flow
The Stage 5 import page checks the DEMO staff grant on the server. The format parser validates the upload and returns a preview. Confirmation validates it again and stores obligations, association movements, or a resident supporting PDF atomically, with unique import keys. Stage 6 confirms unique exact DEMO matches and lets authorized staff associate or cancel a link manually. The link uses environment-scoped foreign keys and leaves source transactions intact. Stage 7 derives principal balances and DEMO penalty estimates from the same associations. Expense reporting groups bank outflows without duplicating the source movement. Supplier invoice accounting remains outside the submission scope under D-023. Report pages allow scoped financial readers. PDF endpoints independently authorize administrator/cashier export and read the same report model from PostgreSQL. PDFKit embeds the bundled Noto Sans font. The DEMO and REAL member portals resolve the member from the session, verify the account link and active assignment, and share the same data projection with the personal PDF. Existing account audit is extended with scopes and transactionally records financial and assignment actions.

## State and storage
The operational PostgreSQL schema stores users, roles, environment-scoped role grants, apartments, members, historical apartment assignments, bank accounts, statements, transactions, obligations, and imported document records. The isolated `p25_test` cluster is not a DEMO or REAL data store and is protected by a dedicated non-superuser role and fail-closed test preflight. The dashboard aggregates DEMO obligations and imports, including credits and the latest association statement balance. Since Stage 9.3, reconciliation uses effective-dated allocation tranches, releases and bank returns (D-019/D-020). The finance screen derives balances and grouped expenses, and reads penalty amounts from the shared DEMO calculator. Stage 9.4 preserves the legacy estimate and adds immutable policy versions, fixed obligation terms and adjustment checkpoints (D-021). Reports and the dashboard share the same calculator. REAL remains uncalculated. Monetary values use integer bani (`BIGINT`). Composite primary/foreign keys include the environment so PostgreSQL rejects cross-environment relations, while server services enforce D-006/D-007 authorization and scoping.

## Configuration
Penalty behavior and matching rules are configured rather than hardcoded. Real bank formats and statutory parameters remain open under Q-004–Q-009; financial and accounting treatment for expenses remains open under Q-015. Demo fixtures are fictional and visibly labeled DEMO. Each installation contains one association and no tenant selector.

## Build, deploy, runtime
Planned stack and quality tools are listed in D-001; local versions and commands are recorded in README.md. Release and deployment process remains unknown under Q-003. Typecheck, lint, and Webpack build run sequentially because Next and TypeScript generate files under `.next`. No deployment is included in the approved plan.

## Boundaries
Authorization and data-environment checks happen on the server. Bank parsers are isolated by format. Stage 9.2 (D-018) adds synthetic CSV/XLSX profiles, an atomic per-account import workflow and source occurrence links to disjoint canonical statement segments. Activation remains limited to logical DEMO in the isolated p25_test database. DB integration tests use the dedicated test cluster and verify database, role and grants before writes. Real-world matching, penalty parameters and expense accounting treatment remain blocked by the open questions.

The Etapa 10 demo launcher creates fresh schemas only after the p25_test preflight. Playwright exercises the production build over loopback. CI uses a dedicated PostgreSQL service and ephemeral credentials.
