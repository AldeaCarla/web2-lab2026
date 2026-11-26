# P25 — Plan de implementare

**Status:** planul oficial BUILD GENERAL P25 este aprobat. Fundația existentă include schema inițială, serviciu PostgreSQL de test izolat, seed DEMO, fișiere fictive și dashboard-ul DS-001. Importul, reconcilierea, cheltuielile și celelalte fluxuri de business nu au început. Implementarea continuă numai în ordinea etapelor de mai jos.

**Scop:** aplicație web pentru o singură asociație per instalare, fără multi-tenancy. P25 gestionează importul extraselor, tranzacțiile, obligațiile și plățile, modulul complet de cheltuieli, reconcilierea, penalitățile configurabile, rapoartele și portalul membrilor.

Planul pornește de la cerințele P25 furnizate și aprobate de utilizator. Necunoscutele despre reguli și formate reale rămân deschise în [registrul întrebărilor](agents/OPEN-QUESTIONS.md). Constrângerile aprobate sunt în [registrul deciziilor](agents/DECISIONS.md), iar arhitectura țintă este rezumată în [ARCHITECTURE.md](agents/ARCHITECTURE.md).

Contractele propuse pentru Etapa 1 sunt în [P25-FINANCIAL-CONTRACTS.md](contracts/P25-FINANCIAL-CONTRACTS.md). Ele separă deciziile aprobate de regulile care așteaptă confirmarea administratorului sau contabilului; schema și migrările nu se schimbă înaintea aprobării și a intrărilor necesare.

Propunerea de model pentru Etapa 2 este în [P25-DATA-MODEL-PROPOSAL.md](plans/P25-DATA-MODEL-PROPOSAL.md). Este analiză documentară, nu schema aprobată.

## Stack

- Next.js și TypeScript
- PostgreSQL și Prisma ORM
- Tailwind CSS
- Autentificare și RBAC
- Vitest pentru teste unitare și de integrare
- Playwright pentru teste end-to-end
- Docker Compose
- GitHub Actions
- Generare PDF pentru rapoarte

Comenzile locale și versiunile verificate sunt în [README.md](../README.md). Schimbările de infrastructură rămase sunt urmărite separat.

## Arhitectură

Aplicația va avea interfață Next.js, servicii executate pe server și PostgreSQL accesat prin Prisma. Verificarea identității, rolului și mediului de date are loc pe server. Importul și regulile financiare sunt servicii separate de prezentare; fiecare format bancar are propriul parser.

Datele DEMO și REAL sunt strict separate. Serverul determină mediul activ din contextul autorizat, nu dintr-o valoare de încredere trimisă de client. Toate citirile și scrierile sunt limitate la acel mediu, iar referințele între medii sunt respinse. Datele DEMO sunt fictive și marcate vizibil `DEMO`.

Fiecare instalare deservește o singură asociație; nu există identificator de tenant sau selector multi-asociație. Modulul de cheltuieli urmărește furnizori, facturi, categorii, documente justificative, plăți integrale și parțiale, solduri neachitate, corecții și rapoarte. O plată către furnizor asociată unei tranzacții bancare nu se numără de două ori. Tratamentul financiar și contabil rămâne neconfirmat și nu se deduce din această cerință.

## Model de date conceptual

- `User` și `Role` — identitate, autentificare și permisiuni.
- `Apartment` și `Member` — apartamente și membrii asociației.
- `BankAccount`, `Statement` și `Transaction` — conturi, extrase importate și tranzacții.
- `Obligation` — sume datorate pentru perioade; sumele sunt numere întregi de bani RON.
- Modulul de cheltuieli — furnizori, facturi, categorii, documente justificative, plăți furnizor integrale/parțiale, solduri neachitate și corecții. Relația dintre document, obligația de plată și ieșirea bancară se stabilește fără dublarea aceleiași mișcări.
- `Allocation` — partea dintr-o tranzacție atribuită uneia sau mai multor obligații.
- `MatchingRule` — reguli configurabile pentru sugestiile de potrivire.
- `PenaltyRule` — reguli configurabile pentru penalități.
- `AuditEvent` — jurnalul acțiunilor relevante.
- Mediu (`DEMO`/`REAL`) — domeniul fiecărei înregistrări financiare și al relațiilor sale.

Schema Prisma detaliată și constrângerile relaționale se definesc în etapa 2. Ordinea alocării plăților, perioada de grație și parametrii penalităților reale rămân blocați de întrebările deschise.

## API propus

Rutele de mai jos sunt grupări de lucru, nu contracte API aprobate. Contractele exacte se definesc înainte de implementarea fiecărui flux.

- `/api/imports` — încărcare, previzualizare, validare și confirmare idempotentă a importului.
- `/api/reconciliation` — tranzacții, sugestii explicabile și decizii manuale.
- `/api/allocations` — alocarea și revizuirea plăților.
- `/api/penalties` — calcul pe baza regulilor configurate.
- `/api/reports` — datele și generarea PDF pentru lista de plată și raportul de reconciliere.
- `/api/member` — datele accesibile membrului autentificat.

Toate operațiile cu date verifică autorizarea și mediul pe server.

## Fluxuri utilizator

1. Administratorul lucrează într-un mediu clar marcat DEMO sau REAL.
2. Încarcă un extras; parserul corespunzător produce o previzualizare cu erori și duplicate.
3. După confirmare, tranzacțiile valide se importă atomic și idempotent.
4. Motorul propune potriviri după referință, nume, IBAN cunoscut și sumă, cu scor și explicație.
5. Cazurile incerte ajung la revizuire manuală.
6. Administratorul confirmă potrivirile și alocă plăți parțiale, avansuri, supraplăți și plăți pentru mai multe luni, conform regulilor aprobate.
7. Administratorul înregistrează cheltuieli cu furnizori, facturi, categorii și documente justificative; urmărește plăți integrale/parțiale, solduri neachitate și corecții. Tranzacția bancară aferentă unei plăți se leagă astfel încât ieșirea să nu fie dublată în totaluri.
8. Sistemul calculează penalitățile din reguli configurate și generează rapoarte, inclusiv rapoarte de cheltuieli și documente justificative.
9. Membrul autentificat își poate accesa numai informațiile proprii.

## Testare

- **Vitest, unitar:** parsere și validări, chei de deduplicare, sume în bani întregi, scoruri și explicații de potrivire, alocări, penalități și ecuația soldului.
- **Vitest, integrare:** import tranzacțional și idempotent, relații și constrângeri Prisma, separarea DEMO/REAL, verificări de rol și acces la date.
- **Playwright, E2E:** previzualizare și confirmare import, revizuire manuală, generarea rapoartelor și portalul membrului cu acces limitat.
- Testele de business trebuie să acopere și cazurile-limită ale fiecărei reguli importante.

Raportul de reconciliere trebuie să închidă exact: **sold inițial + încasări − cheltuieli = sold final**.

## Riscuri și controale

- **Amestecarea datelor DEMO/REAL:** mediul este stabilit server-side; citirile, scrierile și relațiile sunt limitate la același mediu.
- **Acces la datele altui membru:** verificarea rolului și a apartenenței se face pe server pentru fiecare operație.
- **Import repetat sau parțial:** idempotency și tranzacții de bază de date, cu previzualizare înainte de confirmare.
- **Potrivire incorectă:** explicații păstrate, prag configurat după clarificare și revizuire manuală pentru cazurile incerte.
- **Reguli reale necunoscute:** statutul, scadențele, penalitățile și ordinea alocării nu se inventează; rămân Q-005–Q-008.
- **Format real necunoscut:** parser-ele reale așteaptă răspunsul Q-004; formatele demo nu se prezintă drept extrase autentice.
- **Dublarea plății unui furnizor:** plata și tranzacția bancară asociată se numără o singură dată; detaliile de recunoaștere contabilă rămân Q-015.
- **Test DB conectat la date non-test:** testele verifică endpoint-ul, baza, rolul și privilegiile PostgreSQL înainte de orice scriere și folosesc un cluster izolat.

## Etape și criterii de acceptare

0. **Baseline — închis:** branch, repository, runtime, Docker/PostgreSQL, migrarea existentă, testele, typecheck, lint, build Webpack, izolarea DB de test și comparația documentației au fost verificate; datele DEMO/REAL au rămas nemodificate.
1. **Decizii de produs și contracte financiare — închis:** `P25-FINANCIAL-CONTRACTS.md` este acceptat ca bază de proiectare, nu ca aprobare finală a regulilor financiare. Întrebările către administrator/contabil rămân deschise.
2. **Model de date — propus, în așteptarea aprobării:** modelul complet și lacunele față de schema existentă sunt documentate în `plans/P25-DATA-MODEL-PROPOSAL.md`. După aprobarea modelului și răspunsul la întrebările care îi afectează structura, schema se actualizează, migrarea se revizuiește și se aplică pe o bază goală, iar mediile rămân izolate.
3. **Date demonstrative:** 20 de apartamente DEMO și exact 60 de obligații Build 2 (una per apartament pentru fiecare dintre trei luni); două fișiere fictive documentate (CSV și JSON), sume exprimate în RON și marcaj DEMO vizibil. Setul sintetic documentat în `fixtures/demo-stage3/` adaugă scenarii pentru istoric de apartenență, obligații, tranzacții, alocări ipotetice, referințe neclare, facturi/plăți de furnizori, corecții și reversări. Numai entitățile suportate de schema curentă se încarcă în baza izolată `p25_test`; scenariile pentru furnizori, alocări, corecții și penalități rămân descriptive până la aprobarea modelului și clarificarea întrebărilor deschise. Nicio regulă financiară ipotetică din fixture-uri nu devine regulă aprobată. Criteriile Build 2 sunt verificate separat de scenariile Stage 3. Fișierele sunt exemple independente, fără parser sau import; acestea rămân pentru etapa 4.
4. **Import bancar:** parser separat pentru fiecare format, previzualizare, validare, deduplicare și import idempotent tranzacțional.
5. **Reconciliere:** potriviri explicabile după criteriile aprobate, revizuire manuală pentru tranzacțiile incerte și reguli învățate cu audit.
6. **Alocări, cheltuieli și penalități:** plăți parțiale, avansuri și supraplăți; modul complet de cheltuieli cu furnizori, facturi, categorii, documente justificative, plăți integrale/parțiale, solduri neachitate și corecții; plăți furnizor legate de tranzacții fără dublare; penalități configurabile și testate. Necunoscutele financiare/contabile rămân blocate până la confirmare.
7. **Rapoarte:** lista de plată PDF, raport de reconciliere și rapoarte de cheltuieli; soldul se închide exact.
8. **Portal și securitate:** portal membru, RBAC, autorizare pe server, audit, separare DEMO/REAL și acces numai la datele permise într-o instalare pentru o singură asociație.
9. **Testare și livrare:** teste Vitest și Playwright, GitHub Actions, Docker și documentație. Deploy-ul necesită o aprobare separată.

## Întrebări deschise

- Q-004 — banca și formatele reale.
- Q-005 — regulile aplicabile din statut.
- Q-006 — termenul de plată și perioada de grație.
- Q-007 — procentul și plafonul penalităților.
- Q-008 — ordinea alocării plăților parțiale.
- Q-009 — pragul potrivirii automate.
- Q-010 — formatul real al listei de plată.
- Q-011–Q-018 — retenție, deduplicare, granularitate/istoric, corectări, tratamentul cheltuielilor, profilul asociației și accesul portalului.

Aceste întrebări nu au răspunsuri presupuse. Tratamentul financiar și contabil al cheltuielilor rămâne Q-015, până la confirmarea administratorului sau contabilului. Dacă demo-ul are nevoie de valori ilustrative, acestea vor fi documentate explicit ca temporare și fictive.
