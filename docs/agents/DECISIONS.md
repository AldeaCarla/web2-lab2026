# Decisions — web2-lab2026

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved`, `proposed`, or `superseded-by <ID>`.
> Changing an approved decision requires the user's approval.
<!-- graffino-agentic:end -->

Deciziile D-019 și D-020 sunt detaliate în [Reconciliere avansată](decisions/reconciliation.md).

## Index
- D-001 · Stack-ul aplicației
- D-002 · Precizia sumelor monetare
- D-003 · Importuri idempotente și parsere separate
- D-004 · Potriviri explicabile și revizuire manuală
- D-005 · Penalități configurabile
- D-006 · Separare strictă DEMO/REAL
- D-007 · Autorizare pe server
- D-008 · Închiderea exactă a raportului de reconciliere
- D-009 · O singură asociație per instalare
- D-010 · Fără contabilizarea dublă a plăților către furnizori
- D-011 · Sesiune persistentă cu limita tehnică de 400 de zile
- D-012 · Import didactic Bloc A
- D-013 · Reconciliere exactă între încasare și obligație
- D-014 · Alocări parțiale, ieșiri bancare și penalități estimate
- D-015 · Rapoarte și export PDF la cerere
- D-016 · Portal de membru REAL și audit pe domenii
- D-017 · Identitate vizuală comună și dashboard DEMO
- D-018 · Formate bancare sintetice și deduplicare pe cont
- D-021 · Penalități DEMO versionate și ajustări istorice
- D-022 · Roluri, portal și notificări pe medii
- D-023 · Scopul de predare și identitatea tranzacției T4

### [Reconciliation](decisions/reconciliation.md)
- D-019 · Date efective pentru alocări și realocări
- D-020 · Potrivire avansată și alocări pe tranșe

---

## D-001 · Stack-ul aplicației
- **Status:** approved
- **Rule:** Aplicația folosește Next.js și TypeScript, PostgreSQL și Prisma, Tailwind CSS, autentificare cu RBAC, Vitest, Playwright, Docker Compose, GitHub Actions și generare PDF pentru rapoarte.
- **Why:** Acesta este stack-ul aprobat pentru proiectul P25.
- **Evidence:** Planul P25 furnizat și aprobat de utilizator.

## D-002 · Precizia sumelor monetare
- **Status:** approved
- **Rule:** Sumele RON se stochează și se calculează ca numere întregi de bani; calculele monetare nu folosesc `float`.
- **Why:** Calculele exacte previn erorile de rotunjire în alocări, penalități și rapoarte.
- **Evidence:** Regula obligatorie din planul P25 aprobat.

## D-003 · Importuri idempotente și parsere separate
- **Status:** approved
- **Rule:** Importul extraselor este idempotent, iar parserul fiecărui format bancar este izolat. Importul confirmat validează și deduplică datele înainte de salvarea tranzacțională.
- **Why:** Reimportul nu trebuie să creeze tranzacții duplicate sau să lase un import parțial.
- **Evidence:** Regulile obligatorii din planul P25 aprobat; importul este planificat la Etapa 5 în ordinea curentă.

## D-004 · Potriviri explicabile și revizuire manuală
- **Status:** approved
- **Rule:** Fiecare potrivire automată păstrează explicația și scorul; tranzacțiile incerte ajung la revizuire manuală.
- **Why:** Administratorul trebuie să poată verifica motivul unei potriviri și să decidă cazurile incerte.
- **Evidence:** Regulile obligatorii din planul P25 aprobat; potrivirile sunt planificate la Etapa 6 în ordinea curentă.

## D-005 · Penalități configurabile
- **Status:** approved
- **Rule:** Penalitățile se calculează pe baza regulilor configurate, nu a unor valori hardcodate.
- **Why:** Parametrii reali depind de statut și de răspunsurile la întrebările deschise.
- **Evidence:** Regulile obligatorii și întrebările despre penalități din planul P25 aprobat.

## D-006 · Separare strictă DEMO/REAL
- **Status:** approved
- **Rule:** Datele DEMO și REAL sunt domenii de date strict separate. Mediul activ se stabilește și se verifică pe server, nu se acceptă ca selecție de încredere din cererea clientului; toate citirile și scrierile sunt limitate la acel mediu, iar relațiile între medii sunt respinse. Datele DEMO sunt fictive și marcate vizibil `DEMO`.
- **Why:** Datele demonstrative trebuie să poată fi folosite fără amestecarea sau prezentarea lor drept date reale.
- **Evidence:** Cerința de separare din planul P25 și aprobarea explicită a separării stricte de către utilizator.

## D-007 · Autorizare pe server
- **Status:** approved
- **Rule:** Accesul la date se verifică pe server în funcție de rol și de utilizator; interfața client nu este o limită de securitate.
- **Why:** Restricțiile trebuie să se aplice chiar dacă un utilizator modifică cererea sau identificatorii trimiși.
- **Evidence:** Regulile obligatorii din planul P25 aprobat și ordinea curentă a etapelor, cu autentificare și autorizare la Etapa 4.

## D-008 · Închiderea exactă a raportului de reconciliere
- **Status:** approved
- **Rule:** Raportul de reconciliere trebuie să respecte exact ecuația: sold inițial + încasări − cheltuieli = sold final.
- **Why:** Raportul financiar trebuie să se reconcilieze fără diferențe ascunse de rotunjire.
- **Evidence:** Criteriul obligatoriu pentru rapoarte din planul P25 aprobat.

## D-009 · O singură asociație per instalare
- **Status:** approved
- **Rule:** O instalare P25 deservește o singură asociație. Nu se implementează multi-tenancy sau selectarea unei asociații între mai multe asociații din aceeași instalare.
- **Why:** Domeniul de instalare aprobat este o singură asociație.
- **Evidence:** Confirmarea explicită a utilizatorului în planul oficial BUILD GENERAL P25.

## D-010 · Fără contabilizarea dublă a plăților către furnizori
- **Status:** approved
- **Rule:** O plată către furnizor și tranzacția bancară care o reprezintă nu se contabilizează de două ori în totaluri sau rapoarte.
- **Why:** Evidența cheltuielilor și fluxul bancar trebuie să se reconcilieze fără dublarea aceleiași ieșiri de numerar.
- **Evidence:** Confirmarea explicită a utilizatorului în planul oficial BUILD GENERAL P25.

## D-011 · Sesiune persistentă cu limita tehnică de 400 de zile
- **Status:** approved
- **Rule:** Sesiunea Better Auth este persistentă, fără expirare obișnuită după 12 ore, și are durata maximă tehnică de 400 de zile. Sesiunea poate expira înainte ca utilizatorul să se delogheze manual.
- **Why:** Better Auth limitează durata cookie-ului persistent la 400 de zile; utilizatorul a aprobat explicit acceptarea acestei limite.
- **Evidence:** Aprobarea explicită a utilizatorului pentru închiderea Etapei 4, 2026-11-26; implementarea `session.expiresIn` este 400 de zile.

## D-012 · Import didactic Bloc A
- **Status:** approved
- **Rule:** Etapa 5 este limitată la DEMO, Blocul A, apartamentele 1–19 și lunile ianuarie–martie 2026. Administratorul și casierul încarcă, previzualizează, validează și confirmă liste Excel și extrase PDF în structurile didactice aprobate. Listele furnizează o obligație lunară per apartament, numai extrasele asociației furnizează tranzacții, iar extrasele locatarilor se păstrează ca justificative. Duplicatele sunt respinse după SHA-256 și după tip, obiect și lună în mediul activ. Configurarea locală folosește o bază DEMO nouă și păstrează baza anterioară și serviciul separat p25_test. OCR, alte formate bancare și gestionarea contractelor și facturilor furnizorilor sunt în afara Etapei 5.
- **Why:** Tema universitară poate demonstra complet importul și soldurile, cu un set controlat de documente și fără dublarea încasărilor.
- **Evidence:** Deciziile utilizatorului pentru Etapa 5 și aprobarea verificării celor 12 documente și a metodei minimale de import, 2026-11-28.

## D-013 · Reconciliere exactă între încasare și obligație
- **Status:** approved
- **Rule:** Administratorul și casierul pot reconcilia încasări în mediul autorizat. Fiecare încasare poate fi asociată unei singure obligații de aceeași valoare, iar o obligație poate avea o singură asociere activă. Automatizarea păstrează asocierile confirmate și acceptă doar o potrivire unică în ambele direcții după apartament, lună și sumă. Numai în scenariul Bloc A DEMO, luna extrasului servește drept lună de întreținere. Pentru asocierile automate se păstrează explicația și scorul exact de 100. Debitele sunt neaplicabile, încasările fără asociere sunt nereconciliate, iar cele asociate sunt reconciliate. Asocierea manuală și anularea operează exclusiv asupra legăturii. Documentele și tranzacțiile sursă se păstrează.
- **Why:** Fluxul poate fi demonstrat cu o regulă transparentă și o singură asociere per obligație, cu revizuire manuală a cazurilor incerte.
- **Evidence:** Deciziile aprobate pentru Etapa 6 și aprobarea explicită a planului minimal și a lunii extrasului pentru Bloc A DEMO, 2026-11-28.
- **Aplicare de la Etapa 7:** D-014 înlocuiește unicitatea pe obligație și permite asocierea manuală a încasărilor parțiale. Restul regulilor D-013 continuă să se aplice.

## D-014 · Alocări parțiale, ieșiri bancare și penalități estimate
- **Status:** approved
- **Rule:** O obligație poate primi mai multe încasări confirmate, fiecare alocată integral unei singure obligații din același mediu. Alocarea manuală acceptă doar o încasare liberă care încape în principalul rămas. Potrivirea automată D-013 rămâne exactă pentru obligațiile fără alocări. Datoratul, achitatul și principalul rămas se derivă din obligații și asocieri. Cheltuielile identificate se citesc din mișcările bancare și se grupează după lună și categorie, cu fiecare debit numărat o singură dată. Estimarea didactică DEMO folosește o scadență explicită și procentul zilnic configurat de administrator, fără zile de grație. Se însumează soldul principal pe zile, de după scadență până la data de referință inclusiv. O plată reduce soldul pentru zilele care urmează datei bancare. Se rotunjește o singură dată la ban și se afișează separat. Lipsa scadenței sau regulii înseamnă Necalculată. REAL nu moștenește regula didactică.
- **Why:** Etapa 7 demonstrează plățile parțiale și costurile bancare prin datele existente, cu o estimare ușor de verificat pentru penalități.
- **Evidence:** Aprobarea explicită a utilizatorului pentru planul minimal, reducerea scopului Etapei 7 și formula didactică, 2026-11-28. D-014 înlocuiește regula D-013 de unicitate pe obligație și egalitatea obligatorie a sumelor la asocierea manuală.

- **Aplicare de la Etapa 9.4:** D-021 definește noul calcul al penalităților DEMO. Formula de aici rămâne disponibilă pentru estimarea istorică.

## D-015 · Rapoarte și export PDF la cerere
- **Status:** approved
- **Rule:** Administratorul și casierul pot consulta și descărca lista de întreținere, raportul de reconciliere și raportul financiar pentru o lună disponibilă sau toate lunile din mediul autorizat. Lista arată obligațiile perioadei la data generării și distinge penalitățile necalculate. Rapoartele bancare însumează mișcările o singură dată, verifică D-008 separat pe cont și semnalează soldurile neconfirmate, inclusiv golurile și suprapunerile între extrase. Soldul tuturor lunilor este soldul de închidere al ultimului extras. Ecranul și PDF-ul folosesc aceleași date și calcule. PDFKit generează A4 la cerere, cu Noto Sans, antet de asociație, perioadă, data generării, tabele, totaluri, numerotare și marcaj DEMO. Denumirea DEMO este Asociația Bloc A, iar denumirea REAL vine din configurația instalării. Exportul este autorizat separat și nu se stochează. Documentele justificative rămân în fluxul de import, iar amânările Etapei 7 și ale portalului membrilor continuă să se aplice.
- **Why:** Tema poate demonstra soldurile, asocierile și cheltuielile din datele existente și le poate prezenta într-un PDF verificabil.
- **Evidence:** Aprobarea explicită a planului minimal Etapa 8 și confirmarea valorilor DEMO în conversația de implementare, 2026-11-28.

## D-016 · Portal de membru REAL și audit pe domenii
- **Status:** approved
- **Rule:** Administratorul REAL confirmă o legătură unică în ambele direcții între cont și membru REAL. Portalul doar în citire cere rolul membru și o singură atribuire activă, fără suprapuneri. Intervalul este `[validFrom, validTo)`, iar obligațiile sunt vizibile doar pentru luni integral incluse. Luna de tranziție și datele foștilor locatari sunt protejate. După expirare, dezactivare sau revocare accesul financiar se oprește. Rolul redobândit cere reconfirmarea legăturii. Istoricul prezintă doar data, suma și luna obligației pentru alocările din intervalul autorizat. Penalitățile REAL rămân necalculate. Regulile de vizibilitate nu transferă responsabilitatea contabilă. Jurnalul existent este extins cu domeniile DEMO, REAL, Global și Istoric. Administratorii citesc doar domeniile autorizate. Evenimentele de succes sunt înregistrate atomic cu operația, inclusiv reconcilierea automată cu rezultat zero. Detaliile sunt minimizate, iar datele de e-mail sunt eliminate din intrările vechi de creare a invitațiilor. Interfața jurnalului permite consultare și filtrare.
- **Why:** Delimitează accesul membrului de gestiunea apartamentului, păstrează istoricul și permite verificarea mutațiilor fără expunerea documentelor, secretelor sau a datelor bancare.
- **Evidence:** Aprobarea explicită a regulilor de vizibilitate, identitate și audit pentru Etapa 9.

## D-017 · Identitate vizuală comună și dashboard DEMO
- **Status:** approved
- **Rule:** Etapa 9.1 folosește paleta verde pădure, crem, alb, auriu discret și salvie, Inter local, pictograme SVG inline și componente Tailwind comune. Navigarea respectă rolul și mediul autorizat. Dashboardul principal rămâne exclusiv DEMO. Filtrul lunar schimbă cardurile și graficul obligațiilor, iar graficul comparativ păstrează toate lunile și evidențiază selecția. Cardul se numește Principal rămas de plată. Antetul REAL folosește denumirea configurată sau P25. Portalul afișează sumarul din datele deja autorizate prin D-016. Rapoartele PDF urmează D-015.
- **Why:** Unifică interfața și face situația financiară mai ușor de citit, cu aceleași permisiuni și calcule.
- **Evidence:** Aprobarea explicită a direcției vizuale, a soluțiilor tehnice și a celor trei reguli de dashboard pentru Etapa 9.1. Utilizatorul a confirmat ulterior validarea vizuală și manuală a implementării.

## D-018 · Formate bancare sintetice și deduplicare pe cont
- **Status:** approved
- **Rule:** Formatele sintetice P25 CSV și XLSX au parsere separate, un singur cont RON per document și previzualizare fără scrieri. Activarea inițială este limitată la domeniul logic DEMO în p25_test. SHA-256 deduplică documentele, ID-ul stabil deduplică tranzacțiile în cont, iar amprenta identifică doar candidați pentru confirmare manuală. Aparițiile se leagă unu-la-unu de tranzacțiile canonice. Importul concurent se serializează pe cont, cu revalidare și audit atomic. Suprapunerile verificate pot adăuga doar zile neacoperite, iar soldurile derivate se marchează distinct. Diferențele constatate blochează importul, soldurile lipsă disjuncte și golurile rămân neconfirmate. Istoricul, importurile Bloc A și regulile REAL se păstrează.
- **Why:** Demonstrează importul reproductibil și conservarea soldurilor fără a pretinde compatibilitate cu extrase autentice.
- **Evidence:** Aprobarea explicită a celor patru decizii tehnice și a condițiilor de implementare pentru Etapa 9.2.


## D-021 · Penalități DEMO versionate și ajustări istorice
- **Status:** approved
- **Rule:** Administratorul DEMO confirmă publicarea unor politici imuabile, cu efect cel mai devreme din ziua următoare în Europe/Bucharest. Grația este în zile calendaristice, iar procentul zilnic și plafonul sunt configurabile la 0–100% cu două zecimale. Scadența, grația și plafonul se fixează la prima acumulare pozitivă. Procentul zilnic urmează fiecare versiune efectivă. Calculul folosește principalul restant și plafonul raportat la principalul inițial, aritmetică exactă și o singură rotunjire la ban, cu jumătățile în sus. O tranșă confirmată sau eliberată influențează penalitatea începând cu ziua următoare datei efective din D-019/D-020. Estimarea veche rămâne istorică. REAL rămâne necalculată.
- **Ajustări:** Anulările integrale sau parțiale și corecțiile lor sunt justificate și auditate atomic. Operația închide calculul până în ziua civilă inclusiv și păstrează acumulatorul exact. O alocare confirmată mai târziu poate influența zilele deschise. Anularea păstrează plafonul consumat. Încasările se alocă principalului.
- **Vizibilitate:** Administratorul modifică, iar casierul consultă. Ecranul și PDF-ul folosesc același calcul pentru aceeași selecție, referință și date sursă. Portalul aplică D-016 și exclude motivele interne. Calculul rămâne separat de soldul bancar.
- **Why:** Permite demonstrarea unui calcul verificabil și păstrează efectele financiare deja închise.
- **Evidence:** Aprobarea celor opt decizii funcționale și a raportului tehnic al Etapei 9.4, inclusiv cele trei clarificări.


## D-022 · Roluri, portal și notificări pe medii
- **Status:** approved
- **Rule:** Administratorul, casierul, cenzorul și membrul au granturi explicite pe medii. Cenzorul consultă finanțele, reconcilierea și rapoartele în mediile acordate și își poate schimba parola. Operațiile de gestiune și exporturile generale îi sunt refuzate pe server. Administrarea globală a conturilor cere rol de administrator REAL și autoritate asupra mediilor afectate. Se păstrează cel puțin un administrator REAL activ și cel mult doi administratori activi. Invitațiile vechi cu medii nespecificate se reemit.
- **Portal și PDF:** D-016 se extinde la un cont demonstrativ exclusiv DEMO. Un cont de membru are un singur mediu și o singură legătură. Portalul și PDF-ul personal lunar folosesc aceeași citire autorizată. D-015 rămâne aplicabil exporturilor generale pentru administrator și casier. Avansul este disponibilul pozitiv al încasărilor identificabile fără ambiguitate cu atribuirea activă la data bancară, după alocări, eliberări și retururi. Datele altor membri și detaliile bancare sunt excluse. Revocarea, expirarea, dezactivarea și pierderea grantului opresc accesul la cererile ulterioare. Revenirea în rol cere reconfirmare.
- **Notificări:** Atribuirile păstrează ziua UTC și limita finală exclusivă. Notificările folosesc ziua civilă Europe/Bucharest și scadența explicită pentru principalul restant. Se afișează cu 1–7 zile înainte, în ziua scadenței și după depășire. Se derivă la cerere, fără persistență sau servicii externe. Grația privește penalitățile.
- **Why:** Cenzorul poate verifica situația financiară, iar membrul primește doar informațiile proprii și relevante. Regulile de notificare reutilizează scadențele existente.
- **Evidence:** Aprobarea integrală a deciziilor funcționale și a raportului tehnic Etapa 9.5, 2026-11-30. Validarea unitarelor, PostgreSQL, browserului, PDF-urilor și capturilor este preluată autonom până la finalizarea P25. Etapa 9.5 a fost închisă la 2026-11-30 după preflight, migrare și verificări autonome pe `p25_demo_stage5`. Probele sunt consemnate în ghidul Etapei 9.5.


## D-023 · Scopul de predare și identitatea tranzacției T4
- **Status:** approved
- **Rule:** Evaluarea P25 folosește enunțul original conservat în `docs/predare/ENUNT-P25.md`. Generarea obligațiilor din liste Excel și scadențele explicite acoperă fluxul cotelor membrilor. Registrele independente, generarea complexă a întreținerii și evidența furnizorilor, facturilor și decontărilor sunt în afara scopului final. Planurile anterioare rămân în istoric. Evaluarea cu date fictive documentează o limitare, fără derogare confirmată de profesor.
- **T4:** Hash-ul SHA-256 versionat pentru tranzacțiile noi include mediul, contul, moneda, profilul, data, suma în bani, referința normalizată și ID-ul stabil dacă există. Coloana opțională existentă stochează hash-ul nou. Amprenta anterioară continuă să fie calculată pentru candidați, iar unicitatea ID-ului stabil și verificarea contradicțiilor rămân separate. Datele istorice se citesc fără rehash. Noul hash nu devine cheie unică.
- **Why:** Predarea urmează cerințele profesorului și păstrează două tranzacții legitime cu aceleași câmpuri când banca nu oferă un ID distinct.
- **Evidence:** Aprobarea matricei de conformitate și a scopului final, Etapa 10, 2026-11-30.
