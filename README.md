# P25 – Reconciliere bancară

Aplicație web pentru pregătirea și reconcilierea extraselor bancare ale unei asociații, administrarea obligațiilor și plăților, rapoarte și accesul membrilor. Repository-ul conține fundația bazei de date, seed-ul pentru date DEMO, fișiere demonstrative fictive și dashboard-ul administrator DS-001 conectat la agregatele DEMO. Importul și celelalte fluxuri P25 nu sunt implementate. Indicatorul **DEMO** este vizibil, iar toate datele folosite în acest mediu sunt fictive.

## Scope

Planul P25 acoperă importul controlat de extrase, revizuirea potrivirilor cu membrii și obligațiile, alocări, penalități configurabile, rapoarte și portal de membri. Mediile DEMO și REAL trebuie să rămână strict separate. Cerințele reale încă necunoscute sunt urmărite în [OPEN-QUESTIONS.md](docs/agents/OPEN-QUESTIONS.md).

**În afara stării actuale:** importul bancar, reconcilierea, calculele de penalități, rapoartele și portalul nu sunt încă funcționale. Autentificarea, autorizarea și datele de business nu sunt încă implementate. Nu există încă reguli sau extrase reale confirmate.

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
| `DATABASE_URL` | Conexiunea Prisma la baza locală | `postgresql://p25_demo:<parolă-codificată>@localhost:5432/p25_demo?schema=public` |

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

5. Validează configurația Prisma și generează clientul:

   ```bash
   npm run db:validate
   npm run db:generate
   ```

6. Aplică migrarea bazei de date:

   ```bash
   npm run db:migrate:deploy
   ```

7. Pornește aplicația:

   ```bash
   npm run dev
   ```

Deschide [http://localhost:3000](http://localhost:3000).

Pentru a opri baza de date fără să ștergi datele locale:

```bash
docker compose down
```

## Verificări

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

Testele PostgreSQL de integrare se rulează cu `npm run test:db` și necesită baza configurată prin `DATABASE_URL`. Migrarea inițială definește identități și roluri cu granturi scoped la mediu, apartamente, membri și atribuiri istorice, conturi/extrase/tranzacții și obligații. Cheile externe compuse resping relațiile DEMO/REAL încrucișate. Unicitatea obligațiilor pentru aceeași perioadă nu este impusă până la clarificarea Q-013. Importul, deduplicarea finală, potrivirile, penalitățile și alocarea automată nu sunt implementate.

Pentru jurnalul activităților cu AI, șabloanele de interviu și inventarul extraselor, vezi [AI_LOG.md](AI_LOG.md), [INTERVIEW.md](INTERVIEW.md) și [STATEMENTS.md](STATEMENTS.md). Designul DS-001 pentru dashboard-ul administratorului este aprobat; celelalte tokens și ecrane din `docs/design/` rămân propuneri.
