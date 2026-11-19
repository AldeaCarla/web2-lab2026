# Patterns — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Copy only approved patterns. Candidate patterns need confirmation before promotion.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Seed DEMO repetabil fără suprascriere · candidate

---

## PATTERN-001 · Seed DEMO repetabil fără suprascriere
- **Status:** candidate
- **How:** Pentru fixture-uri DEMO, generează identificatori stabili și inserează tranzacțional cu mediu explicit și `ON CONFLICT DO NOTHING`; nu șterge și nu actualiza rânduri existente.
- **Example:** `prisma/seed-demo.mjs`.
