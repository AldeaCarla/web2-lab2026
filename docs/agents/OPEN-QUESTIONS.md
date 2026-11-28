# Open questions — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Unknowns block work that depends on them. Only the user answers them.
> An evidence-backed proposed answer remains open until the user confirms it.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Project purpose and runtime
- Q-002 · Stack and commands · _answered_
- Q-003 · Release process
- Q-004 · Banca și formatele reale
- Q-005 · Regulile aplicabile din statut
- Q-006 · Termenul de plată și perioada de grație
- Q-007 · Procentul și plafonul penalităților
- Q-008 · Ordinea alocării plăților parțiale
- Q-009 · Pragul potrivirii automate
- Q-010 · Formatul real al listei de plată
- Q-011 · Retenția și ștergerea datelor bancare și personale
- Q-012 · Politica de deduplicare a importurilor
- Q-013 · Granularitatea obligațiilor lunare și legătura membru-apartament
- Q-014 · Corectarea și recalcularea penalităților istorice
- Q-015 · Tratamentul financiar și contabil al cheltuielilor
- Q-016 · Profilul asociației per instalare
- Q-017 · Semantica intervalelor de apartenență
- Q-018 · Legătura membru–cont de portal
- Q-019 · Durata maximă tehnică a sesiunii · _answered_

---

## Q-001 · Project purpose and runtime
- **Status:** open
- **Blocks:** Runtime guidance in AGENTS.md; the project purpose is established by the approved P25 plan.
- **Who answers:** User

## Q-002 · Stack and commands
- **Status:** answered
- **Blocks:** No longer blocks baseline commands or installed versions. They are recorded in `README.md`; recheck if project tooling changes.
- **Evidence:** Baseline 2026-11-26: Node.js 24.22.3, npm 11.19.1, Prisma 7.10.0, Next.js 16.4.6, TypeScript 5.9.3; lint, typecheck, Webpack build, migration status and isolated DB tests were checked.
- **Who answers:** User or future project files

## Q-003 · Release process
- **Status:** open
- **Blocks:** Documenting release branches, versioning, and deployment.
- **Who answers:** User or future project files

## Q-004 · Banca și formatele reale
- **Status:** open
- **Blocks:** Alegerea parserelor, semnul/direcția tranzacției, identificatorii stabili, deduplicarea și validarea soldurilor reale.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-004 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-005 · Regulile aplicabile din statut
- **Status:** open
- **Blocks:** Tipurile și formulele obligațiilor și regulile reale de penalizare.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-005 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-006 · Termenul de plată și perioada de grație
- **Status:** open
- **Blocks:** Calcularea scadențelor și stabilirea momentului de la care se pot calcula penalități reale.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-006 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Limită DEMO:** Scadența explicită și regula fără grație din D-014 sunt didactice. Regulile REAL rămân deschise.

## Q-007 · Procentul și plafonul penalităților
- **Status:** open
- **Blocks:** Configurarea calculului real al penalităților, inclusiv baza de calcul, acumularea și rotunjirea la bani întregi.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-007 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Limită DEMO:** Procentul configurat în DEMO servește estimării. Parametrii și plafonul REAL rămân deschiși.

## Q-008 · Ordinea alocării plăților parțiale
- **Status:** open
- **Blocks:** Alocarea automată a plăților parțiale, avansurilor și supraplăților către obligații reale și păstrarea sumelor nealocate.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-008 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Direcție propusă, neaprobată:** alocarea începe cu cea mai veche obligație neachitată a responsabilului confirmat. Trebuie confirmat dacă „cea mai veche” înseamnă scadența sau perioada obligației, departajarea, ordinea între principal și penalități, tratamentul plăților parțiale, avansurilor și supraplăților. Sumele fără beneficiar sau fără instrucțiune rămân nealocate; propunerea este ca restul să fie derivat din tranzacția-sursă minus alocările active, fără tabel duplicat.

## Q-009 · Pragul potrivirii automate
- **Status:** open
- **Blocks:** Acceptarea automată a potrivirilor fără revizuire manuală.
- **Who answers:** User
- **Options, impact, information needed:** Prag de acceptare automată configurat, sugestii doar pentru aprobare manuală sau revizuire manuală integrală. Impactul este riscul de asociere greșită versus volumul manual; sunt necesare exemple reale anonimizate și rata de eroare acceptabilă. Documentul Etapei 1 descrie și contractul de potrivire.
- **Limită aprobată pentru DEMO:** D-013 stabilește regula exactă și unică, cu scor 100. Acceptarea automată în REAL rămâne deschisă.

## Q-010 · Formatul real al listei de plată
- **Status:** open
- **Blocks:** Generarea listei de plată în formatul necesar utilizării reale.
- **Who answers:** User
- **Options, impact, information needed:** Vezi rândul Q-010 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-011 · Retenția și ștergerea datelor bancare și personale
- **Status:** open
- **Blocks:** Stabilirea câmpurilor personale stocate, mascării descrierilor bancare, perioadei de retenție și regulilor de ștergere/audit.
- **Who answers:** User, cu administratorul asociației
- **Options, impact, information needed:** Vezi rândul Q-011 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-012 · Politica de deduplicare a importurilor
- **Status:** open
- **Blocks:** Alegerea cheilor unice pentru fișiere și tranzacții, comportamentul la reimport, coliziunile fingerprint și cazurile în care două tranzacții identice sunt legitime.
- **Who answers:** User, după examinarea formatelor reale și a unui exemplu anonimizat
- **Options, impact, information needed:** Vezi rândul Q-012 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Limită aprobată pentru DEMO:** D-012 fixează SHA-256 și unicitatea pe lună pentru fiecare listă, extras al contului asociației sau justificativ al apartamentului. Cazurile reale rămân deschise.

## Q-013 · Granularitatea obligațiilor lunare și legătura membru-apartament
- **Status:** open
- **Blocks:** Cheia unică a obligației lunare, relația dintre apartament, proprietar și responsabilul de plată, intervalele istorice de responsabilitate și tratarea schimbărilor în interiorul unei luni.
- **Who answers:** User, cu administratorul asociației
- **Options, impact, information needed:** Vezi rândul Q-013 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Direcție propusă, neaprobată:** obligația aparține apartamentului, iar `ApartmentAssignment` păstrează intervalele istorice ale responsabilului. Nu se presupune proratarea la schimbarea responsabilului în cursul lunii; persoana responsabilă pentru luna respectivă și orice excepție trebuie confirmate.

## Q-014 · Corectarea și recalcularea penalităților istorice
- **Status:** open
- **Blocks:** Stabilirea modului de corectare a unei penalități deja calculată când se schimbă o regulă, o obligație sau datele sursă; istoricul nu trebuie rescris fără urmă.
- **Who answers:** User, cu administratorul asociației
- **Options, impact, information needed:** Vezi rândul Q-014 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.
- **Limită DEMO:** D-014 recalculează estimarea DEMO la afișare. Istoricul penalităților înregistrate contabil rămâne deschis.

## Q-015 · Tratamentul financiar și contabil al cheltuielilor
- **Status:** open
- **Blocks:** Deciziile privind recunoașterea financiară/contabilă a facturilor, legătura dintre factură și plată, data plății, corecțiile și prezentarea în rapoarte. Nu se presupun reguli până la confirmare.
- **Who answers:** Administratorul asociației sau contabilul
- **Options, impact, information needed:** Vezi rândul Q-015 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`; este necunoscuta principală pentru entitățile și rapoartele de cheltuieli.

## Q-016 · Profilul asociației per instalare
- **Status:** open
- **Blocks:** Stabilirea câmpurilor și sursei profilului unic folosit în interfață și documente, fără introducerea multi-tenancy.
- **Who answers:** Administratorul asociației
- **Options, impact, information needed:** Profil persistent în DB sau configurație per instalare; câmpuri minimale sau câmpuri folosite de rapoarte/documente. Impactul privește onboarding-ul, antetele documentelor și datele personale păstrate. Este necesară lista de câmpuri solicitată și cine o menține. Vezi rândul Q-016 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-017 · Semantica intervalelor de apartenență
- **Status:** open
- **Blocks:** Interpretarea `validFrom`/`validTo`, validitatea suprapunerilor și selectarea istoricului relevant pentru o obligație.
- **Who answers:** Administratorul asociației
- **Options, impact, information needed:** Capete inclusive sau interval semi-deschis; suprapuneri interzise global sau permise pentru tipuri distincte de relație; responsabil unic sau responsabilitate neatribuită până la clarificare. Impactul privește determinarea persoanei asociate obligației istorice. Sunt necesare exemple de schimbări de proprietar/locatar/responsabil și regula lor documentată. Vezi rândul Q-017 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-018 · Legătura membru–cont de portal
- **Status:** open
- **Blocks:** Acordarea accesului din portal la datele unui membru și revocarea accesului fără expunerea datelor altui membru.
- **Who answers:** Administratorul asociației
- **Options, impact, information needed:** Un cont pentru un membru; un cont pentru mai mulți membri ai aceleiași gospodării; acces delegat cu perioadă; dezactivarea portalului până la verificare. Impactul privește autorizarea și datele personale. Sunt necesare regula de reprezentare, verificarea identității, procedura de revocare și exemple de cazuri. Vezi rândul Q-018 din `docs/contracts/P25-FINANCIAL-CONTRACTS.md`.

## Q-019 · Durata maximă tehnică a sesiunii
- **Status:** answered
- **Blocks:** Nimic. D7 este clarificată pentru implementarea Etapei 4.
- **Evidence:** Aprobarea explicită a utilizatorului, 2026-11-26.
- **Answer:** Sesiunea persistentă nu expiră în mod obișnuit după 12 ore și folosește limita Better Auth de maximum 400 de zile. Poate expira înainte de delogarea manuală.
