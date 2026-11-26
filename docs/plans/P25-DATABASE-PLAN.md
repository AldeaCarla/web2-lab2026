# Plan propus — modelul bazei de date și migrarea inițială P25

**Stare:** plan istoric de modelare; Etapa 2 a acceptat `P25-DATA-MODEL-PROPOSAL.md` ca bază de proiectare. Acest document mai vechi rămâne doar o propunere tehnică, nu este aprobat pentru execuție și nu definește schema definitivă. Nu modifică schema Prisma. Câmpurile și constrângerile de mai jos rămân propuneri supuse revizuirii înainte de implementare.

**Limită de autoritate:** acest plan de modelare este mai vechi și mai îngust decât planul oficial BUILD GENERAL P25. Nu poate restrânge scope-ul aprobat sau schimba deciziile D-006/D-009/D-010. BUILD GENERAL cere o singură asociație per instalare și modulul complet de cheltuieli: furnizori, facturi, categorii, documente justificative, plăți integrale/parțiale, solduri neachitate, corecții și rapoarte. Nicio mișcare reprezentată de o plată furnizor și tranzacția sa bancară nu se numără de două ori. Tratamentul contabil rămâne Q-015; acest text nu aprobă reguli contabile.

**Modelul curent de referință pentru revizuire:** [P25-DATA-MODEL-PROPOSAL.md](P25-DATA-MODEL-PROPOSAL.md), creat în Etapa 2. Tabelele și câmpurile de mai jos rămân propuneri istorice, subordonate acestei analize și răspunsurilor Q-004–Q-018.

## Scop și limite

Definirea modelului relațional de bază și a migrării inițiale pentru asociație, apartamente, membri și domeniile financiare necesare P25. Nu include implementarea importului, reconcilierea, penalitățile, portalul, autentificarea completă sau date seed. Nu inventează reguli statutare, formate bancare ori date reale. Acestea rămân în întrebările deschise existente.

## Entități și relații propuse

| Entitate | Relații principale | Câmpuri importante propuse |
|---|---|---|
| `User` | roluri; evenimente de audit | id, email normalizat, nume afișat, status, createdAt, updatedAt |
| `Role` / `UserRole` | utilizator ↔ rol, acces scoped la mediu | cod rol, userId, roleId, environment pentru grant; codurile și permisiunile se confirmă înaintea auth-ului |
| `Apartment` | atribuiri de membri; obligații | id, environment, etichetă/număr local, status |
| `Member` | atribuiri de apartament; user opțional; potriviri și obligații | id, environment, nume afișat, status, userId opțional; PII minimă, acces limitat |
| `ApartmentAssignment` | apartament ↔ membru pe interval; obligații emise în acel interval | id, environment, apartmentId, memberId, relationType (owner/responsible, propus), validFrom, validTo opțional |
| `BankAccount` | extrase | id, environment, etichetă, bancă opțională, identificator mascat/tokenizat, monedă |
| `Statement` | cont bancar; tranzacții; rezultat de reconciliere | id, environment, bankAccountId, format/parser version, perioadă, checksum fișier, sold inițial/final în bani, status import |
| `Transaction` | extras; alocări; sugestii de potrivire | id, environment, statementId, externalId opțional, bookedAt, amountMinor pozitiv, currency, direction, description protejată/minimizată, dedupKey opțional |
| `Obligation` | aparține unui apartament; alocări; penalități; responsabilitate istorică prin `ApartmentAssignment` | id, environment, apartmentId, period, amountMinor, currency, dueAt opțional, status; assignment-ul folosit la emitere poate fi păstrat ca proveniență după aprobarea regulii |
| `Allocation` | tranzacție ↔ principalul obligației sau evaluarea unei penalități | id, environment, transactionId, obligationId, targetType (principal/penalty, propus), penaltyAssessmentId opțional, amountMinor pozitiv, source (manual/automatic), createdAt, createdBy; corecțiile păstrează reversări/istoric |
| `MatchSuggestion` | tranzacție ↔ candidat membru sau obligație; istoric de decizii | id, environment, transactionId, candidateMemberId/candidateObligationId, score integer, explanation, ruleVersionId, status |
| `MatchDecision` | sugestie ↔ jurnal append-only al deciziilor administratorului | id, environment, suggestionId, actorUserId, decision, previousStatus, note, decidedAt |
| `MatchingRule` / `MatchingRuleVersion` | reguli de sugestie și versiuni imuabile, limitate la mediu | id, environment, nume; versiunea păstrează config, prag și versiune algoritm după aprobare |
| `PenaltyRule` / `PenaltyRuleVersion` | regula logică ↔ versiuni imuabile; versiune ↔ evaluări | id, environment; versiune cu parametri validați, effectiveFrom/To, recordedAt; valorile reale blocate de Q-005–Q-007 |
| `PenaltyAssessment` | obligație ↔ versiunea regulii; corecții anterioare | id, environment, obligationId, ruleVersionId, calculationPeriod, principalBasisMinor, amountMinor, calculatedAt, supersedesAssessmentId/status |
| `ReconciliationRun` | extras/cont ↔ rezultat de reconciliere auditat | id, environment, statementId, openingBalanceMinor, receiptsMinor, expensesMinor, calculatedClosingMinor, statementClosingMinor, differenceMinor, computedAt, computedBy, version/status |
| `AuditEvent` | actor opțional; țintă logică și mediu | id, environment, actorUserId, action, entityType/id, occurredAt, metadate minimizate |

### Potriviri și decizii

`MatchSuggestion` reprezintă o propunere pentru o tranzacție și un candidat, nu o regulă. Candidatul este tipizat ca membru sau obligație; relațiile către candidat trebuie să includă mediul și să aibă chei străine verificabile. O sugestie conține scor întreg, explicație structurată (criterii care au contribuit, fără a copia date personale inutil), versiunea regulii/algoritmului și statusul curent.

Scorul este propus ca întreg într-o scară fixă, de exemplu 0–10.000 (0–100% în puncte de bază), pentru a evita valori `float`. Scara și pragul de acceptare automată nu sunt aprobate; pragul rămâne Q-009. Unicitatea tranzacție-candidat-versiune trebuie verificată la generarea repetată a sugestiilor.

`MatchDecision` păstrează fiecare acceptare, respingere, amânare sau schimbare manuală cu actor, timp, decizie, status anterior și notă opțională. Istoricul este append-only; o corectare creează o nouă decizie și nu șterge decizia precedentă. Starea curentă poate fi derivată din ultima decizie sau păstrată în `MatchSuggestion` ca proiecție actualizată tranzacțional.

### Obligații lunare și responsabilități

`Obligation` aparține `Apartment`, nu `Member`. `ApartmentAssignment` păstrează separat istoricul membrilor asociați apartamentului, tipul relației (de exemplu proprietar sau responsabil de plată, propus) și intervalul de valabilitate. La schimbare se încheie intervalul vechi și se adaugă o atribuire nouă; obligațiile vechi rămân legate de apartament și nu se rescriu. După aprobarea regulii de emitere se poate salva și `responsibleAssignmentId` ca dovadă a atribuirii consultate atunci, fără a schimba apartamentul ca titular al obligației.

`Obligation` păstrează perioada lunară, `apartmentId`, `amountMinor`, moneda, `dueAt` dacă este cunoscut și statusul/proiecția soldului. Penalitatea calculată este separată de principal. Schimbarea responsabilului în cursul lunii nu produce proratare automată și nu mută obligația la alt apartament. Persoana responsabilă pentru luna respectivă, cheia unică și orice eventuală regulă pentru perioade parțiale rămân deschise în Q-013; nu se presupune cine este debitorul legal.

### Penalități și istoric

`PenaltyRule` identifică regula logică, iar `PenaltyRuleVersion` păstrează versiuni imuabile cu perioada efectivă și parametrii confirmați. `PenaltyAssessment` înregistrează versiunea aplicată, obligația, intervalul calculului, baza în bani, suma calculată în bani întregi și timpul calculării. Recalcularea adaugă o evaluare nouă și referă evaluarea înlocuită; nu suprascrie istoricul. Corectarea, anularea și efectul retroactiv al regulilor rămân Q-014. Ratele, perioada de grație, plafonul, baza și rotunjirea rămân Q-005–Q-007.

### Plăți, alocări și rest nealocat

O plată intrată rămâne o tranzacție bancară imuabilă și este sursa unică de adevăr pentru suma primită. `Allocation` înregistrează fiecare parte alocată unei obligații, cu sumă pozitivă în bani întregi, autor și sursă manuală/automată. Propunerea de ordonare este cea mai veche obligație neachitată a responsabilului: întâi după scadență, apoi după perioadă. Definiția și departajarea necesită răspunsul la Q-008 și nu se implementează încă.

- Plata parțială produce o alocare parțială; soldul rămas al principalului se calculează separat de evaluările de penalitate. Dacă utilizatorul confirmă plata penalității, `targetType` și `penaltyAssessmentId` indică evaluarea exactă; ordinea între principal și penalitate rămâne Q-008.
- Totalul alocărilor active pentru o tranzacție nu poate depăși valoarea ei de încasare. Verificarea concurentă se face tranzacțional pe server.
- Soldul nealocat curent se calculează din tranzacție minus totalul alocărilor active (către principal și penalități): `unallocatedMinor = incomingTransactionMinor - sum(activeAllocationMinor)`. Tranzacția și jurnalul de alocări/reversări păstrează datele necesare; nu se adaugă un tabel duplicat `UnallocatedBalance`.
- Supraplata sau avansul rămâne diferența nealocată a tranzacției; nu se transferă automat către o obligație viitoare până la aprobarea Q-008.
- Dacă plătitorul/beneficiarul nu este identificat, soldul rămâne nealocat și nu se leagă arbitrar de membru.
- Corectarea unei alocări se înregistrează ca reversare și alocare nouă, nu ca ștergere sau editare fără istoric.

Q-008 trebuie să confirme ordinea principal/penalitate, aplicarea avansurilor și supraplăților și modul de corectare a alocărilor. Propunerea curentă păstrează orice diferență nealocată derivată din tranzacție; dacă se cere ulterior un registru separat, trebuie demonstrat un motiv funcțional/auditabil și evitată dublarea sursei de adevăr. Schimbarea responsabilului rămâne în Q-013.

### Reconciliere exactă și auditabilă

`ReconciliationRun` este o propunere de snapshot imuabil legat de un extras și cont. Păstrează soldul inițial din sursă, încasările și cheltuielile calculate din tranzacții, soldul final calculat, soldul final din extras, diferența, data, actorul și versiunea metodei de calcul. Ecuația D-008 rămâne exactă în bani întregi:

`calculatedClosingMinor = openingBalanceMinor + receiptsMinor - expensesMinor`

Convenție propusă: `differenceMinor = calculatedClosingMinor - statementClosingMinor`; reconcilierea este închisă numai când diferența este zero. O rerulare sau corectare creează un nou `ReconciliationRun` legat de cel precedent, astfel încât rezultatele anterioare să rămână auditabile. Semnul tranzacției, comisioanele, retururile și sursa soldurilor se confirmă pe formatele reale (Q-004).

Toate sumele monetare se păstrează ca numere întregi de bani (`amountMinor`), niciodată `float`. Moneda poate rămâne explicită chiar dacă domeniul curent prevede RON. Semantica semnului și direcției debit/credit trebuie confirmată pe baza formatelor reale înaintea parserelor.

## Izolare DEMO/REAL

Propunere de bază: toate înregistrările domeniului asociației poartă `environment` (`DEMO` sau `REAL`), inclusiv `Apartment`, `Member`, atribuirile istorice și entitățile financiare. Identitatea globală `User` și catalogul `Role` pot rămâne fără mediu; legătura drepturilor (`UserRole`/acces) este scoped la mediul autorizat. Serverul determină mediul; clientul nu îl poate alege ca valoare de încredere. Citirile și scrierile îl filtrează obligatoriu.

Pentru integritatea la nivel de bază, propun chei unice `(id, environment)` și chei străine compuse `(relatedId, environment)`. Același model trebuie aplicat pe toate relațiile de domeniu:

| Relație | Verificare propusă |
|---|---|
| `ApartmentAssignment` → `Apartment`, `Member` | aceeași pereche ID + mediu |
| `Obligation` → `Apartment`, `responsibleAssignmentId` opțional → `ApartmentAssignment` | aceeași pereche ID + mediu; apartamentul rămâne titularul obligației |
| `Statement` → `BankAccount` | aceeași pereche ID + mediu |
| `Transaction` → `Statement` | aceeași pereche ID + mediu |
| `Allocation` → `Transaction`, `Obligation`, `PenaltyAssessment` opțional | aceeași pereche ID + mediu; evaluarea penalității trebuie să aparțină aceleiași obligații |
| `MatchSuggestion` → `Transaction`, candidat tipizat | aceeași pereche ID + mediu; candidatul membru sau obligație are FK verificabilă |
| `MatchDecision` → `MatchSuggestion` | aceeași pereche ID + mediu; actorul verificat separat prin autorizare |
| `MatchingRuleVersion` → `MatchingRule` | aceeași pereche ID + mediu |
| `PenaltyRuleVersion` → `PenaltyRule` | aceeași pereche ID + mediu |
| `PenaltyAssessment` → `Obligation`, `PenaltyRuleVersion` | aceeași pereche ID + mediu |
| `ReconciliationRun` → `Statement` | aceeași pereche ID + mediu; contul se rezolvă prin extras |
| `UserRole`/acces → `User`, `Role` | user și role pot fi globale, dar grant-ul include mediul |
| Actor (`Allocation.createdBy`, `MatchDecision.actorUserId`, `ReconciliationRun.computedBy`, `AuditEvent.actorUserId`) → `User` | identitatea poate fi globală; accesul actorului este autorizat în mediul eventului |
| `AuditEvent` → țintă logică | environment obligatoriu; referința polimorfă verificată de serviciul server-side și păstrată în audit |

Cheile compuse împiedică referințele între medii chiar dacă ID-urile sunt cunoscute. Implementabilitatea relațiilor compuse Prisma și SQL-ul migrării trebuie verificate înainte de a aproba schema.

Alternative de evaluat, fără schimbarea deciziei D-006: baze separate per mediu (izolare mai puternică, cost operațional și raportare între medii mai complexe) sau scheme separate (complexitate de migrare/configurare). Row-level security poate fi un control suplimentar, nu înlocuiește contextul autorizat server-side.

O instalare are o singură asociație (D-009); nu se adaugă tenant ID sau rutare multi-asociație. Baza `p25_test` rulează într-un cluster Docker separat, cu volum separat și rol fără superuser/createdb/createrole. Testele verifică endpoint-ul, baza, rolul și drepturile de conectare înaintea oricărei scrieri; această infrastructură nu schimbă separarea DEMO/REAL a bazei aplicației.

## Scope-ul modulului de cheltuieli aprobat

Modelul de business trebuie să acopere furnizori, facturi, categorii, documente justificative, plăți integrale și parțiale, solduri neachitate, corecții și rapoarte. Acestea sunt cerințe de scope; schema, câmpurile, momentul recunoașterii, legătura contabilă și efectul corecțiilor nu se deduc în acest plan. O plată către furnizor legată de o tranzacție bancară se raportează o singură dată conform D-010. Confirmarea detaliilor financiare și contabile rămâne Q-015.

## Integritate și deduplicare

- `Statement` funcționează în propunere și ca înregistrare a importului: cont, mediu, checksum fișier, format/parser version, interval, stare de previzualizare/confirmare și momentul confirmării. Necesitatea unei entități separate `ImportBatch` depinde de formatele reale și de posibilitatea ca un fișier să conțină mai multe extrase (Q-004).
- Reimportul aceluiași fișier este idempotent prin cheie unică propusă `(environment, bankAccountId, fileChecksum)`. Politica exactă rămâne Q-012.
- Când banca oferă ID extern stabil, unicitatea tranzacției este scoped la `(environment, bankAccountId, externalId)`.
- Fără ID stabil: fingerprint din câmpurile normalizate ale formatului confirmat. Componentele fingerprintului și normalizarea se stabilesc numai după examinarea unui exemplu anonimizat (Q-004, Q-012).
- Duplicate detectate în previzualizare se marchează și se explică; datele nu se șterg automat înaintea confirmării tranzacției.
- Coliziunea fingerprint nu trebuie să elimine tranzacții legitime identice; cazurile ambigue se păstrează pentru revizuire, conform D-003 și D-004.
- Importul confirmat scrie tranzacțiile și statusul extrasului atomic; cheia unică din DB protejează și împotriva confirmărilor concurente.
- `Allocation.amountMinor` trebuie să fie pozitiv; validarea că totalul alocărilor nu depășește suma tranzacției cere logică tranzacțională server-side și test dedicat, nu doar un `CHECK` simplu pe rând.
- Unicitate pentru perioada obligației la nivelul combinației de apartament, perioadă și tip dacă tipurile sunt aprobate ulterior.
- Constrângeri de perioadă, statusuri și câmpuri obligatorii se finalizează după clarificarea regulilor, fără valori hardcodate presupuse.
- Ștergerea datelor financiare trebuie să păstreze urmele de audit și să respecte politica de retenție, încă neconfirmată.

## Migrare inițială

1. Confirmarea planului și a câmpurilor blocate de întrebările deschise.
2. Definirea enum-urilor și tabelelor, cheilor străine, unicităților și check-urilor.
3. Generarea migrării Prisma pentru o bază goală și revizuirea SQL-ului produs.
4. Aplicarea migrării pe PostgreSQL curat și validarea relațiilor compuse DEMO/REAL.
5. Adăugarea datelor demo într-o etapă separată, fictive și marcate vizibil; nu în această migrare structurală.

## Teste planificate

- Migrările se aplică pe o bază PostgreSQL goală, iar schema rezultată este validă.
- Inserarea și citirea relațiilor cu același mediu reușesc; referințele între medii sunt respinse de constrângerea bazei.
- Teste de integrare pentru fiecare relație din matricea DEMO/REAL, inclusiv asignarea apartamentului, candidatului de potrivire și evaluării penalității.
- Filtrarea server-side nu expune date din celălalt mediu când mediul cererii este manipulat.
- Sumele sunt stocate ca întregi; cazuri cu valori mari și adunări de alocări nu trec prin floating point.
- Constrângerile resping duplicatele cu ID extern stabil și cheia de fișier repetată.
- Fingerprinturile ambigue nu șterg tranzacții distincte fără revizuire.
- Scorul și explicația sugestiei persistă; fiecare decizie de revizuire rămâne vizibilă după decizii ulterioare.
- Schimbarea atribuirii apartamentului nu rescrie obligațiile istorice; intervalele de valabilitate nu se suprapun nepermis după regula ce va fi confirmată.
- Penalitățile păstrează versiunea regulii și fiecare calcul/recalculare fără a suprascrie evaluările anterioare.
- Alocările nu depășesc limitele definite de regulile aprobate.
- Soldul nealocat derivat rămâne exact după alocări și reversări și nu se dublează într-un registru separat.
- Reconcilierea respectă ecuația D-008 în bani întregi; diferența zero marchează rezultatul ca reconciliat, iar o rerulare păstrează rezultatul anterior.
- Auditul păstrează actorul și acțiunea fără a copia inutil date sensibile.

## Fișiere care ar putea fi afectate la implementare

- `prisma/schema.prisma`
- `prisma/migrations/<timestamp>_initial_p25/migration.sql`
- `src/lib/prisma.ts` sau helper-ele server-side de acces la date
- fișiere de test pentru schema/migrare și izolare
- documentația de arhitectură/plan, numai dacă modelul aprobat o cere

## Riscuri și alternative

- **Prisma și relațiile compuse cu mediu:** validați generatorul și SQL-ul efectiv; alternativa este SQL de migrare cu constrângeri explicite și verificare repetabilă.
- **Fingerprint fără format confirmat:** așteptați Q-004; alternativ, impuneți revizuire manuală pentru duplicate incerte.
- **PII în descrieri bancare:** minimizare și acces restricționat; stabiliți retenția și mascarea cu utilizatorul înainte de date reale.
- **Model prea rigid înaintea interviului:** păstrați câmpurile configurabile minimale și amânați stările/regulile până la confirmare.
- **Izolare exclusiv în aplicație:** insuficientă pentru D-006; combinați context server-side cu constrângeri relaționale în DB.
- **Sensul sumei și alocărilor neclar:** separați amount/direction ca propunere și validați pe un extras anonimizat înainte de contractarea parserului.
- **Dublarea restului nealocat:** un registru separat poate diverge de tranzacție și alocări; folosiți tranzacția ca sursă unică și calculați restul din alocările active.
- **Istoricul responsabilității:** intervale suprapuse sau schimbări în mijlocul lunii pot atribui responsabilitatea greșit; regula responsabilului rămâne Q-013, iar proratarea nu este presupusă.
- **Scorul sugestiei:** scara fixă poate sugera precizie statistică nevalidată; pragul și interpretarea rămân Q-009 și trebuie explicate utilizatorului.
- **Versiuni de penalitate:** recalculările pot schimba solduri deja raportate; păstrați evaluări imuabile și nu aplicați retroactiv fără răspunsul Q-014.

## Knowledge used

| Sursă | Verdict pentru acest plan |
|---|---|
| `docs/P25-PLAN.md`, etapa 2 și `P25-DATA-MODEL-PROPOSAL.md` | Acceptat ca bază de proiectare; detaliile rămân propuse și nu sunt schema definitivă. |
| D-001 — stack | Urmat: PostgreSQL și Prisma. |
| D-002 — sume în bani întregi | Urmat: fără `float`. |
| D-003 — import idempotent | Urmat ca cerință pentru cheile de deduplicare; formula rămâne neconfirmată. |
| D-004 — potriviri explicabile | Urmat; `MatchSuggestion` și `MatchDecision` sunt propuneri de persistență a scorului, explicației și deciziilor. |
| D-005 — penalități configurabile | Urmat; versiunile regulii și evaluările sunt separate, parametrii reali rămân deschiși. |
| D-006 — separare DEMO/REAL | Urmat; cheile compuse sunt o propunere tehnică de aplicare, nu o nouă decizie. |
| D-007 — autorizare server-side | Urmat; baza de date nu înlocuiește verificarea serverului. |
| D-008 — închiderea raportului | Urmat ca test ulterior pentru raportare; nu dictează schema inițială. |
| Q-004 — bancă/formate reale | Necunoscut; blochează formula exactă de fingerprint. |
| Q-005–Q-008 — statut, scadențe, penalități, ordine alocări | Necunoscute; blochează câmpurile și regulile care ar codifica aceste comportamente. Direcția pentru oldest-first rămâne neaprobată. |
| Q-009 — prag potrivire automată | Necunoscut; blochează pragul, nu persistența scorului/explicației. |
| Q-011–Q-014 — retenție, deduplicare, legături de responsabilitate, corectări de penalități | Necunoscute; limitează câmpurile personale, cheile, perioadele și istoricul care vor fi aprobate. |
| `docs/agents/ARCHITECTURE.md` | Urmat ca arhitectură aprobată; alternativele de stocare se evaluează fără a o schimba. |

## Decizii necesare înainte de implementare

- Revizuirea acestui plan și aprobarea explicită a primei bucăți de implementare.
- Confirmarea interviului, formatelor bancare și politicii de date înaintea fingerprintului.
- Rezolvarea întrebărilor care determină obligațiile, alocările și penalitățile.
- Confirmarea opțiunii tehnice de izolare la nivelul bazei după verificarea Prisma.

## Audit istoric de compatibilitate Etapa 1

Contractele de produs și financiare din [`docs/contracts/P25-FINANCIAL-CONTRACTS.md`](../contracts/P25-FINANCIAL-CONTRACTS.md) au fost acceptate ca bază de proiectare, fără închiderea regulilor financiare. Modelul complet și lacunele față de schema existentă sunt documentate în `P25-DATA-MODEL-PROPOSAL.md`, acceptat tot ca bază de proiectare, nu ca schemă definitivă. Acest document istoric rămâne subordonat planului oficial și propunerii Etapei 2; nu se execută fără proiectare și aprobare ulterioară. Q-004–Q-018 continuă să blocheze câmpurile, relațiile, cheile, istoricul și formulele care depind de ele.
