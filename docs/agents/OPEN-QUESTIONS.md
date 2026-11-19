# Open questions — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Unknowns block work that depends on them. Only the user answers them.
> An evidence-backed proposed answer remains open until the user confirms it.
<!-- graffino-agentic:end -->

## Index
- Q-001 · Project purpose and runtime
- Q-002 · Stack and commands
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

---

## Q-001 · Project purpose and runtime
- **Status:** open
- **Blocks:** Runtime guidance in AGENTS.md; the project purpose is established by the approved P25 plan.
- **Who answers:** User

## Q-002 · Stack and commands
- **Status:** open
- **Blocks:** Verified project commands and installed versions; the planned stack is recorded in D-001.
- **Who answers:** User or future project files

## Q-003 · Release process
- **Status:** open
- **Blocks:** Documenting release branches, versioning, and deployment.
- **Who answers:** User or future project files

## Q-004 · Banca și formatele reale
- **Status:** open
- **Blocks:** Alegerea și implementarea parserelor pentru extrase reale, identificarea stabilă a tranzacțiilor și validarea soldurilor din extras.
- **Who answers:** User

## Q-005 · Regulile aplicabile din statut
- **Status:** open
- **Blocks:** Configurarea regulilor reale de obligații și penalități.
- **Who answers:** User

## Q-006 · Termenul de plată și perioada de grație
- **Status:** open
- **Blocks:** Calcularea scadențelor și stabilirea momentului de la care se pot calcula penalități reale.
- **Who answers:** User

## Q-007 · Procentul și plafonul penalităților
- **Status:** open
- **Blocks:** Configurarea calculului real al penalităților, inclusiv baza de calcul, acumularea și rotunjirea la bani întregi.
- **Who answers:** User

## Q-008 · Ordinea alocării plăților parțiale
- **Status:** open
- **Blocks:** Alocarea automată a plăților parțiale, avansurilor și supraplăților către obligații reale și păstrarea sumelor nealocate.
- **Who answers:** User
- **Direcție propusă, neaprobată:** alocarea începe cu cea mai veche obligație neachitată a responsabilului confirmat. Trebuie confirmat dacă „cea mai veche” înseamnă scadența sau perioada obligației, departajarea, ordinea între principal și penalități, tratamentul plăților parțiale, avansurilor și supraplăților. Sumele fără beneficiar sau fără instrucțiune rămân nealocate; propunerea este ca restul să fie derivat din tranzacția-sursă minus alocările active, fără tabel duplicat.

## Q-009 · Pragul potrivirii automate
- **Status:** open
- **Blocks:** Acceptarea automată a potrivirilor fără revizuire manuală.
- **Who answers:** User

## Q-010 · Formatul real al listei de plată
- **Status:** open
- **Blocks:** Generarea listei de plată în formatul necesar utilizării reale.
- **Who answers:** User

## Q-011 · Retenția și ștergerea datelor bancare și personale
- **Status:** open
- **Blocks:** Stabilirea câmpurilor personale stocate, mascării descrierilor bancare, perioadei de retenție și regulilor de ștergere/audit.
- **Who answers:** User, cu administratorul asociației

## Q-012 · Politica de deduplicare a importurilor
- **Status:** open
- **Blocks:** Alegerea cheilor unice pentru fișiere și tranzacții, comportamentul la reimport, coliziunile fingerprint și cazurile în care două tranzacții identice sunt legitime.
- **Who answers:** User, după examinarea formatelor reale și a unui exemplu anonimizat

## Q-013 · Granularitatea obligațiilor lunare și legătura membru-apartament
- **Status:** open
- **Blocks:** Cheia unică a obligației lunare, relația dintre apartament, proprietar și responsabilul de plată, intervalele istorice de responsabilitate și tratarea schimbărilor în interiorul unei luni.
- **Who answers:** User, cu administratorul asociației
- **Direcție propusă, neaprobată:** obligația aparține apartamentului, iar `ApartmentAssignment` păstrează intervalele istorice ale responsabilului. Nu se presupune proratarea la schimbarea responsabilului în cursul lunii; persoana responsabilă pentru luna respectivă și orice excepție trebuie confirmate.

## Q-014 · Corectarea și recalcularea penalităților istorice
- **Status:** open
- **Blocks:** Stabilirea modului de corectare a unei penalități deja calculată când se schimbă o regulă, o obligație sau datele sursă; istoricul nu trebuie rescris fără urmă.
- **Who answers:** User, cu administratorul asociației
