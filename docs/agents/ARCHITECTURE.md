# Architecture — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Keep this page grounded in project files. The code wins when this page is stale.
<!-- graffino-agentic:end -->

## Overview
Approved target architecture for P25. The repository contains the initial Next.js/TypeScript foundation, Prisma/PostgreSQL configuration, a DEMO administrator dashboard, an initial schema/migration for scoped identities, apartments, members, assignments, bank records, transactions, and obligations, and Build 2's repeatable DEMO seed and fictional statement fixtures. The initial migration and PostgreSQL integration tests have been verified. Bank import and other business flows have not started. See [P25 implementation plan](../P25-PLAN.md). The application uses Next.js with TypeScript, PostgreSQL through Prisma, and server-side services for financial operations. Code takes precedence over this plan if the implementation later differs; such differences must be reviewed against the approved decisions.

## Parts
- Next.js user interface for association administration, reconciliation, reporting, and member access.
- Server-side services for authentication and authorization, statement import, matching, allocations, penalties, and reports.
- PostgreSQL data store accessed through Prisma.
- Isolated bank statement parsers, one per supported format.
- DEMO seed for 20 apartments and 60 obligations across three months; two documented fictional statement files (CSV and JSON) are examples only and are not parsed or imported.

## Data flow
An authorized user uploads a statement; a format-specific parser validates it and returns a preview; the user confirms; a transactional, idempotent import stores valid transactions in the active data environment. Matching proposes explainable associations, uncertain cases go to manual review, and confirmed allocations feed configured penalty calculations and reports. Member requests are scoped to that member on the server.

## State and storage
The initial PostgreSQL schema stores users, roles, environment-scoped role grants, apartments, members, historical apartment assignments, bank accounts, statements, transactions, and obligations. Build 2's dashboard queries are scoped to DEMO and show only aggregates derived from these records; it does not calculate unpaid balances or matches. Allocation, matching, penalty, and audit models remain future work. Monetary values use integer bani (`BIGINT`). Composite primary/foreign keys include the environment for domain records so PostgreSQL can reject cross-environment relations. Server-side authorization and scoping are required by D-006/D-007 but are not implemented by this schema.

## Configuration
Penalty behavior and matching rules are configured rather than hardcoded. Real bank formats and statutory parameters remain open under Q-004–Q-009. Demo fixtures are fictional and visibly labeled DEMO.

## Build, deploy, runtime
Planned stack and quality tools are listed in D-001. Runtime commands and versions remain unknown under Q-002; release and deployment process remains unknown under Q-003. No deployment is included in the approved plan.

## Boundaries
Authorization and data-environment checks happen on the server. Bank parsers are isolated by format. API route details are specified in [P25 implementation plan](../P25-PLAN.md) and will be refined when implementation begins. Real-world matching and penalty parameters remain blocked by the open questions.
