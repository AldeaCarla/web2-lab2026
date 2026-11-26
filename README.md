# P25 – Reconciliere bancară

Aplicație web pentru o singură asociație per instalare, fără multi-tenancy. Repository-ul conține fundația PostgreSQL/Prisma, seed-ul și dashboard-ul DEMO și fișiere fictive de extras. Importul bancar, reconcilierea, cheltuielile, plățile către furnizori, rapoartele și portalul de membri sunt scope-ul aprobat, dar nu sunt încă implementate. Datele DEMO sunt marcate și strict separate de REAL.

## Scope

Planul P25 acoperă importul controlat de extrase, reconcilierea, obligațiile, plățile și alocările, penalitățile configurabile, rapoartele și portalul membrilor. Modulul complet de cheltuieli include furnizori, facturi, categorii, documente justificative, plăți integrale și parțiale, solduri neachitate, corecții și rapoarte. Plata către furnizor și tranzacția bancară aferentă nu se contabilizează de două ori. Mediile DEMO și REAL rămân strict separate. Necunoscutele financiare și contabile rămân deschise până la confirmarea administratorului sau contabilului; vezi [OPEN-QUESTIONS.md](docs/agents/OPEN-QUESTIONS.md).

**În afara stării actuale:** importul bancar, reconcilierea, calculele de penalități, rapoartele și portalul nu sunt încă funcționale. Autentificarea, autorizarea și datele de business nu sunt încă implementate. Nu există încă reguli sau extrase reale confirmate.

## Starea etapelor P25

Etapele 0–3 sunt încheiate. Modelul Etapei 2 este acceptat ca bază de proiectare, dar rămâne propunere și nu este implementat integral în schema Prisma sau în migrarea curentă. Etapa 4 este autentificare, sesiuni și autorizare server-side; importul bancar este planificat pentru Etapa 5. Vezi [planul oficial P25](docs/P25-PLAN.md) pentru ordinea completă.

## Stack

- Next.js 16 și React 19 cu TypeScript
- PostgreSQL prin Prisma 7 și adaptorul PostgreSQL
- Tailwind CSS 4
- Docker Compose pentru PostgreSQL local
- Vitest pentru testele de integrare ale bazei de date
- ESLint și TypeScript pentru verificări
- Playwright, GitHub Actions și generarea PDF sunt în stack-ul aprobat P25, dar nu sunt încă configurate.

Versiunile concrete sunt cele din `package.json` și `package-lock.json`; versiunea Node.js cerută local este fixată în `.nvmrc`.

## Variabile de mediu

Copiează `.env.example` în `.env`. Nu publica `.env` și nu introduce secrete în repository.

| Variabilă | Scop | Exemplu local |
|---|---|---|
| `POSTGRES_USER` | Utilizatorul PostgreSQL din Compose | `p25_demo` |
| `POSTGRES_DB` | Baza PostgreSQL locală | `p25_demo` |
| `POSTGRES_PASSWORD` | Parola locală PostgreSQL; completează o valoare proprie | necompletată în șablon |
| `DATABASE_URL` | Conexiunea aplicației la baza locală DEMO | `postgresql://p25_demo:<parolă-codificată>@localhost:5432/p25_demo?schema=public` |
| `P25_TEST_DATABASE_URL` | Endpoint-ul instanței PostgreSQL separate pentru teste | `postgresql://p25_test@127.0.0.1:5433/p25_test?schema=public` |
| `BETTER_AUTH_SECRET` | Cheia aleatoare Better Auth, minimum 32 de caractere | generează separat pentru fiecare instalare |
| `BETTER_AUTH_URL` | URL-ul de bază al aplicației folosit de autentificare | `http://localhost:3000` |
| `P25_BOOTSTRAP_TOKEN` | Secret one-time pentru procedura inițială `/api/auth/bootstrap` | generează separat și șterge după bootstrap |

Etapa 4 este închisă. Better Auth, sesiunile persistente, verificarea rolului/mediului pe server, invitațiile de 48 de ore, limitele administratorilor, bootstrap-ul și dezactivarea conturilor sunt implementate și testate. Conform D-011, sesiunea nu expiră obișnuit după 12 ore, dar poate expira înainte de delogarea manuală, cel târziu după 400 de zile. Recuperarea parolei este pregătită prin sender configurabil; trimiterea efectivă a e-mailurilor necesită alegerea și configurarea ulterioară a furnizorului. Q-018 privește portalul membrilor dintr-o etapă ulterioară. Rezultatul auditului npm și limitele de aplicabilitate sunt documentate în [raportul auditului de dependențe](docs/security/DEPENDENCY-AUDIT-2026-11-26.md); nu s-au aplicat remedieri automate.

Parola din `DATABASE_URL` trebuie să corespundă cu `POSTGRES_PASSWORD`; caracterele speciale se codifică pentru URL.

## Cerințe locale

- Node.js 24.22.3 și npm
- Docker Desktop cu integrarea Ubuntu WSL2 activată
- Git

Versiunea Node este notată în `.nvmrc`. În Ubuntu, activeaz-o cu:

```bash
nvm use
```

## Pornire locală

1. Creează fișierul local de configurare:

   ```bash
   cp .env.example .env
   ```

2. Deschide `.env` și completează `POSTGRES_PASSWORD` cu o parolă locală puternică. Setează `DATABASE_URL` la `postgresql://p25_demo:<aceeași-parolă>@localhost:5432/p25_demo?schema=public`. Dacă parola conține caractere speciale, codifică-le pentru un URL. Fișierul `.env` este ignorat de Git și nu trebuie publicat.

3. Instalează versiunile din fișierul lock:

   ```bash
   npm ci
   ```

4. Pornește PostgreSQL:

   ```bash
   docker compose up -d --wait
   ```

   Pentru testele DB, pornește separat instanța izolată:

   ```bash
   docker compose --profile test up -d --wait postgres-test
   ```

   Serviciul de test are volum, cluster și rol proprii. Rolul `p25_test` nu este superuser și nu poate conecta la alte baze din clusterul de test. URL-ul de test nu conține parolă; runner-ul îl completează în memorie folosind parola locală din `DATABASE_URL`, apoi validează baza, rolul și privilegiile înainte de operații.

5. Validează configurația Prisma și generează clientul:

   ```bash
   npm run db:validate
   npm run db:generate
   ```

6. Aplică migrarea bazei DEMO:

   ```bash
   npm run db:migrate:deploy
   ```

7. Aplică migrarea existentă pe baza izolată de teste:

   ```bash
   npm run db:migrate:test
   ```

8. Pornește aplicația:

   ```bash
   npm run dev
   ```

Deschide [http://localhost:3000](http://localhost:3000).

Pentru a opri baza de date fără să ștergi datele locale:

```bash
docker compose down
```

Oprește separat serviciul de test fără să ștergi volumul:

```bash
docker compose --profile test stop postgres-test
```

## Verificări

Rulează typecheck, lint și build-ul Webpack secvențial, ca să nu concureze asupra fișierelor generate din `.next`:

```bash
npm run typecheck
npm run lint
npm run build
npm test
```

Testele PostgreSQL rulează cu `npm run test:db` numai după `npm run db:migrate:test`. Runner-ul și fiecare suită refuză endpoint-uri diferite de `p25_test` și verifică rolul neprivilegiat înainte de scrieri. Nu utilizați `DATABASE_URL` pentru teste. Migrarea inițială definește identități și roluri scoped la mediu, apartamente, membri, atribuiri istorice, conturi, extrase, tranzacții și obligații. Cheile externe compuse resping relațiile DEMO/REAL încrucișate; unicitatea obligațiilor pentru aceeași perioadă rămâne deschisă în Q-013. Modulele de import, reconciliere, cheltuieli și furnizori, penalități, alocări și rapoarte sunt scope aprobat pentru etapele următoare, nu funcționalități existente.

Versiunile locale verificate la baseline: Node.js `24.22.3`, npm `11.19.1`, Prisma `7.10.0`, Next.js `16.4.6`, TypeScript `5.9.3`. Build-ul de producție folosește Webpack prin `npm run build`; TypeScript nu este dezactivat.

Pentru jurnalul activităților cu AI, șabloanele de interviu și inventarul extraselor, vezi [AI_LOG.md](AI_LOG.md), [INTERVIEW.md](INTERVIEW.md) și [STATEMENTS.md](STATEMENTS.md). Designul DS-001 pentru dashboard-ul administratorului este aprobat; celelalte tokens și ecrane din `docs/design/` rămân propuneri.
