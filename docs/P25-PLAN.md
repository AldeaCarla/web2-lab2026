# P25 — Plan de implementare

**Status:** planul oficial BUILD GENERAL P25 este aprobat. Etapele 0–9.5 sunt închise. Etapa 10 este implementată și validată local autonom; publicarea pe GitHub și eventuala expunere a istoricului așteaptă aprobări separate. Modelul Etapei 2 rămâne o bază de proiectare. Schema implementată, regulile aprobate și funcțiile amânate sunt descrise în etapele de mai jos.

**Scop:** aplicație web pentru o singură asociație per instalare, fără multi-tenancy. P25 gestionează importul extraselor, reconcilierea, obligațiile și plățile membrilor, penalitățile, rapoartele și portalul. Scopul final este delimitat de enunțul original și de D-023.

Planul pornește de la cerințele P25 furnizate și aprobate de utilizator. Necunoscutele despre reguli și formate reale rămân deschise în [registrul întrebărilor](agents/OPEN-QUESTIONS.md). Constrângerile aprobate sunt în [registrul deciziilor](agents/DECISIONS.md), iar arhitectura țintă este rezumată în [ARCHITECTURE.md](agents/ARCHITECTURE.md).

Enunțul original este păstrat în [ENUNT-P25.md](predare/ENUNT-P25.md). [Matricea de conformitate](predare/CONFORMITATE.md) separă dovezile sintetice de cerințele dependente de documente reale.

Contractele propuse pentru Etapa 1 sunt în [P25-FINANCIAL-CONTRACTS.md](contracts/P25-FINANCIAL-CONTRACTS.md). Ele separă deciziile aprobate de regulile care așteaptă confirmarea administratorului sau contabilului; schema și migrările nu se schimbă înaintea aprobării și a intrărilor necesare.

Modelul de date pentru Etapa 2 este descris în [P25-DATA-MODEL-PROPOSAL.md](plans/P25-DATA-MODEL-PROPOSAL.md). Etapa 2 este acceptată ca bază de proiectare; modelul rămâne propunere, nu schemă definitivă, și nu este implementat integral în schema Prisma sau migrarea curentă.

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

Fiecare instalare deservește o singură asociație; nu există identificator de tenant sau selector multi-asociație. Aplicația clasifică ieșirile bancare și separă retururile. Modulul complet de cheltuieli descris în planurile istorice este în afara scopului final stabilit prin D-023. D-010 rămâne constrângere pentru orice extindere viitoare aprobată.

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

Modelul conceptual și propunerea de schemă au fost elaborate în etapa 2 și sunt baza de proiectare acceptată. Implementarea lor în Prisma și migrări rămâne un pas separat, supus întrebărilor deschise relevante. Ordinea alocării plăților, perioada de grație și parametrii penalităților reale rămân neclarificate.

## API propus

Rutele de mai jos sunt grupări de lucru, nu contracte API aprobate. Contractele exacte se definesc înainte de implementarea fiecărui flux.

- `/api/imports` — încărcare, previzualizare, validare și confirmare idempotentă a importului.
- `/api/reconciliation` — tranzacții, sugestii explicabile și decizii manuale.
- `/api/allocations` — alocarea și revizuirea plăților.
- `/api/penalties` — calcul pe baza regulilor configurate.
- `/api/reports` — exportul PDF autorizat pentru lista de întreținere, raportul de reconciliere și raportul financiar.
- `/api/member` — datele accesibile membrului autentificat.

Toate operațiile cu date verifică autorizarea și mediul pe server.

## Fluxuri utilizator

1. Administratorul lucrează într-un mediu clar marcat DEMO sau REAL.
2. Încarcă un extras; parserul corespunzător produce o previzualizare cu erori și duplicate.
3. După confirmare, tranzacțiile valide se importă atomic și idempotent.
4. Etapa 6 confirmă potrivirile exacte și unice din scenariul Bloc A DEMO, cu scor și explicație (D-013). Criteriile suplimentare rămân în proiectarea fluxurilor viitoare.
5. Cazurile incerte ajung la revizuire manuală.
6. Administratorul și casierul confirmă asocierile și alocă manual încasări parțiale conform D-014. Avansurile, supraplățile și împărțirea unei încasări sunt amânate.
7. Etapa 7 afișează cheltuielile identificate din extrasele bancare. Modulul complet de cheltuieli rămâne în scopul general, cu funcțiile enumerate la această etapă amânate.
8. Administratorul și casierul consultă cele trei rapoarte și descarcă PDF. Raportul financiar include cheltuielile bancare pe categorii. Documentele justificative rămân în fluxul de import.
9. Membrul autentificat își poate accesa numai informațiile proprii.

## Testare

- **Vitest, unitar:** parsere și validări, chei de deduplicare, sume în bani întregi, scoruri și explicații de potrivire, alocări, penalități și ecuația soldului.
- **Vitest, integrare:** import tranzacțional și idempotent, relații și constrângeri Prisma, separarea DEMO/REAL, verificări de rol și acces la date.
- **Playwright, E2E:** previzualizare și confirmare import, revizuire manuală, generarea rapoartelor și portalul membrului cu acces limitat. În Etapa 8, D-015 se verifică prin infrastructura de testare existentă și probă în browser. Configurarea Playwright rămâne pentru etapa de testare și livrare.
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
2. **Model de date — închis ca bază de proiectare:** `plans/P25-DATA-MODEL-PROPOSAL.md` este acceptat ca referință de proiectare. Modelul rămâne propunere, nu schemă definitivă; schema Prisma și migrarea actuală implementează numai fundația inițială. Orice extindere structurală ulterioară necesită o propunere concretă și clarificarea întrebărilor deschise care îi afectează structura.
3. **Date demonstrative — închis:** 20 de apartamente DEMO și exact 60 de obligații Build 2 (una per apartament pentru fiecare dintre trei luni); două fișiere fictive documentate (CSV și JSON), sume exprimate în RON și marcaj DEMO vizibil. Setul sintetic documentat în `fixtures/demo-stage3/` adaugă scenarii pentru istoric de apartenență, obligații, tranzacții, alocări ipotetice, referințe neclare, facturi/plăți de furnizori, corecții și reversări. Numai entitățile suportate de schema curentă se încarcă în baza izolată `p25_test`; scenariile pentru furnizori, alocări, corecții și penalități rămân descriptive. Nicio regulă financiară ipotetică din fixture-uri nu devine regulă aprobată. Fișierele sunt exemple independente, fără parser sau import; importul este în Etapa 5.
4. **Autentificare, sesiuni și autorizare — închis:** Better Auth/Prisma, invitații, sesiuni, verificări server-side, roluri, separarea DEMO/REAL, administrarea conturilor și auditul operațiunilor de cont sunt implementate și verificate. Schema și migrarea Etapei 4 sunt adăugate fără modificarea migrației inițiale. Conform D-011, sesiunea persistentă nu expiră obișnuit după 12 ore, dar poate expira înainte de delogarea manuală, cel târziu după 400 de zile. Fluxul de recuperare a parolei este pregătit prin sender configurabil; livrarea efectivă a e-mailurilor necesită configurarea ulterioară a unui furnizor. La închiderea Etapei 4, Q-018 era încă deschisă. D-016 o rezolvă pentru portalul membrilor din Etapa 9. Auditul npm curent este documentat în `docs/security/DEPENDENCY-AUDIT-2026-11-26.md`; nu s-au aplicat remedieri automate.
5. **Import documente didactice:** Blocul A, apartamentele 1–19, ianuarie–martie 2026. Administratorul și casierul pot valida și confirma 3 liste Excel, 3 extrase PDF ale asociației și 6 justificative PDF ale locatarilor. Importul este atomic și idempotent. Numai extrasele asociației generează tranzacții. Scenariul folosește baza locală separată `p25_demo_stage5`. Vezi [ghidul Etapei 5](demo/STAGE5-IMPORT.md) și D-012. Formatele și cheile reale rămân deschise în Q-004 și Q-012.
6. **Reconciliere:** potrivire exactă și unică după apartament, lună și sumă în scenariul Bloc A DEMO, cu explicație și scor. Un singur ecran permite filtrarea, asocierea manuală și anularea. Regulile învățate și criteriile după nume sau IBAN sunt în afara Etapei 6. Vezi D-013 și [ghidul de reconciliere](demo/STAGE6-RECONCILIATION.md).
7. **Alocări, cheltuieli și penalități:** mai multe încasări alocate manual unei obligații, principal datorat/achitat/rămas, ieșiri bancare grupate pe lună și categorie și penalitate estimată separat în DEMO, conform D-014. Sunt amânate avansurile, supraplățile, împărțirea unei încasări între obligații, registrul furnizorilor, contractele, facturile și evidența facturilor neachitate. Vezi [ghidul Etapei 7](demo/STAGE7-FINANCES.md).
8. **Rapoarte — închis:** lista de întreținere, raportul de reconciliere și raportul financiar cu ieșiri pe categorii, pentru o lună disponibilă sau toate lunile. Acces administrator/casier, ecran comun și export PDF A4 generat la cerere. D-008 se verifică exact pe cont. D-015 fixează comportamentul pentru extrase discontinue, denumirile asociației și separarea DEMO/REAL. Vezi [ghidul Etapei 8](demo/STAGE8-REPORTS.md).
9. **Portal membri și audit — închis:** portal membru, audit, separare DEMO/REAL și acces numai la datele permise într-o instalare pentru o singură asociație. Autorizarea server-side și sesiunile sunt stabilite în Etapa 4; Q-018 este rezolvată prin D-016. Portalul afișează obligațiile din lunile integral cuprinse în atribuirea activă și plățile alocate din interval. Jurnalul administratorului filtrează evenimentele după acțiune și respectă domeniul autorizat. Vezi [ghidul Etapei 9](demo/STAGE9-PORTAL-AUDIT.md).
9.1. **Redesign UI/UX — închis:** identitate vizuală comună, navigare adaptată la rol și ecran, fluxuri de autentificare restilizate, dashboard DEMO cu indicatori și grafice și portal optimizat pentru telefon. Verificările tehnice și validarea vizuală și manuală au fost confirmate. Vezi [DS-002](design/DESIGN.md#ds-002--redesign-uiux-etapa-91).
9.2. **Formate bancare și deduplicare avansată — finalizată tehnic:** profilurile sintetice CSV/XLSX au fost validate manual în `p25_test`. Backupul privat a fost verificat prin restaurare. Migrarea a trecut probele pe copia izolată și a fost aplicată în `p25_demo_stage5`, fără migrări restante, cu datele și indicatorii Bloc A păstrați. Verificarea manuală a aplicației principale a fost finalizată. Backupul și copia izolată sunt păstrate. Compatibilitatea cu exporturi autentice rămâne neconfirmată, iar o asociație reală nu a validat fluxul. Vezi [ghidul Etapei 9.2](demo/STAGE92-BANKING.md).
9.3. **Potrivire avansată și alocări — finalizată:** identificare explicabilă, alocări pe tranșe, avansuri și returnări conform D-019 și D-020. Au trecut 49 de teste unitare și 38 PostgreSQL. Pe setul sintetic, 64 din 80 de plăți au fost potrivite automat corect (80%), cu zero potriviri automate greșite. Validarea manuală în `p25_test`, restaurarea backupului, migrarea pe copia izolată și în `p25_demo_stage5` și validarea manuală a aplicației principale sunt confirmate. Datele istorice și totalurile Bloc A au fost păstrate. Cheia HMAC DEMO este configurată persistent și privat, iar automatizările REAL rămân dezactivate. Compatibilitatea cu extrase autentice și validarea de către o asociație reală rămân neconfirmate. Vezi [ghidul Etapei 9.3](demo/STAGE93-ALLOCATIONS.md).
9.4. **Penalități DEMO — închisă:** politici versionate, scadență și grație, plafon, calcul pe tranșe, anulări, corecții și integrare cu rapoartele. Au trecut validarea manuală, probele izolate și verificarea aplicației principale după migrare. Backupul a fost verificat prin restaurare. Tabelele noi sunt goale, iar publicarea primei politici DEMO rămâne o operațiune separată. REAL rămâne necalculată. Vezi [ghidul Etapei 9.4](demo/STAGE94-PENALTIES.md).
9.5. **Roluri, portal și notificări — închisă:** patru roluri, granturi explicite, portaluri separate, extras personal lunar și alerte la scadență conform D-022. Migrarea din `p25_demo_stage5` a păstrat datele și indicatorii Bloc A. Au fost verificate cele 11 migrări, accesul administratorului existent și concordanța ecran–PDF în Chrome la 1440 și 390 px. Vezi [ghidul Etapei 9.5](demo/STAGE95-ROLES-PORTAL.md). Validarea pentru 9.5, Etapa 10 și finalizarea P25 este autonomă.
10. **Verificare finală și predare — validată local:** conformitate cu enunțul original, hash T4 fără migrare, instalare reproductibilă, 73 teste unitare, 48 PostgreSQL, 4 probe Playwright, GitHub Actions și materiale academice. Workflow-ul GitHub nu a rulat încă. Publicarea și deploy-ul necesită aprobări distincte. Vezi [ghidul de predare](predare/INSTALARE.md) și [raportul final](predare/VALIDARE-FINALA.md).

## Întrebări deschise

- Q-004 — banca și formatele reale.
- Q-005 — regulile aplicabile din statut.
- Q-006 — termenul de plată și perioada de grație.
- Q-007 — procentul și plafonul penalităților.
- Q-008 — ordinea alocării plăților parțiale.
- Q-009 — pragul potrivirii automate.
- Q-010 — formatul real al listei de plată.
- Q-011–Q-017 — retenție, deduplicare, granularitate și responsabilitate contabilă, corectări, tratamentul cheltuielilor, profilul asociației și tipurile extinse de relații. Accesul portalului este reglementat de D-016.

Aceste întrebări nu au răspunsuri presupuse. Tratamentul financiar și contabil al cheltuielilor rămâne Q-015, până la confirmarea administratorului sau contabilului. Dacă demo-ul are nevoie de valori ilustrative, acestea vor fi documentate explicit ca temporare și fictive.
