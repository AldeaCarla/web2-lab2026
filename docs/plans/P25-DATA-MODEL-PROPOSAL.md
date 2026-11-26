# P25 — propunere de model de date pentru Etapa 2

**Stare:** acceptată ca bază de proiectare pentru Etapa 2; conținutul rămâne model propus, nu schemă definitivă și nu este implementat integral în `schema.prisma` sau migrări. Acest document nu modifică schema, migrările sau datele.
**Bază:** [contractele Etapei 1](../contracts/P25-FINANCIAL-CONTRACTS.md), D-001–D-010 și Q-004–Q-018.  
**Scop:** descrie un model complet, relațiile și integritatea necesare pentru P25; răspunsurile financiare încă necunoscute rămân configurabile sau blochează câmpul/regula dependentă.

## 1. Marcaje și constrângeri comune

- **CONFIRMAT** — cerință aprobată ce trebuie respectată: o asociație per instalare (D-009); separare DEMO/REAL (D-006); sume RON în bani întregi `BIGINT` (D-002); import idempotent (D-003); potriviri explicabile și revizuire manuală (D-004); penalități configurabile (D-005); autorizare server-side (D-007); reconciliere exactă (D-008); fără dublarea plății furnizorului și tranzacției bancare reprezentative (D-010).
- **PROPUS** — alegere structurală utilă pentru proiectare, dar care necesită aprobare înaintea implementării.
- **Q-nnn** — schema sau regula exactă depinde de întrebarea deschisă indicată. Contractele Etapei 1 rămân bază de proiectare, nu reguli financiare definitive.

### Chei și separarea mediilor

1. Fiecare rând de domeniu financiar sau al asociației poartă `environment` (`DEMO`/`REAL`). Mediul este obținut din contextul serverului, nu dintr-o valoare de încredere a clientului.
2. **PROPUS:** UUID pentru `id`; cheia primară și fiecare FK între entități de domeniu folosesc `(id, environment)`. Fiecare relație verifică astfel același mediu în PostgreSQL.
3. `User` și `Role` pot rămâne globale; grant-ul `UserRole` este scoped pe mediu. Auditul păstrează mediul evenimentului.
4. `AssociationProfile` este propus cu o singură înregistrare pentru fiecare mediu, fără `tenantId`: un profil DEMO fictiv și un profil REAL. Acest lucru păstrează D-009 și evită expunerea profilului REAL în DEMO (Q-016).
5. Toate valorile monetare calculate sunt `BIGINT` bani întregi; nu se folosește `float`. Semnul, moneda pentru facturi și transformările din formatele reale rămân de confirmat (Q-004/Q-015).
6. Înregistrările financiare se păstrează cu istoric; FK-urile folosesc `RESTRICT` implicit. Corectările se reprezintă prin înregistrări noi/reversări, dacă administratorul și contabilul aprobă acest contract (Q-014/Q-015).

## 2. Entități propuse

### 2.1 Profil, acces, apartamente și membri

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `AssociationProfile` | PK `environment`; nume afișat, date de identificare/contact, adresă și metadate de raport doar dacă sunt confirmate | Exact un rând per mediu; profilul DEMO conține date fictive. Nu are `tenantId`. | Existența unui profil separat DEMO/REAL derivă din propunerea D-006; câmpuri și stocare DB/config sunt Q-016/Q-011. |
| `User` | UUID `id`; email, nume afișat, date creare | Email unic global în schema curentă; fără date financiare și fără mediu. | Există. Câmpurile personale și retenția rămân Q-011. |
| `Role` | UUID `id`; cod rol, date creare | Cod unic global. | Există; catalogul și permisiunile exacte sunt încă de proiectat înainte de auth. |
| `UserRole` | PK compus `(id, environment)`; `userId`, `roleId`, date creare | FK către `User`/`Role`; unicitate `(userId, roleId, environment)`. | Există. Numele rolurilor și domeniul permisiunilor se confirmă înainte de autorizare (D-007). |
| `MemberPortalAccess` | PK `(id, environment)`; `memberId`, `userId`, stare/activare și timestamp-uri minime | FK compus la `Member`, FK la `User`; unicitatea cont-membru și cardinalitatea sunt dependente de regulă. Grant-ul nu oferă acces în celălalt mediu. | Propus pentru portalul de membri; un cont pentru unul sau mai mulți membri, reprezentant/delegat și verificarea identității sunt Q-011/Q-013/Q-018. |
| `Apartment` | PK `(id, environment)`; `label`, status dacă este necesar, date creare | Are atribuiri și obligații. Unicitatea `(environment, label)` este propusă și depinde de convenția locală de etichetare. | Există cu mediu și etichetă; unicitatea/statusul sunt propuse. |
| `Member` | PK `(id, environment)`; `displayName`, câmpuri opționale de contact doar dacă sunt necesare | Are atribuiri istorice; nu se presupune identificator personal unic. | Există cu nume; câmpuri și retenție Q-011. |
| `ApartmentAssignment` | PK `(id, environment)`; `apartmentId`, `memberId`, `validFrom`, `validTo`; tip relație numai după confirmare | FK compuse la `Apartment` și `Member`; `validTo` ordonat față de `validFrom`; index pe apartament/membru și interval. Suprapuneri și capete intervale încă nedecise. | Există intervalele și check-ul `validTo > validFrom`; sensul inclusiv/exclusiv, rolul membrului, suprapuneri și responsabilitate sunt Q-013/Q-017. |

### 2.2 Obligații și liste de plată

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `Obligation` | PK `(id, environment)`; `apartmentId`, perioada, `amountMinor BIGINT`; posibil `dueAt`, tip/sursă și versiune | FK compus la `Apartment`; perioadă validă; fără unicitate pe apartament/perioadă până nu se confirmă granularitatea. Sumele plătite și restul se derivă din alocări active. | Există apartament/perioadă/sumă; scadență, tip, unicitate, responsabil istoric, emitere și recalculare sunt Q-005/Q-006/Q-013/Q-014. |
| `ObligationRevision` (opțional) | PK `(id, environment)`; `obligationId`, versiune/valori înainte-după ori delta `BIGINT`, motiv, actor și timestamp | FK compus la obligația sursă; append-only; nu rescrie lista deja distribuită; recalcularea soldului folosește versiunea activă aprobată. | Propus dacă obligațiile emise pot fi corectate; tipul corecției, recalcularea și efectul pe liste/plăți Q-005/Q-013/Q-014. |
| `ObligationItem` (opțional) | PK `(id, environment)`; `obligationId`, descriere, categorie/sursă, sumă `BIGINT` | Copiii însumează obligația dacă se confirmă că o obligație are linii componente; totalul și rotunjirea sunt în bani întregi. | Alternativă pentru contribuții pe categorii, neaprobată; depinde de Q-005/Q-013. Nu se adaugă dacă obligația este atomică. |
| `PaymentList` | PK `(id, environment)`; perioadă, versiune, stare, generat/aprobat de și la | Părinte pentru rândurile listei; refacerea unei liste nu suprascrie o versiune distribuită dacă se aprobă păstrarea snapshot-urilor. | Necesitatea persistenței și aprobării listei depinde de Q-010/Q-011. Poate fi raport derivat fără tabel. |
| `PaymentListEntry` | PK `(id, environment)`; `paymentListId`, `obligationId`; snapshot minim al valorilor publicate doar dacă lista este versionată | FK compuse; unicitate `(paymentListId, obligationId)` dacă fiecare obligație apare o singură dată în listă. Nu creează obligație sau plată nouă. | Propus doar împreună cu snapshot-ul. Format, persoană afișată și conținut sunt Q-010/Q-013. |

### 2.3 Furnizori, facturi, documente și plăți

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `Supplier` | PK `(id, environment)`; nume afișat, identificatori externi/contact doar când sunt confirmați, status dacă este necesar | Referit de facturi și plăți; un identificator fiscal poate avea unicitate scoped la mediu numai după confirmarea câmpului și normalizării. | Scope aprobat; câmpuri, validare și retenție Q-011/Q-015. |
| `ExpenseCategory` | PK `(id, environment)`; nume, cod, activ/inactiv; eventual `parentId` | Categorii scoping pe mediu; unicitatea codului și ierarhia numai dacă se confirmă. Folosită de factură sau linii. | Scope aprobat; catalog fix/configurabil, ierarhie și mapare Q-015. |
| `SupplierInvoice` | PK `(id, environment)`; `supplierId`, serie/număr furnizor, dată document, dată primire, scadență opțională, total `amountMinor BIGINT`, referință document, stare | FK compus la furnizor; total pozitiv/zero și câmpurile unice depind de convențiile documentelor; nu suprascrie corecțiile istorice. | Concept aprobat; câmpuri, monedă, identificator unic, scadență, recunoaștere și status Q-015. |
| `SupplierInvoiceLine` (opțional) | PK `(id, environment)`; `invoiceId`, categorie, descriere, sumă `BIGINT` | FK compuse; suma liniilor se reconciliază cu totalul facturii conform regulii contabile confirmate. | Depinde de categorisirea la nivel de factură versus linie și tratamentul componentelor fiscale (Q-015). |
| `SupportingDocument` | PK `(id, environment)`; `storageKey`, nume original minimizat, media type, mărime, checksum, uploadedAt/by | Metadatele sunt scoped pe mediu; fișierul este în storage separat. Relație tipizată `SupplierInvoiceDocument` către factură; accesul verificat server-side. | Documentele sunt scope aprobat; stocare, formate, PII și retenție Q-011/Q-015. |
| `SupplierInvoiceDocument` | PK `(id, environment)`; `invoiceId`, `documentId`, rol document | FK compuse și mediu comun; rolul documentului nu stabilește singur tratamentul contabil. | Propus pentru mai multe documente pe factură și atașamente auditabile; Q-011/Q-015. |
| `SupplierPayment` | PK `(id, environment)`; `supplierId`, sumă `BIGINT`, data evenimentului, referință externă, status | FK compus la furnizor; plățile parțiale sunt înregistrări separate; anularea/corectarea nu șterge evenimentul. | Scope aprobat; ce înseamnă data plății/statusul și moneda rămân Q-015. |
| `SupplierPaymentInvoiceAllocation` | PK `(id, environment)`; `paymentId`, `invoiceId`, `amountMinor BIGINT` | Legătură M:N payment–invoice; sumă pozitivă; total aplicat ≤ payment și ≤ soldul facturii, în tranzacție; same-environment FKs. | Propus pentru plată parțială și plată care acoperă facturi multiple; regulile de excedent, retur și corecție sunt Q-015. |
| `SupplierPaymentBankLink` | PK `(id, environment)`; `paymentId`, `transactionId`, `amountMinor BIGINT` | Legătură explicită între plata furnizorului și mișcarea bancară; total legat ≤ tranzacția outflow și ≤ payment. Index/constraint pentru a evita asocierea cross-environment. | Esențial propus pentru trasabilitate D-010; relația 1:1 sau M:N și toleranța la diferențe/comisioane sunt Q-004/Q-015. |
| `SupplierInvoiceAdjustment` | PK `(id, environment)`; `invoiceId`, tip corecție confirmat, delta `amountMinor BIGINT`, dată, motiv, document și actor | FK compus la factura inițială; rând append-only; totalul corecțiilor nu rescrie documentul inițial. | Propus pentru trasabilitate; credit note, factură rectificativă, anulare și efectul contabil Q-015. |
| `SupplierPaymentReversal` | PK `(id, environment)`; `paymentId`, sumă `BIGINT`, motiv, legătura la retur bancar dacă există, actor și timestamp | FK compus la plata inițială; reversal-ul nu depășește suma activă; nu șterge plata și păstrează legătura tranzacției bancare originale/retur. | Propus pentru anulare, retur sau plată greșit înregistrată; scenarii și efectul asupra facturii/rapoartelor Q-015. |

### 2.4 Conturi, import, extrase, tranzacții și reconciliere

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `BankAccount` | PK `(id, environment)`; label; identificatori mascați/tokenizați, bancă și currency numai când sunt confirmate | Are extrase și tranzacții indirect; date sensibile minimizate. | Există cu label; bancă, cont, currency și retenție Q-004/Q-011. |
| `ImportBatch` | PK `(id, environment)`; `bankAccountId`, checksum fișier, format, parser/version, stare preview/confirmed/rejected, actor și timestamps | FK compus la cont; checksum scoped la mediu/cont/format după Q-012; importul confirmat atomic/idempotent. Fără stocare binară implicită în DB. | D-003 confirmă idempotency; fișierul poate include unul sau mai multe extrase și cheia exactă depind de Q-004/Q-012. |
| `Statement` | PK `(id, environment)`; `bankAccountId`, `importBatchId`, perioadă, solduri inițial/final `BIGINT`, checksum/metadata dacă batch-ul nu le deține | FK compus la cont și batch; interval valid; o importare poate avea unul sau mai multe extrase până la Q-004. | Există cont/perioadă/solduri opționale; relația batch și semantica soldurilor Q-004/Q-012. |
| `Transaction` | PK `(id, environment)`; `statementId`, timestamp contabilizat, `amountMinor BIGINT`, direcție canonicală (proposal), referință externă, descriere minimizată | FK compus la extras; candidat de unicități `(environment, account, externalId)` dacă ID stabil; nu se dedupează doar după sumă fără Q-012. | Există extras/timestamp/sumă; sign/direction, reference, source fields și unique key Q-004/Q-012. Se propune magnitude non-negative + `direction`, nu se aprobă semantica băncii. |
| `TransactionCorrection` (opțional) | PK `(id, environment)`; `transactionId`, tip corecție/reclasificare, valoare delta dacă este confirmată, motiv, actor și timestamp | FK compus; append-only; nu modifică înregistrarea importată. O tranzacție înlocuitoare păstrează legătura la sursă și deduplicare. | Propus numai dacă administratorul trebuie să corecteze import/classificare fără reimport; scenariile și efectul asupra reconciliării Q-004/Q-012. |
| `TransactionSourceField` (opțional) | PK `(id, environment)`; `transactionId`, parser field key, value redacted/minimized | Păstrează proveniența necesară auditului fără copierea nelimitată a descrierilor/PII. | Alternativă la câmpuri raw structurate; formatul/retentia Q-004/Q-011. |
| `ReconciliationRun` | PK `(id, environment)`; `statementId`, `openingBalanceMinor`, `receiptsMinor`, `expensesMinor`, `calculatedClosingMinor`, `statementClosingMinor`, `differenceMinor`, versiune metodă, actor, timestamp, status | FK compus la extras; snapshot append-only; constraint/test pentru D-008; rerun nou, cu legătură la run precedent, nu update al rezultatului istoric. | Cerința exactă D-008 este confirmată; semnul, comisioanele, retururile și clasificarea tranzacțiilor depind de Q-004/Q-015. |

### 2.5 Potriviri, încasări și alocări

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `MatchingRule` / `MatchingRuleVersion` | PK `(id, environment)`; nume, version, config aprobat, interval activ, creator | Versiune imuabilă; nu acceptă auto-match în afara pragului configurat. | D-004; criterii și prag Q-009, surse bancare Q-004. |
| `MatchSuggestion` | PK `(id, environment)`; `transactionId`, candidat tipizat (`memberId` sau `obligationId`), score integer, explanation, ruleVersion, status | FKs compuse; exact un candidat tipizat; scor fără float; unicity only after confirmed rule version. | D-004 confirmă explicație/scor; scala/prag și auto-accept Q-009. |
| `MatchDecision` | PK `(id, environment)`; `suggestionId`, actor, decizie, timestamp, motiv/notă minimizată | FK compus la sugestie; append-only; decizia ulterioară nu șterge decizia anterioară. | Revizuire manuală este confirmată; stările și audit Q-009/Q-011. |
| `Allocation` | PK `(id, environment)`; `transactionId`, `obligationId` sau `penaltyAssessmentId`, `amountMinor BIGINT`, source manual/automatic, actor/timestamp | FK-uri compuse; XOR target; direction inflow; sumă pozitivă; totalul alocărilor active ≤ tranzacția, verificat tranzacțional. M:N tranzacție–obligație permite parțiale/multiple luni. | Scope-ul include plăți parțiale/multilună; ordinea și destinația automată sunt Q-008. |
| `AllocationReversal` | PK `(id, environment)`; `allocationId`, sumă `BIGINT`, motiv, actor/timestamp | FK compus; reversal ≤ suma activă; append-only și idempotent; alocarea inițială nu se șterge. | Propus pentru corecții trasabile; motive și flux de aprobare Q-008/Q-014. |

### 2.6 Penalități, audit și raportare

| Entitate | Identificator și câmpuri propuse | Relații și constrângeri | Statut / dependențe |
|---|---|---|---|
| `PenaltyRule` / `PenaltyRuleVersion` | PK `(id, environment)`; cod/nume, versiune, valori configurate, effective period, actor | Versiunea se păstrează nemodificată după utilizare; valori și perioade validate, fără defaults financiare hardcodate. | D-005 confirmă configurabilitatea; conținutul este blocat de Q-005–Q-007. |
| `PenaltyAssessment` | PK `(id, environment)`; `obligationId`, `ruleVersionId`, perioadă calcul, bază și rezultat `BIGINT`, timestamps | FKs compuse; referă versiunea și sursa; recalculările sunt noi înregistrări și pot indica evaluarea precedentă. | Entitatea este propusă; formula, data, cap, bază, rotunjire Q-005–Q-007/Q-014. |
| `PenaltyCorrection` | PK `(id, environment)`; `assessmentId`, adjustment `BIGINT`, motiv, aprobare și actor | FK compus; append-only, nu șterge assessment; efectul asupra alocărilor păstrat explicit. | Auditul corecției este propus; metoda și autoritatea Q-014. |
| `AuditEvent` | PK `(id, environment)`; actor, action, target type/id, timestamp, correlation id, metadate minimizate | Append-only; identitatea actorului referă User global; metadatele nu duplică PII/document content; țintele critice pot avea tabele de audit typed dacă polymorphic FK nu oferă integritate suficientă. | Nevoia de audit e în plan; evenimente, permisiuni și retenție Q-011/Q-014/Q-015. |
| `ReportRun` (opțional) | PK `(id, environment)`; report type, interval/filtre, generator version, creator, timestamp, checksum/storage key al exportului | Snapshot doar pentru rapoarte distribuite/semnate; valorile se pot reface din surse și versiune. | Alternativă la PDF on-demand; retenție, format și conținut Q-010/Q-011/Q-015. |

## 3. Fluxuri și integritate financiară

### 3.1 Import, deduplicare și reconciliere

1. `ImportBatch` păstrează proveniența fișierului și versiunea parserului. Preview-ul nu creează tranzacții confirmate; confirmarea scrie atomic batch-ul, extrasele și tranzacțiile.
2. Idempotency necesită o cheie confirmată pentru fișier și pentru tranzacție. Propunere: checksum fișier scoped pe cont/mediu și ID extern bancar scoped pe cont/mediu; dacă nu există ID stabil, duplicatele incerte merg la revizuire, nu la ștergere automată (D-003/D-004, Q-004/Q-012).
3. Reconcilierea păstrează soldurile din extras și calculul în bani întregi: `calculatedClosingMinor = openingBalanceMinor + receiptsMinor - expensesMinor`. Nicio tranzacție nu este numărată de două ori; diferența față de soldul extrasului rămâne vizibilă.

### 3.2 Plăți către furnizori fără dublarea tranzacțiilor

- `Transaction` este sursa mișcării bancare pentru cash reconciliation. `SupplierPayment` descrie aplicarea/plata către furnizor și `SupplierPaymentBankLink` păstrează legătura și suma reprezentată.
- Totalul de cash folosește tranzacțiile bancare o singură dată. `SupplierPayment` și `SupplierPaymentInvoiceAllocation` nu mai adaugă o ieșire nouă în același total.
- Un payment poate acoperi parțial sau integral una ori mai multe facturi prin allocations. Un bank transaction poate reprezenta o plată ori o parte din plată numai după alegerea relației 1:1/M:N de către administrator/contabil (Q-015).
- Pentru o tranzacție legată, suma link-urilor nu poate depăși suma de ieșire disponibilă; payment allocation nu poate depăși suma plății sau soldul facturii. Constrângerile multi-row cer verificare tranzacțională, nu doar `CHECK` pe rând.
- Rapoartele de cheltuieli pot raporta factura, plata sau ambele în vederi distincte numai după confirmarea bazei contabile (Q-015). Legătura tehnică nu decide perioada de recunoaștere.

### 3.3 Încasări și alocări

- O tranzacție de încasare poate fi împărțită între mai multe obligații, iar o obligație poate primi mai multe încasări; fiecare `Allocation` este în bani întregi.
- `activeAllocatedMinor` se derivă din alocări minus reversări; `unallocatedMinor = incomingTransactionMinor - activeAllocatedMinor`. Nu se păstrează un sold nealocat duplicat.
- Alocarea explicită poate fi înregistrată fără auto-atribuire. Orice algoritm de ordine, avans, supraplată, penalitate sau beneficiar lipsă rămâne Q-008.

## 4. Audit de compatibilitate cu schema existentă

Schema actuală are `User`, `Role`, `UserRole`, `Apartment`, `Member`, `ApartmentAssignment`, `BankAccount`, `Statement`, `Transaction`, `Obligation` și enum-ul `Environment`. Migrarea existentă adaugă FK compuse scoped pe mediu și check-uri de interval/perioadă.

| Zonă | Ce poate susține acum | Lacună pentru propunerea completă |
|---|---|---|
| Asociație | D-009 permite instalare unică | Profil separat pe DEMO/REAL și câmpurile lui lipsesc. |
| Apartamente/membri | Identități locale, label/nume și atribuiri istorice cu intervale | Lipsește relationship type, semantica capetelor, overlap constraint și politica de date personale. |
| Obligații/liste | Obligație pe apartament, perioadă și sumă exactă | Lipsesc scadență, tip/sursă, identitate unică aprobată, listă versiune/snapshot și status/sold derivat. |
| Furnizori/cheltuieli | Nimic în schema actuală | Lipsesc furnizori, categorii, facturi, linii opționale, documente, plăți, aplicații și corecții. |
| Import/bancă | Cont, extras, tranzacții; solduri extras nullable | Lipsesc import batch, checksum/parser/version, identificator extern, direction și retenția sursei. |
| Potriviri/alocări | Nimic în schema actuală | Lipsesc sugestii/decizii, allocations, reversări, validarea limitelor și legătura la supplier payment. |
| Penalități | Nimic în schema actuală | Lipsesc rule versions, assessments și corecții auditabile; formulele rămân necunoscute. |
| Reconciliere/rapoarte | Ecuația este cerință D-008, dar nu există run/snapshot | Lipsesc proveniența calculului, versionarea și regula D-010 în rapoarte. |
| Audit | Nimic în schema actuală | Lipsesc evenimentele cu actor, obiect, motiv și retenție. |

## 5. Riscuri și alternative înaintea structurii finale

| Alegere | Varianta propusă | Alternativă | Risc / întrebare de închis |
|---|---|---|---|
| Profil asociație | Un rând per mediu, DEMO fictiv și REAL privat | Profil comun al instalării, fără câmpuri sensibile | Profil comun poate expune date REAL în DEMO; decideți câmpurile/sursa Q-016 și verificați D-006. |
| Istoric apartenență | Atribuiri temporale păstrate separat | Un membru curent pe apartament | Varianta simplă pierde istoric și poate atribui greșit obligații; Q-013/Q-017. |
| Interval temporal | Păstrare `validFrom/validTo`, capete încă nedefinite | Interval semi-deschis `[from,to)` cu excludere PostgreSQL | Semantica și overlap-ul trebuie aprobate; exclusion constraint cere migrare SQL și validarea capetelor Q-017. |
| Liste de plată | Snapshot/version doar pentru liste distribuite | Calcul on-demand din obligații | Snapshot-ul păstrează ce s-a comunicat, dar copiază PII și poate deveni contradicție; Q-010/Q-011. |
| Categorii | Catalog configurabil scoped la mediu | Catalog global comun | Catalog fix poate să nu corespundă contabilității; globalul poate amesteca DEMO/REAL; Q-015. |
| Factură | Total la header, linii dacă se cer categorii multiple | Numai linii detaliate | Detaliile fiscale și totalul liniilor pot impune reguli neconfirmate; Q-015. |
| Plată-factură-bancă | Payment + alocare invoice + legături bancare explicite M:N cu amount | FK direct payment→invoice și payment→transaction | M:N acoperă transferuri grupate/fragmentate, dar cere reconciliere sumă și verificări tranzacționale; Q-015/Q-004. |
| Amount bancar | Magnitudine pozitivă + `direction`, după normalizare per parser | Sumă signed ca în fișier | Magnitudinea evită semne inconsistente între bănci, dar normalizarea greșită schimbă D-008; Q-004. |
| Deduplicare | External ID și checksum când formatul le garantează | Fingerprint + review la coliziune | Cheia greșită fie dublează, fie elimină tranzacții legitime; Q-004/Q-012. |
| Audit țintă | `AuditEvent` cu țintă tipizată pentru entități critice | Țintă generică type/id | FK polimorf nu garantează existența țintei; auditul typed cere mai multă schemă. |
| Snapshot raport | `ReportRun` doar pentru exporturi distribuite | PDF on-demand fără persistență | Snapshot-ul ajută trasabilitatea, dar implică retenție și copiere de date; Q-010/Q-011/Q-015. |
| Statusuri | Status minim derivat unde se poate | Statusuri persistate pe entități | Status duplicat poate diverge de plăți/corecții; definițiile trebuie aprobate înainte de enum-uri. |

## 6. Notă privind Etapa 3 încheiată

Etapa 3 este încheiată. Fixture-urile fictive DEMO au fost limitate la entitățile pe care schema curentă le suportă; scenariile care presupun furnizori, alocări, corecții sau penalități rămân descriptive. Aprobarea acestui document ca bază de proiectare nu transformă opțiunile Q-004–Q-018 în reguli sau schemă definitivă.

Pentru orice implementare structurală viitoare bazată pe acest model, rămân necesare:

1. Administratorul/contabilul clarifică întâi Q-015 (facturi, plăți furnizor, corecții și baza rapoartelor), apoi Q-013/Q-017 și Q-005–Q-008 (obligații, responsabilitate, penalități, alocări).
2. Se examinează extrase reale anonimizate pentru Q-004/Q-012 și se aprobă semantica `Transaction`/idempotency înainte de constrângeri unice.
3. Se confirmă Q-010/Q-011/Q-016 pentru liste, rapoarte, profil și retenție.
4. Se pregătește și se aprobă o propunere concretă pentru modificările Prisma și migrare; acest document nu schimbă schema și nu fixează singur regulile încă deschise.

Q-003 (release) rămâne operațional și nu schimbă structura financiară propusă.
