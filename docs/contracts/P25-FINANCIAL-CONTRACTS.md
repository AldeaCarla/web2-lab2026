# P25 — contracte de produs și financiare

**Etapă:** 1 — decizii de produs și contracte financiare  
**Stare:** acceptat de utilizator ca bază de proiectare pentru Etapa 2; nu reprezintă aprobarea finală a regulilor financiare/contabile și nu definește singur schema definitivă.
**Autoritate:** planul BUILD GENERAL P25 și deciziile D-001–D-010. Întrebările deschise blochează orice regulă dependentă de răspunsul lor.

## 1. Reguli aprobate

Următoarele constrângeri sunt aprobate și nu se redeschid prin acest document:

- **O asociație per instalare**, fără multi-tenancy sau alegerea unei asociații între mai multe asociații (D-009).
- **Separare strictă DEMO/REAL**: mediul este determinat și verificat pe server; citirile, scrierile și relațiile nu traversează mediile (D-006).
- **Sumele RON se stochează și se calculează în bani întregi**, fără `float` (D-002).
- **Importul extraselor este idempotent**, cu parsere separate pe format și confirmare tranzacțională (D-003). Cheile concrete rămân Q-004/Q-012.
- **Potrivirile automate sunt explicabile**, iar cazurile incerte necesită revizuire manuală (D-004). Pragul rămâne Q-009.
- **Penalitățile sunt configurabile**, nu hardcodate (D-005). Parametrii rămân Q-005–Q-007.
- **Autorizarea și mediul se verifică pe server** (D-007).
- **Reconcilierea închide exact** `sold inițial + încasări − cheltuieli = sold final` (D-008); definiția componentelor rămâne dependentă de Q-004/Q-015.
- **Plata către furnizor și tranzacția bancară reprezentativă nu se contabilizează de două ori** (D-010). Semantica contabilă și de raportare rămâne Q-015.

## 2. Contracte propuse, încă neaprobate

Acestea sunt reguli de lucru pentru revizuire. Marcajul „propus” nu reprezintă permisiune de implementare.

### 2.1 Asociație și profil

- Instalarea reprezintă o singură asociație. Nu se adaugă `tenantId` și nu se creează flux de comutare între asociații.
- Aplicația va avea nevoie de un profil al asociației pentru identitatea afișată în interfață și rapoarte. Dacă profilul se păstrează în baza de date sau în configurația instalării și ce câmpuri conține rămâne Q-016.
- Nu se presupun denumire juridică, cod fiscal, adresă, date de contact, conturi bancare ori preferințe de raportare; administratorul confirmă câmpurile necesare și sursa lor.

### 2.2 Apartamente, membri și istoric

- Apartamentul este unitatea la care se leagă obligațiile din schema conceptuală actuală. Membrul și istoricul atribuirii apartamentului sunt înregistrări distincte.
- **Propunere:** schimbările de membru se păstrează ca intervale de atribuire, fără suprascrierea istoricului; o atribuire încheiată rămâne consultabilă.
- Tipurile de relație (proprietar, locatar, responsabil de plată etc.), intervalele inclusive/exclusive, perioadele suprapuse și persoana responsabilă pentru o lună nu sunt stabilite. Nu se calculează proratare și nu se atribuie automat obligația unei persoane fără răspunsul la Q-013/Q-017.
- Câmpurile personale, contactele, identificatorii și retenția se limitează la ce confirmă administratorul, conform Q-011 și Q-016.

### 2.3 Obligații lunare și liste de plată

- O obligație păstrează cel puțin perioada, apartamentul și suma în bani întregi; o listă de plată este o prezentare/grupare a obligațiilor pentru perioada solicitată.
- **Nu se presupune** o singură obligație per apartament și lună, tipuri de contribuție, formula sumei, scadența, responsabilul sau unicitatea cheii. Acestea depind de statut și de Q-005, Q-006, Q-013.
- Lista nu inventează sume și nu schimbă obligația sursă. Formatul, câmpurile, ordinea, aprobarea și exportul rămân Q-010.
- **Propunere:** o modificare confirmată a unei obligații păstrează valoarea anterioară și motivul schimbării; comportamentul exact de auditare și publicare a listelor trebuie confirmat înainte de implementare.

### 2.4 Furnizori, facturi și cheltuieli

- Scope-ul aprobat cere furnizori, facturi, categorii, documente justificative, plăți integrale și parțiale, solduri neachitate, corecții și rapoarte.
- **Propunere conceptuală:** factura este documentul furnizorului urmărit; plățile sunt înregistrări distincte de decontare care pot stinge parțial sau integral factura; soldul neachitat este derivat din suma confirmată a facturii minus plățile active și corecțiile confirmate.
- Relația dintre factură, document justificativ, obligația financiară, data recunoașterii și plata bancară nu este definită. Nu se presupun tratament de angajamente/casă, TVA, conturi contabile, categorii legale, reguli de scadență sau eligibilitate a documentului (Q-015).
- **D-010:** dacă plata furnizorului este reprezentată de o tranzacție bancară, rapoartele nu numără ieșirea bancară încă o dată ca o a doua plată. Separarea raportului de cheltuieli de raportul fluxului de numerar și recunoașterea facturii cer confirmarea Q-015.
- Furnizorul și documentele aparțin mediului activ DEMO sau REAL. Documentele și datele personale/bancare respectă accesul și retenția încă de confirmat (Q-011).

### 2.5 Tranzacții bancare, încasări și alocări

- Extrasul și tranzacțiile importate sunt sursa evidenței mișcărilor bancare; importurile se confirmă atomic și idempotent (D-003).
- Sensul semnului, debit/credit, comisioane, retururi, identificatorul extern și baza de deduplicare se stabilesc numai din formatele reale (Q-004/Q-012).
- Scope-ul aprobat include încasări parțiale și plăți care acoperă mai multe luni. **Propunere:** o tranzacție de încasare poate fi legată de mai multe obligații, iar o obligație poate primi mai multe alocări; fiecare alocare este în bani întregi și totalul activ nu depășește tranzacția. Nici această constrângere, nici soldul nealocat nu determină ordinea automată.
- Alocarea explicită de către administrator și alocarea automată sunt fluxuri distincte. Destinația implicită, prioritatea între obligații/principal/penalități, avansurile, supraplățile și tranzacțiile fără beneficiar rămân Q-008.
- O ieșire bancară legată de plata unui furnizor este aceeași mișcare de numerar pentru reconciliere și nu se numără de două ori (D-010). Asocierea una-la-una sau una-la-mai-multe între tranzacții, plăți și facturi rămâne Q-015.

### 2.6 Penalități și corecții

- Regulile de penalizare sunt configurabile și nu se codifică valori presupuse (D-005).
- D-021 aprobă fluxul DEMO: scadență explicită, grație calendaristică, procent și plafon versionate, tranșe efective, anulări și corecții auditate. Tabelele de penalități sunt limitate la DEMO. Încasările sting principalul. Penalitățile rămân creanțe distincte față de mișcările bancare.
- Statutul aplicabil, scadența/perioada de grație, procentul, plafonul, baza de calcul, acumularea, ordinea principal/penalitate și rotunjirea depind de confirmările Q-005–Q-008.
- **Propunere:** fiecare calcul păstrează regula și datele de intrare folosite; o corecție păstrează motivul și legătura cu calculul anterior. Nu se rescrie în tăcere istoricul deja raportat.
- Corectarea, recalcularea retroactivă, efectul asupra plăților deja alocate și autoritatea de aprobare rămân Q-014 și necesită administratorul/contabilul.

### 2.7 Rapoarte financiare

- Raportul de reconciliere respectă exact D-008 în bani întregi. Soldurile și totalurile afișate trebuie să poată fi refăcute din înregistrările sursă și alocările active.
- Un raport de numerar numără fiecare tranzacție bancară o singură dată. Raportul de cheltuieli nu dublează plata furnizorului asociată acelei tranzacții (D-010).
- Perioada raportului, baza de includere (factură, plată sau ambele în rapoarte distincte), data de referință, tratarea corecțiilor/retururilor și formatele exportate rămân Q-010/Q-015.
- Niciun raport nu prezintă obligația inițială drept restanță fără să scadă alocările confirmate; nici soldul facturii nu se prezintă fără plățile și corecțiile relevante.

## 3. Necunoscute, opțiuni și decizie necesară

| ID | Opțiuni de evaluat (fără recomandare implicită) | Impactul alegerii | Informația necesară |
|---|---|---|---|
| Q-004 — formate bancare | Formate/extrase de la fiecare bancă; import CSV/XLSX/PDF numai dacă banca le furnizează ca date structurate; parser per format | Câmpurile, semnul sumei, deduplicarea și reconcilierea | Banca, formatul oficial, extras anonimizat reprezentativ, exemple de retur/comision |
| Q-005 — reguli/statut | Parametri expliciți extrași din statut/regulamente; valori administrate separat per tip de obligație; fără calcul automat până la configurare | Obligații, penalități și rapoarte | Articolele aplicabile și confirmarea administratorului/contabilului |
| Q-006 — termen și grație | Scadență comună; scadență configurată per obligație; fără penalizare automată dacă termenul lipsește | Restanță, momentul începerii penalizării, rapoarte pe perioadă | Regula scrisă, calendarul, excepțiile și autoritatea de aprobare |
| Q-007 — valoarea penalității | Procent/plafon/bază/acumulare/rotunjire configurate; calcul manual; suspendare până la configurare | Suma datorată și istoricul soldului | Parametrii confirmați de contabil/administrator și exemple de calcul aprobate |
| Q-008 — alocarea încasărilor | Referință explicită de la plătitor; alegere manuală; alocare automată după o regulă confirmată; păstrarea sumei nealocate | Solduri pe obligații, plăți în avans, supraplăți și penalități | Regula pentru lipsa referinței, ordinea obligațiilor, principal/penalitate, anulări |
| Q-009 — pragul potrivirii automate | Numai sugestii cu aprobare; prag configurat pentru acceptare automată; revizuire manuală integrală | Risc de asociere greșită versus volum de verificare manuală | Extrase/încasări anonimizate, erori observate și riscul acceptat de administrator |
| Q-010 — liste și rapoarte | Export PDF/CSV/XLSX sau format cerut de administrator; raport pe obligații ori pe tranzacții; rapoarte separate pentru facturi și plăți | Utilitate operațională, auditabilitate și reconcilierea rapoartelor | Exemple de listă/raport folosite azi, destinatari, coloane și perioade |
| Q-011 — date/retentie | Câmpuri minime vs. câmpuri necesare portalului; documente în DB vs. storage separat; termene/ștergere conform politicii confirmate | PII, acces, audit, cost și obligații de păstrare | Inventar de câmpuri/documente, cine accesează, cerințe de retenție confirmate |
| Q-012 — deduplicare | ID bancar stabil; checksum fișier + cont; fingerprint din câmpuri; revizuire manuală la coliziune | Reimporturi duplicate sau tranzacții legitime pierdute | Format real, regulile băncii privind identificatorii, cazuri de duplicate legitime |
| Q-013 — granularitate și responsabil | Obligație pe apartament ori pe persoană; responsabil istoric; atribuiri în cursul lunii fără proratare ori cu o regulă confirmată | Emiterea obligațiilor, listele și cui i se atribuie plata | Structura asociației, contracte/regulamente și exemple de schimbare în cursul lunii |
| Q-014 — corecții penalități | Păstrarea calculului inițial cu reversare/corecție; recalculare cu versiuni; blocarea retroactivității | Istoric, solduri vechi, liste deja distribuite | Cine aprobă, efect retroactiv, audit și exemple de corectare |
| Q-015 — tratament cheltuieli | Raport pe factură/angajament; raport pe plată/numerar; ambele cu scop distinct; plăți legate de una sau mai multe facturi; corecție prin document nou sau ajustare auditată | Sold neachitat, perioada cheltuielii, reconciliere, dublare și raportare | Politica contabilului, exemple de factură/plată parțială/retur/corecție, categorii și rapoarte cerute |
| Q-016 — profil asociație | Profil persistent în DB; configurație per instalare; câmpuri minimale vs. date necesare documentelor/rapoartelor | Setup, personalizare, date personale și antete de raport | Câmpurile cerute de administrator/contabil și cine le menține |
| Q-017 — intervale de apartenență | Capete de interval incluse/excluse; suprapuneri interzise sau permise pentru roluri distincte; fără responsabil unic până la confirmare | Rezolvarea responsabilului pentru o obligație istorică | Sensul datelor, tipurile de relație și exemple de schimbare/overlap |
| Q-018 — legătura membru–cont portal | D-016 aprobă o legătură unică verificată de administrator în REAL. | Portalul cere o atribuire activă și protejează perioadele altor locatari. | Delegarea și accesul gospodăriilor rămân în afara Etapei 9. |

## 4. Potrivirea cu schema actuală

Tabelul descrie schema Prisma și migrările aplicabile până la Etapa 7. Implementarea didactică este descrisă în D-012, D-013 și D-014.

| Domeniu/contract | Ce există | Lacună față de contract |
|---|---|---|
| Asociație/profil | Niciun model de profil; D-009 definește instalarea unică | Sursa și câmpurile profilului lipsesc (Q-016). Nu este necesar `tenantId`. |
| Apartamente/membri | `Apartment`, `Member`, `ApartmentAssignment`; mediu și date de început/sfârșit; FK-urile compuse blochează relații încrucișate | Fără tipul relației, contactele, unicitate/overlap sau responsabil lunar; intervalele sunt `validTo > validFrom` dar capătul nu este definit (Q-011/Q-013/Q-017). |
| Obligații/liste | `Obligation` are apartament, interval și `amountMinor BIGINT`. O listă didactică confirmată creează o obligație pe apartament, cu unicitate la nivelul documentului lunar. | Rămân deschise generalizarea granularității, scadențele, versiunile de liste și legăturile pentru alocări și soldul restant. |
| Furnizori/facturi/cheltuieli | Nu există entități | Etapa 7 grupează debitele bancare. Registrul furnizorilor, facturile și tratamentul contabil rămân deschise (Q-015). |
| Bancă/import | `BankAccount`, `Statement`, `Transaction` și `ImportDocument` sunt limitate pe mediu. Importul didactic salvează soldurile, suma cu semn, descrierea și înregistrarea unică a documentului. PDF-urile locatarilor se păstrează ca justificative. În p25_test, profilurile sintetice D-018 leagă pozițiile sursă de tranzacții canonice și păstrează segmente disjuncte, cu solduri declarate sau derivate marcate distinct. | Formatele, identificatorii și politica generală de deduplicare pentru extrase reale rămân deschise (Q-004/Q-012). |
| Alocări/plăți | `Reconciliation` leagă o încasare de o obligație, iar o obligație poate primi mai multe încasări până la principalul datorat (D-014). | Avansurile, supraplățile și împărțirea unei încasări sunt amânate. |
| Potriviri | `Reconciliation` stochează o asociere per încasare în același mediu. Potrivirile automate Bloc A DEMO păstrează scorul și explicația. Asocierea poate fi anulată. | Politica de acceptare automată pentru REAL rămâne deschisă (Q-009). |
| Penalități | Scadență opțională și procent zilnic configurat pe mediu pentru estimarea didactică DEMO. | Aplicarea în REAL și istoricul contabil rămân deschise (Q-005–Q-007/Q-014). |
| Rapoarte/reconciliere | Niciun model `ReconciliationRun`; D-008 este constrângere de produs | Lipsesc snapshot-ul, diferența, proveniența componentelor și integrarea cheltuielilor fără dublare (Q-004/Q-015). |
| Audit | `AuthAuditEvent` înregistrează data, actorul, acțiunea, domeniul și detaliile minimizate. Conturile, asocierile, importurile, reconcilierile și configurarea penalităților sunt auditate atomic conform D-016. | Retenția și corecțiile contabile rămân Q-011/Q-014/Q-015. |

## 5. Clarificări înainte de implementarea schemei

Înainte de aprobarea schemei, administratorul/contabilul răspunde la întrebările care schimbă structura sau semantica: Q-005–Q-008, Q-010–Q-018, plus formatele Q-004 pentru import. Se aprobă separat ce modelează schema, ce rămâne configurație și ce rămâne derivat. D-006/D-009/D-010 și D-002 nu se schimbă.

Modelul Etapei 2 a fost acceptat ca bază de proiectare. Entitățile și relațiile propuse nu trebuie să inventeze reguli de penalizare, scadențe, alocare sau contabilizare. Schema Prisma și migrările existente nu au fost extinse cu acest model; modificările structurale se fac numai după clarificarea întrebărilor deschise care le afectează și aprobarea unei propuneri concrete.
