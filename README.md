# P25 – Reconciliere bancară

P25 este un proiect universitar și o aplicație web demonstrativă pentru reconcilierea bancară a unei singure asociații per instalare. Include importuri, obligații, reconciliere, alocări, penalități DEMO, rapoarte, portaluri și patru roluri autorizate pe server. Datele și documentele demonstrative sunt fictive și strict separate de domeniul REAL.

> Proiectul demonstrează cerințele tehnice pe date fictive. Nu a fost validat cu extrase de la două bănci reale, statut sau interviu și nu este prezentat drept pregătit pentru utilizare financiară în producție. Consultă [matricea de conformitate](docs/predare/CONFORMITATE.md) și [raportul de securitate](docs/predare/SECURITATE.md).

Pentru instalarea locală și demonstrarea importului celor 12 documente, urmează [ghidul Etapei 5](docs/demo/STAGE5-IMPORT.md). Demonstrația folosește baza nouă `p25_demo_stage5`, alături de baza existentă și serviciul de test izolat.

Modelul Etapei 2 rămâne o bază de proiectare. Pentru verificarea reconcilierii celor 57 de încasări, urmează [ghidul Etapei 6](docs/demo/STAGE6-RECONCILIATION.md). Pentru plăți parțiale, ieșiri bancare și estimarea didactică a penalităților, vezi [ghidul Etapei 7](docs/demo/STAGE7-FINANCES.md). Rapoartele și portalul membrilor sunt disponibile. Scopul final este descris în D-023. Vezi [planul oficial P25](docs/P25-PLAN.md) și [întrebările financiare deschise](docs/agents/OPEN-QUESTIONS.md).

Pentru o clonă curată, urmează [instalarea de predare](docs/predare/INSTALARE.md). [Enunțul original](docs/predare/ENUNT-P25.md), [matricea de conformitate](docs/predare/CONFORMITATE.md) și [validarea finală](docs/predare/VALIDARE-FINALA.md) se păstrează separat. Instrucțiunile pentru bazele locale istorice sunt mai jos.

## Stack

- Next.js 16 și React 19 cu TypeScript
- PostgreSQL prin Prisma 7 și adaptorul PostgreSQL
- Tailwind CSS 4
- Docker Compose pentru PostgreSQL local
- Vitest pentru testele de integrare ale bazei de date
- ESLint și TypeScript pentru verificări
- Generarea PDF pe server folosește PDFKit și fontul Noto Sans încorporat. Playwright verifică fluxurile la 1440 și 390 px. Workflow-ul GitHub Actions folosește serviciul PostgreSQL izolat.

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

Etapa 4 este închisă. Better Auth, sesiunile persistente, verificarea rolului/mediului pe server, invitațiile de 48 de ore, limitele administratorilor, bootstrap-ul și dezactivarea conturilor sunt implementate și testate. Conform D-011, sesiunea nu expiră obișnuit după 12 ore, dar poate expira înainte de delogarea manuală, cel târziu după 400 de zile. Recuperarea parolei este pregătită prin sender configurabil; trimiterea efectivă a e-mailurilor necesită alegerea și configurarea ulterioară a furnizorului. D-016 rezolvă Q-018 pentru portalul membrilor REAL. Vezi [ghidul Etapei 9](docs/demo/STAGE9-PORTAL-AUDIT.md) pentru portal, audit și verificarea în baza izolată. Rezultatul auditului npm și limitele de aplicabilitate sunt documentate în [raportul auditului de dependențe](docs/security/DEPENDENCY-AUDIT-2026-11-26.md); nu s-au aplicat remedieri automate.

Parola din `DATABASE_URL` trebuie să corespundă cu `POSTGRES_PASSWORD`; caracterele speciale se codifică pentru URL.

## Cerințe locale

- Node.js 24.22.3 și npm
- Docker Desktop cu integrarea Ubuntu WSL2 activată
- Git

Versiunea Node este notată în `.nvmrc`. În Ubuntu, activeaz-o cu:

```bash
nvm use
```

## Configurarea serviciilor locale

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

6. Pentru aplicație, creează și migrează numai baza DEMO nouă, conform [ghidului Etapei 5](docs/demo/STAGE5-IMPORT.md).

7. Aplică migrarea existentă pe baza izolată de teste:

   ```bash
   npm run db:migrate:test
   ```

8. Pornește aplicația din terminalul configurat pentru baza `p25_demo_stage5`.

Deschide [http://localhost:3000](http://localhost:3000). Pentru verificarea celor trei rapoarte și a PDF-urilor, urmează [ghidul Etapei 8](docs/demo/STAGE8-REPORTS.md).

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
npm test -- tests/unit
```

Testele PostgreSQL rulează cu `npm run test:db` numai după `npm run db:migrate:test`. Pentru validare reproductibilă în prezența fixture-urilor locale, `npm run test:db -- --fresh-schema` creează și migrează o schemă nouă în `p25_test`. Runner-ul și fiecare suită refuză endpoint-uri diferite de `p25_test` și verifică rolul neprivilegiat înainte de scrieri. Nu utilizați `DATABASE_URL` pentru teste. Migrarea inițială definește identități și roluri scoped la mediu, apartamente, membri, atribuiri istorice, conturi, extrase, tranzacții și obligații. Cheile externe compuse resping relațiile DEMO/REAL încrucișate; unicitatea obligațiilor pentru aceeași perioadă rămâne deschisă în Q-013. Etapa 5 adaugă evidența importului și descrierea tranzacției. Etapa 6 adaugă asocierile dintre încasări și obligații. Etapa 7 adaugă alocarea parțială, ieșirile bancare grupate și estimarea penalităților DEMO.

Versiunile locale verificate la baseline: Node.js `24.22.3`, npm `11.19.1`, Prisma `7.10.0`, Next.js `16.4.6`, TypeScript `5.9.3`. Build-ul de producție folosește Webpack prin `npm run build`; TypeScript nu este dezactivat.

Interfața Etapei 9.1 folosește Inter local și aceeași navigare pentru ecranele autentificate, cu opțiuni adaptate rolului și mediului. Dashboardul rămâne exclusiv DEMO. Direcția vizuală și verificările de acceptare sunt documentate în [DS-002](docs/design/DESIGN.md#ds-002--redesign-uiux-etapa-91).

Etapa 9.2 este finalizată tehnic. Profilurile bancare sintetice CSV/XLSX sunt disponibile exclusiv în instanța izolată conectată la `p25_test`. Pentru validarea manuală, migrarea verificată în `p25_demo_stage5` și limitele de compatibilitate, vezi [ghidul Etapei 9.2](docs/demo/STAGE92-BANKING.md) și [inventarul surselor](STATEMENTS.md).

Etapa 9.4 este închisă. Migrarea a fost aplicată și verificată în `p25_demo_stage5`, iar aplicația principală a fost verificată pe portul 3000. Politicile de penalități și ajustările auditate sunt disponibile în DEMO. Prima politică poate fi publicată separat după aprobare. Penalitățile REAL rămân necalculate. Vezi [ghidul Etapei 9.4](docs/demo/STAGE94-PENALTIES.md). Pentru validare, migrări și limitele de operare, consultă [ghidul de reconciliere, alocări și configurare a cheilor IBAN](docs/demo/STAGE93-ALLOCATIONS.md).

Pentru jurnalul activităților cu AI, șabloanele de interviu și inventarul extraselor, vezi [AI_LOG.md](AI_LOG.md), [INTERVIEW.md](INTERVIEW.md) și [STATEMENTS.md](STATEMENTS.md). Designul DS-001 pentru dashboard-ul administratorului este aprobat; celelalte tokens și ecrane din `docs/design/` rămân propuneri.

Etapa 9.5 este închisă. Rolul cenzor, granturile explicite, administrarea din `/admin`, portalul DEMO și PDF-urile personale au fost validate autonom. Migrarea a fost aplicată în `p25_demo_stage5`, cu 11 migrări finalizate și zero restante. Prima politică de penalități DEMO rămâne neactivată. Vezi [ghidul Etapei 9.5](docs/demo/STAGE95-ROLES-PORTAL.md) pentru matrice și validarea autonomă.

## Licență

Codul proiectului este distribuit sub [licența MIT](LICENSE). Fonturile incluse își păstrează licențele SIL Open Font License din directoarele lor.
