# Etapa 9.2 — Import bancar sintetic și deduplicare

## Închidere tehnică

Validarea manuală în `p25_test` a confirmat importul `2026-01.csv`, blocarea reimportului identic și importul suprapunerii după rezolvarea a două duplicate incerte. Pentru `2026-01.xlsx` au fost confirmate importul, blocarea reimportului și soldul final confirmat de 1.350,00 RON pe ecran și în PDF.

Backupul privat al bazei `p25_demo_stage5` a fost verificat prin restaurare într-o instanță PostgreSQL separată, cu volum propriu. Cele 21 de tabele ale originalului și ale copiei restaurate au coincis înainte de migrare. După aplicarea migrării `20261128180000_stage92_bank_import` pe copie, coloanele preexistente din cele 20 de tabele de date și intrările anterioare din istoricul Prisma au rămas identice. Probele au confirmat unicitatea după tip, obiect și lună pentru cele trei tipuri de documente Bloc A, precum și după SHA-256. Probele de unicitate au fost anulate prin rollback. Aplicația și dashboardul autentificat au funcționat pe copie.

După aprobarea separată, aceeași migrare a fost aplicată cu succes în `p25_demo_stage5`. Comparația înainte și după a confirmat păstrarea datelor preexistente, inclusiv a identificatorilor, relațiilor, celor 12 documente și a conținutului binar stocat pentru 6 dintre ele. Prisma a confirmat absența migrărilor restante. Baza principală nu conține conturile sau tranzacțiile sintetice din `p25_test`. Backupul privat și copia izolată sunt păstrate.

| Indicator Bloc A | Valoare verificată |
|---|---:|
| Apartamente | 19 |
| Obligații | 57 |
| Tranzacții | 75 |
| Asocieri bancare | 57 |
| Documente importate | 12 |
| Încasări | 28.113,90 lei |
| Cheltuieli | 28.143,90 lei |
| Sold final | 4.970,00 lei |
| Principal rămas | 0,00 lei |

Pe instanța principală, probele tehnice au confirmat dashboardul, respingerea duplicatelor Excel și PDF și generarea PDF-urilor pentru cele trei rapoarte. Utilizatorul a confirmat manual autentificarea ca administrator DEMO, valorile dashboardului, formularul de import și totalurile listei de întreținere descărcate ca PDF. Etapa 9.2 este finalizată tehnic, cu aprobarea utilizatorului.

Profilurile CSV și XLSX sunt sintetice. Compatibilitatea cu exporturi bancare autentice rămâne neconfirmată, iar fluxul nu a fost validat de o asociație reală. Vezi [inventarul extraselor](../../STATEMENTS.md) și [Q-004](../agents/OPEN-QUESTIONS.md#q-004--banca-și-formatele-reale).

## Activare

Aplică migrarea prin `npm run db:migrate:test`, cu preflight-ul bazei și rolului neprivilegiat `p25_test`. Formatele noi se afișează și se pot confirma numai când instanța are `P25_ENABLE_BANK_IMPORTS=1` și conexiunea este la `p25_test` pe portul 5433. Ruta cere administrator sau casier în domeniul logic DEMO. Testele configurează două conturi sintetice distincte cu codurile `P25-DEMO-CSV` și `P25-DEMO-XLSX`. Bloc A își păstrează contul și regulile existente. Migrarea bazei DEMO principale a fost aprobată și aplicată separat. Activarea profilurilor sintetice rămâne limitată la instanța de test.

Schema are un document-sursă, datele lui bancare, segmentele de acoperire contabilizate și legăturile unu-la-unu dintre pozițiile sursă și tranzacțiile canonice. Un document complet duplicat ca mișcări, cu alt SHA-256, se poate înregistra fără segmente sau tranzacții noi dacă dovezile sunt suficiente. Constrângerile SQL verifică mediul și contul, păstrează unicitatea documentului și a identificatorului stabil și permit mai multe tranzacții cu aceeași amprentă. Indexul unic parțial menține regula legacy tip–obiect–lună. Constrângerile SQL suplimentare trebuie păstrate prin migrări versionate. Datele vechi rămân la aceiași identificatori și metadatele noi sunt opționale pentru ele.

## Profiluri P25, versiunea 1

**CSV** folosește UTF-8, inclusiv BOM opțional, delimitator virgulă, LF sau CRLF și ghilimele dublate în câmpuri între ghilimele. Antetul exact este `Tip,Data,Cont,Moneda,Suma,Referinta,Descriere,Sold,Platitor,IBAN`. Un rând `OPEN` delimitează începutul, iar `CLOSE` delimitează sfârșitul. În ambele rânduri se completează tipul, data, contul și moneda. Soldul declarat se completează când există. Rândurile `TX` au o sumă semnată, cu minus pentru debit. Referința rămâne opțională și acest profil nu oferă ID bancar stabil.

**XLSX** are două foi în această ordine, `Extras` și `Tranzacții`. Prima folosește coloanele A și B, cu cheile `Profil` (`P25-XLSX-1`), `Cont`, `Moneda`, `Inceput`, `Sfarsit`, `Sold initial` și `Sold final`. A doua are antetul `Data, Debit, Credit, Referinta, ID bancar, Descriere, Platitor, IBAN, Sold`. Se completează exact un debit sau un credit pozitiv. ID-ul bancar poate lipsi. Șirurile inline și șirurile partajate simple sunt acceptate. Datele și identificatorii sunt text. Sumele pot fi text sau valori numerice XML cu două zecimale explicite. Profilul respinge formulele, legăturile externe, foile sau părțile de arhivă neacceptate, structurile repetate și arhivele cu peste 2 MiB decomprimați.

Ambele acceptă un singur cont RON, rânduri în ordine cronologică, date ISO cu zi validă, maximum 366 de zile, 2.000 de tranzacții și 1 MiB la încărcare. Sumele se convertesc în bani întregi. Soldurile lipsă rămân nule. Plătitorul și IBAN-ul sunt opționale. Validarea IBAN din acest profil verifică forma, fără a certifica existența contului. Metadatele disponibile pentru tranzacții noi sunt păstrate în baza autorizată, iar auditul reține numai identificatori interni, decizii și agregări. Fișierele bancare noi nu sunt stocate ca binar. Pozițiile și legăturile păstrează trasabilitatea importului. Pentru sursele publice și limitele compatibilității, vezi [STATEMENTS.md](../../STATEMENTS.md).

## Verificare și suprapuneri

1. Alege profilul și fișierul. Previzualizarea arată cele patru contoare, explicațiile, candidații și verificarea soldurilor. Nu scrie în bază.
2. Pentru o incertitudine, alege o tranzacție canonică existentă în acoperirea comună sau marchează rândul distinct în zilele noi. Într-un grup cu peste 25 de candidați se cere un extras mai specific. Un ID stabil duplicat cu valoare sau dată diferită blochează operația.
3. Confirmă documentul. Semnătura leagă utilizatorul, mediul, formatul, contul, SHA-256 și versiunea stării contului. Un blocaj PostgreSQL pe cont serializează confirmările. Se repetă parsarea și validarea. O previzualizare învechită trebuie refăcută. Documentul, legăturile și evenimentul din audit se salvează în aceeași tranzacție.
4. La suprapunere, toate aparițiile din acoperirea existentă trebuie să corespundă unu-la-unu. Segmentele noi se opresc la limita lunii sau la o acoperire existentă. Soldul intermediar se derivă numai dintr-un document închis exact, cu suprapunerea demonstrată. Pentru extrase disjuncte se pot păstra soldurile lipsă și starea neconfirmată. Diferențele constatate în document, la intersecții sau între segmente consecutive blochează importul. Golurile sunt avertizate. Corecțiile retroactive rămân în afara etapei.

Rapoartele și PDF-urile din instanța izolată afișează soldurile și proveniența pe cont. Dashboardul și operațiunile curente de reconciliere și finanțe Bloc A rămân separate de noile conturi. În Etapa 9.2, tranzacțiile sintetice noi sunt disponibile pentru consultare în rapoarte. Regulile de potrivire, alocare și penalități din etapele următoare rămân amânate.

## Probe

Rularea suitei PostgreSQL este secvențială între fișiere deoarece acestea folosesc aceeași bază izolată. Probele de concurență folosesc conexiuni simultane în interiorul testelor. Folosește `npm test -- tests/unit`, `npm run test:db`, `npm run db:validate`, `npm run typecheck`, `npm run lint` și build-ul Webpack. Pentru browser, pornește build-ul separat cu conexiunea verificată la `p25_test` și opțiunea de activare în mediul procesului, apoi verifică previzualizarea CSV și XLSX, rezolvarea unei suprapuneri și PDF-ul financiar. Nu modifica datele reale sau DEMO principale pentru această probă.
