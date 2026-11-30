# Matricea de conformitate P25

Sursa primară este [enunțul original](ENUNT-P25.md). ID-urile F1–F8, T1–T4 și D1–D5 urmăresc ordinea punctelor din enunț. D-023 închide scopul funcțional minimalist. Scenariile folosesc date fictive. Proiectul nu are extrase autentice, statut, interviu documentat sau derogare confirmată de profesor. Execuția finală este consemnată în [VALIDARE-FINALA.md](VALIDARE-FINALA.md).

## Cerințe funcționale obligatorii

| ID | Formularea originală | Implementare, fișiere și teste | Stare exactă |
|---|---|---|---|
| F1 | „Membri (apartamente / membri) cu obligații lunare (cote, cotizații) generate din liste importate sau introduse; facturi / cote cu scadență.” | Excelul confirmat creează cote în `src/lib/imports/store.ts`; `Obligation.dueAt` păstrează scadența. `tests/db/stage5-import.test.mjs`, `tests/unit/stage5-import.test.mjs` și Playwright verifică traseul. | **Completă tehnic pe date fictive.** Alternativa permisă prin liste importate este implementată; un modul separat de facturi furnizori nu este cerut de acest flux. |
| F2 | „Import de extrase din minim 2 formate de bănci reale, cu parser per bancă, previzualizare și deduplicare (același extras importat de două ori, extrase care se suprapun pe perioade).” | Parsere CSV/XLSX separate și registru comun în `src/lib/imports/bank/`; previzualizare și deduplicare în `plan.ts`/`store.ts`. `tests/unit/stage92-banking.test.mjs`, `tests/db/stage92-banking.test.mjs` și Playwright. | **Parțială față de enunț.** Fluxul este complet pe două profiluri sintetice; nu există două formate provenite de la bănci reale. |
| F3 | „Potrivire a tranzacțiilor cu membrii și obligațiile: automată (referință, nume, IBAN cunoscut, sumă exactă), cu scor de încredere, apoi revizuire manuală a celor incerte; reguli învățate (IBAN-ul X = apartamentul 12).” | `src/lib/reconciliation/advanced-matching.ts`, `iban.ts`, `store.ts`; `tests/unit/stage93-matching.test.mjs` și `tests/db/stage93-allocations.test.mjs`. Setul fictiv produce 64/80 automate corecte, zero greșite, 11 manuale și 5 neidentificate. | **Completă tehnic pe date fictive.** Automatizarea REAL rămâne dezactivată în lipsa validării reale. |
| F4 | „Plăți parțiale, plăți în avans, supraplăți (reportate), plăți pentru mai multe luni într-o singură tranzacție — toate reflectate în soldul membrului.” | `allocation-history.ts`, alocările/retururile persistente și proiecția portalului. `stage93-allocation-history`, `stage93-allocations`, portalul 9.5 și Playwright. | **Completă tehnic pe date fictive.** |
| F5 | „Penalități calculate după statut (procent pe zi de întârziere, plafon, perioadă de grație), cu posibilitatea de anulare motivată.” | `src/lib/finances/penalties.ts`, `penalty-data.ts`; unitare și PostgreSQL 9.4, inclusiv 0,02%, grație, plafon, anulări și corecții. | **Completă tehnic în DEMO.** Nu poate fi validată „după statut” deoarece statutul real lipsește; REAL rămâne necalculat. |
| F6 | „Listă de plată lunară (PDF, formatul real al asociației) și raport de reconciliere care închide la ban: sold inițial + încasări − cheltuieli = sold final, pe fiecare cont.” | `src/lib/reports/model.ts`, `data.ts`, `pdf.ts`; `tests/unit/stage8-reports.test.mjs`, `tests/db/stage8-reports.test.mjs`, `stage94-pdf-sign` și Playwright verifică ecranul și PDF-ul. | **Completă tehnic pe date fictive.** Ecuația închide exact; formatul real nu poate fi confirmat fără lista asociației. |
| F7 | „Portal pentru membri: propriul sold, istoric, descărcare listă de plată; notificare la scadență.” | `/portal`, `/demo/portal`, încărcătorul comun și endpointurile personale PDF. `tests/unit/stage9-portal.test.mjs`, `stage95-notices`, browserul 9.5 și Playwright verifică sold, obligații, istoric, avans, notificări și confidențialitate. | **Completă tehnic pe date fictive.** |
| F8 | „Roluri: membru, casier / administrator, cenzor (read-only), admin.” | `src/lib/auth-policy.ts`, `authz.ts`, administrarea conturilor și autorizarea fiecărei rute/acțiuni. Unitare, `auth-stage4`, browserul 9.5 și Playwright. | **Completă.** Cenzorul consultă și își schimbă parola, fără operații de gestiune. |

## Cerințe tehnice specifice

| ID | Formularea originală | Implementare, fișiere și teste | Stare exactă |
|---|---|---|---|
| T1 | „Toată aritmetica în decimal / întregi (bani); teste pe rotunjiri și pe sume care trebuie să închidă exact.” | `BIGINT`/`bigint`, `penalties.ts`, `reports/model.ts`; teste la jumătate de ban, plafon și diferență de un ban. | **Completă.** |
| T2 | „Parser-ele de extrase sunt testate pe fixtures reale (anonimizate) din repo; un format nou se adaugă fără să atingi restul.” | Parsere separate în `csv.ts`/`xlsx.ts`, model comun și registru în `parse.ts`; fixture-uri 9.2 și teste dedicate. | **Parțială față de enunț.** Extensibilitatea este demonstrată, dar fixture-urile sunt sintetice, nu reale anonimizate. |
| T3 | „Potrivirea e un motor de reguli cu scor, explicabil (\"potrivit prin IBAN cunoscut + sumă exactă, 0.95\"); pragurile sunt configurabile.” | `advanced-matching.ts`, configurarea reconcilierii și explicația persistentă; `stage93-matching` și DB 9.3. | **Completă tehnic pe date fictive.** |
| T4 | „Importul e tranzacțional și idempotent (hash per tranzacție: dată + sumă + referință + id bancă).” | SHA-256 v2 din mediu, cont, monedă, profil, dată, suma întreagă, referință normalizată și ID stabil opțional în `plan.ts`; tranzacție și blocări în `store.ts`. Testele 9.2 verifică determinism, reimport, ID-uri absente/distincte/contradictorii, multiplicitate, medii, concurență și rollback. | **Completă fără migrare.** Hash-ul intră în coloana opțională existentă numai pentru importuri noi; istoricul și amprenta de candidat rămân compatibile. |

## Definition of Done

| ID | Formularea originală | Dovezi | Stare exactă |
|---|---|---|---|
| D1 | „Cele 3 luni reale sunt importate pe live și reconciliate la ban (raportul închide).” | Bloc A reproduce trei luni și închide la zero în testele 8 și Playwright. | **Neîndeplinită pe date reale.** Dovada tehnică folosește exclusiv date fictive. |
| D2 | „Parser-ele celor 2 bănci au teste pe fixtures; reimportul nu dublează nimic (test).” | Reimport, duplicate legitime și suprapuneri în testele 9.2 și Playwright. | **Parțială.** Reimportul este demonstrat; băncile și fixture-urile reale lipsesc. |
| D3 | „Potrivirea rezolvă automat minim 70% din tranzacțiile reale și explică fiecare decizie.” | 64/80, adică 80%, pe fixture fictiv, cu explicații și zero potriviri automate greșite. | **Neverificabilă pe date reale.** |
| D4 | „Penalitățile au minim 6 teste, inclusiv plata parțială alocată pe obligația veche.” | Peste șase teste distincte în 9.4, inclusiv FIFO versus invers și 0,02%. | **Completă tehnic.** |
| D5 | „Administratorul a comparat lista de plată generată cu a lui; diferențele sunt în INTERVIEW.md.” | Ecranul și PDF-ul sunt comparate automat; `INTERVIEW.md` este șablon necompletat. | **Neîndeplinită.** Nu există administrator intervievat sau listă reală. |

## Twist și dovezile de susținere

| Scenariu | Decizie și dovadă |
|---|---|
| Referință goală | Semnalele puternice pot identifica plata. Altfel rămâne neidentificată, cu alegere manuală justificată. `stage93-matching`, demonstrația A11. |
| Chiriaș cu nume diferit | IBAN unic și sumă exactă dau 95/100. Fără semnale suficiente sau în caz contradictoriu, revizuire manuală. Testul explicit 9.3 și plata A11. |
| Două luni și jumătate | Test în `stage93-allocation-history.test.mjs` cu două tranșe de 100 lei și una de 50 lei. Operatorul poate alege tranșele manual. |
| IBAN comun | Două apartamente candidate trimit ambele încasări la revizuire, indiferent de scor. `stage93-matching.test.mjs`. |
| Transfer greșit returnat | Operatorul asociază creditul și debitul existente, motivează și eliberează mai întâi alocările active. `stage93-allocations`, demonstrația A11. |
| Grație, plafon, 0,02%, FIFO | Testele 9.4 acoperă ziua civilă, grația, plafonul, rotunjirea și FIFO versus invers. |
| Raport neexact | Un ban diferență sau diferențe locale care se compensează păstrează starea „Sold neconfirmat”. `stage8-reports.test.mjs`. |

1. **350 lei, referință goală, restanțe 200/180.** Verific titularul, aloc 200 și 150 în FIFO și păstrez 30 lei principal. Penalitatea istorică rămâne. Dacă numai obligația veche este în întârziere și există 10 zile eligibile ulterioare, testul de la 0,02% arată 0,00 lei în FIFO și 0,06 lei în ordinea inversă. Pentru calculul real sunt necesare scadențele, plata, referința, grația și plafonul.
2. **Suprapunere.** Pentru același cont, testez intersecția intervalelor inclusive și mapez tranzacțiile unu-la-unu. Compar soldurile la limite. Numai zilele noi produc segmente noi. Vezi `planBankImport` și fișierul `suprapunere.csv`.
3. **Float.** Fracțiile binare pot falsifica egalitatea la ban. Principalul și soldurile folosesc `bigint`, iar penalitatea se rotunjește o singură dată. Testele arată efectul la sold și la jumătatea de ban.

## Concluzie

Nu a fost identificată o lacună funcțională obligatorie independentă de lipsa datelor reale. Toate fluxurile funcționale și tehnice care pot fi demonstrate cu date fictive sunt implementate și au trecut validarea autonomă. Neconformitățile rămase sunt exact cele care cer două bănci reale, trei luni reale, statut, interviu și comparația administratorului. Ele nu sunt prezentate drept derogări și nu sunt mascate prin funcționalități suplimentare.
