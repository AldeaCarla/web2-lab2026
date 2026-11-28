# Etapa 9.3 — Potrivire avansată și alocări

## Închidere

Implementarea Etapei 9.3 este în commitul `a393a0d210a7cacb0f49b038e5d25f3f737adad6`. Au trecut 49 de teste unitare și 38 PostgreSQL, precum și validarea Prisma, TypeScript, ESLint, build-ul Webpack și verificarea registrului. Probele Chromium la 1440 și 390 px au acoperit reconcilierea, dashboardul, raportul financiar și exportul PDF. Validarea manuală în `p25_test` a fost confirmată. Detaliile verificărilor ghidate și confirmarea globală sunt consemnate separat mai jos.

Backupul privat al bazei `p25_demo_stage5` a fost verificat prin restaurare într-o instanță PostgreSQL 18.7 separată, cu volum propriu. Copia restaurată a coincis cu manifestul pentru toate cele 23 de tabele, 176 de constrângeri, 58 de indexuri și 25 de chei externe. Migrările `20261128200000_stage93_allocations` și `20261128201000_stage93_wrong_transfer` au trecut verificările pe copia izolată și au fost aplicate apoi în `p25_demo_stage5`, după aprobare. Prisma a confirmat 9 migrări finalizate, fără migrări restante. Backupul și copia izolată sunt păstrate.

Comparația după migrare a confirmat păstrarea valorilor coloanelor preexistente din toate cele 23 de tabele, inclusiv ID-urile, datele bancare originale, relațiile, scorurile, explicațiile, utilizatorii, rolurile, permisiunile și auditul. Migrarea a adăugat 19 coduri unice de apartament și 57 de identificări, cu suma integrală și data bancară pentru fiecare alocare istorică. Verificările au confirmat absența avansurilor, returnărilor, regulilor IBAN și a datelor bancare sintetice noi în baza principală.

| Indicator Bloc A | Valoare păstrată |
|---|---:|
| Apartamente / obligații | 19 / 57 |
| Tranzacții / asocieri | 75 / 57 |
| Documente importate / binare | 12 / 6 |
| Încasări | 28.113,90 lei |
| Cheltuieli | 28.143,90 lei |
| Sold final | 4.970,00 lei |
| Principal rămas | 0,00 lei |

Pe aplicația principală de la portul 3000 au trecut probele tehnice pentru reconciliere, dashboard, cele trei rapoarte și totalurile din PDF-uri. Utilizatorul a confirmat manual funcționarea dashboardului și a paginii Reconciliere și a aprobat închiderea oficială a Etapei 9.3. Etapa 9.4 este următoarea și nu a fost începută.

## Operare

Pagina Reconciliere permite filtrarea pe lună și cont și identificarea separată de distribuirea unei încasări. Pornește automatizarea explicit din pagina DEMO. Verifică motivele și scorurile înainte de a confirma manual. Procentul este un scor determinist, fără interpretare probabilistică. Referințele recunosc coduri explicite precum «ap. 12» și luni cu an precum «2026-01» sau «ianuarie 2026». Codurile Bloc A sunt păstrate ca valori numerice canonice. Alte apartamente existente primesc un cod unic implicit dacă eticheta nu permite derivarea sigură.

Alocările și corecțiile păstrează datele efective, sumele în bani și auditul. Dintr-o încasare deja identificată, avansul nefolosit se aplică la data curentă. Tranșele eliberate prin corecție se realocă cel mai devreme la data corecției. Pentru o returnare, selectează creditul și debitul existente, cu justificare. Dacă disponibilul este insuficient, corectează alocările înaintea asocierii. Data bancară a debitului rămâne referința rapoartelor bancare, iar asocierea poate avea o dată efectivă ulterioară. Marchează un debit cunoscut drept returnare neasociată când legătura nu este încă verificată. Fluxul nu inițiază niciun transfer bancar. Marchează explicit un retur ca transfer greșit după anularea alocărilor active. Restul încasării respective rămâne disponibil pentru alte retururi și este exclus din avansuri.

## Cheile regulilor IBAN

Pe aplicația principală, `P25_IBAN_HMAC_DEMO` este păstrată persistent în configurația locală privată, exclusă din Git, cu permisiuni `0600`. Cheia generată din 32 de octeți aleatori are o copie de recuperare cu permisiuni `0600`, într-un director privat `0700`. După repornire a fost verificată folosirea aceleiași chei și funcționarea HMAC printr-o probă în memorie. `P25_IBAN_HMAC_REAL` rămâne neconfigurată, iar automatizările REAL sunt dezactivate. Păstrează cheile în depozitul privat de secrete, cu o copie de recuperare protejată și acces restricționat. Fără cheia corespunzătoare, cu o cheie prea scurtă sau cu chei identice, motorul omite semnalul IBAN și refuză memorarea regulii. O cheie pierdută nu poate fi derivată din amprentele existente. Recuperează cheia originală din copia privată ori dezactivează regulile afectate și reconfirmă-le cu cheia nouă. În interfață se afișează doar valorile mascate.

## Limite și verificare

Automatizarea REAL necesită aprobare separată. Setul de evaluare a potrivirii și formatele 9.2 sunt sintetice. Compatibilitatea cu extrase bancare autentice și performanța potrivirii pe date reale rămân neconfirmate. Nicio asociație reală nu a validat fluxul. Cerința integrală a profesorului va fi furnizată separat. Estimarea penalității păstrează modelul DEMO existent și folosește tranșe. Nu sunt incluse sistemul complet de penalități și evidența contabilă a Etapei 9.5.

În `p25_test`, verifică migrarea cu preflight-ul proiectului și rulează testele unitare, PostgreSQL, Prisma, TypeScript, ESLint, build-ul Webpack și lint-ul registrului. Compară Bloc A înainte și după migrare, apoi verifică în Chromium interfața la 1440 și 390 px. Validarea manuală în `p25_test` a fost aprobată și confirmată. Rezultatele aplicării controlate în baza DEMO principală sunt consemnate la închidere.

Setul sintetic reproductibil din [fixture-ul de potrivire](../../fixtures/demo-stage93/matching.mjs), cu așteptări fixate înaintea evaluării, a produs 64 din 80 de potriviri automate corecte (80%), 0 greșite, 11 în verificare manuală și 5 neidentificate. Cele trei perechi de transferuri repetate au rămas în verificare. Testul PostgreSQL confirmă același set de 64 de asocieri și reluarea fără asocieri suplimentare.

## Avertismente pg și Node

În suita integrării 9.3, `--trace-deprecation` a identificat apelul `Client.query` din `pg`, prin `PgTransaction.queryRaw` și `PgTransaction.performIO` din adaptorul Prisma. Avertismentul apare când o tranzacție programează o interogare pe același client în timp ce interogarea anterioară rulează. `pg` anunță eliminarea acestui comportament în versiunea 9. Cele trei probe 9.3 au trecut și cu trasarea activă. Avertismentul a reapărut la probele aplicației pe copia izolată și pe baza principală. Node a raportat și `MODULE_TYPELESS_PACKAGE_JSON` la importul direct al modulului TypeScript pentru proba HMAC. Probele au trecut, iar dependențele și configurația de module au rămas neschimbate.

## Date pentru validarea manuală

Instanța locală folosește portul 3025 și conexiunea verificată la `p25_test`. Contul bancar sintetic «9.3 Manual · DEMO» conține situațiile de potrivire, alocare și retur. Portalul folosește un apartament sintetic în domeniul logic REAL, în aceeași bază de test, cu o lună de tranziție și o lună completă. Verificările ghidate au confirmat scorurile și explicațiile, cele două reconcilieri automate, stările plăților incerte și neidentificate, alocarea manuală, mascarea și dezactivarea regulii IBAN și alocarea pe trei luni. Pentru decembrie, raportul a afișat 50,00 lei achitat și 50,00 lei rămas. Utilizatorul a confirmat global celelalte puncte ale listei, iar apoi a aprobat finalizarea validării manuale în `p25_test`.
