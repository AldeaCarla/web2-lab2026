# Patterns — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Copy only approved patterns. Candidate patterns need confirmation before promotion.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Seed DEMO repetabil fără suprascriere · candidate
- PATTERN-002 · Preflight fail-closed pentru testele PostgreSQL · candidate
- PATTERN-003 · Confirmare legată de fișierul previzualizat · candidate
- PATTERN-004 · Schemă de test nouă cu preflight · candidate

---

## PATTERN-001 · Seed DEMO repetabil fără suprascriere
- **Status:** candidate
- **How:** Pentru fixture-uri DEMO, generează identificatori stabili și inserează tranzacțional cu mediu explicit și `ON CONFLICT DO NOTHING`; nu șterge și nu actualiza rânduri existente.
- **Example:** `prisma/seed-demo.mjs`.

## PATTERN-002 · Preflight fail-closed pentru testele PostgreSQL
- **Status:** candidate
- **How:** Testele de integrare folosesc endpoint, bază și rol explicit dedicate; verifică identitatea sesiunii și lipsa accesului la alte baze înaintea oricărei scrieri.
- **Example:** `tests/db/test-database.mjs` și `scripts/run-db-tests.mjs`.

## PATTERN-003 · Confirmare legată de fișierul previzualizat
- **Status:** candidate
- **How:** Pentru importuri mici, previzualizarea returnează o semnătură cu termen scurt, legată de utilizator, mediu și hash-ul documentului. Confirmarea retrimite fișierul și repetă validarea înaintea scrierii tranzacționale.
- **Example:** `src/app/api/imports/route.ts`.


## PATTERN-004 · Schemă de test nouă cu preflight
- **Status:** candidate
- **How:** După verificarea identității p25_test, folosește o schemă nouă cu nume generat și model restrâns pentru probe de browser și upgrade. Păstrează datele preexistente și generează credențialele de probă în memorie.
- **Example:** `tests/browser/stage95.mjs` și `tests/db/test-database.mjs`.
- **Evidence:** Validare 9.5 în scheme noi din `p25_test`. Restaurarea bazei principale a folosit o copie de integritate și o derivată separată pentru probele de browser cu date sintetice.
