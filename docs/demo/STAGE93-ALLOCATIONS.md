# Etapa 9.3 — Potrivire avansată și alocări

## Operare

Pagina Reconciliere permite filtrarea pe lună și cont și identificarea separată de distribuirea unei încasări. Pornește automatizarea explicit din pagina DEMO. Verifică motivele și scorurile înainte de a confirma manual. Procentul este un scor determinist, fără interpretare probabilistică. Referințele recunosc coduri explicite precum «ap. 12» și luni cu an precum «2026-01» sau «ianuarie 2026». Codurile Bloc A sunt păstrate ca valori numerice canonice. Alte apartamente existente primesc un cod unic implicit dacă eticheta nu permite derivarea sigură.

Alocările și corecțiile păstrează datele efective, sumele în bani și auditul. Dintr-o încasare deja identificată, avansul nefolosit se aplică la data curentă. Tranșele eliberate prin corecție se realocă cel mai devreme la data corecției. Pentru o returnare, selectează creditul și debitul existente, cu justificare. Dacă disponibilul este insuficient, corectează alocările înaintea asocierii. Data bancară a debitului rămâne referința rapoartelor bancare, iar asocierea poate avea o dată efectivă ulterioară. Marchează un debit cunoscut drept returnare neasociată când legătura nu este încă verificată. Fluxul nu inițiază niciun transfer bancar. Marchează explicit un retur ca transfer greșit după anularea alocărilor active. Restul încasării respective rămâne disponibil pentru alte retururi și este exclus din avansuri.

## Cheile regulilor IBAN

Configurează `P25_IBAN_HMAC_DEMO` și `P25_IBAN_HMAC_REAL` prin mediul procesului sau prin configurația locală privată. Folosește valori aleatorii distincte, de cel puțin 32 de caractere. Păstrează cheile în depozitul privat de secrete, cu o copie de recuperare protejată și acces restricționat. Fără cheia corespunzătoare, cu o cheie prea scurtă sau cu chei identice, motorul omite semnalul IBAN și refuză memorarea regulii. O cheie pierdută nu poate fi derivată din amprentele existente. Recuperează cheia originală din copia privată ori dezactivează regulile afectate și reconfirmă-le cu cheia nouă. În interfață se afișează doar valorile mascate.

## Limite și verificare

Automatizarea REAL necesită aprobare separată. Probele folosesc baza izolată `p25_test`; formatele 9.2 rămân sintetice și compatibilitatea cu extrase autentice rămâne neconfirmată. Cerința integrală a profesorului va fi furnizată separat. Estimarea penalității păstrează modelul DEMO existent și folosește tranșe. Nu sunt incluse sistemul complet de penalități și evidența contabilă a Etapei 9.5.

În `p25_test`, verifică migrarea cu preflight-ul proiectului și rulează testele unitare, PostgreSQL, Prisma, TypeScript, ESLint, build-ul Webpack și lint-ul registrului. Compară Bloc A înainte și după migrare, apoi verifică în Chromium interfața la 1440 și 390 px. Validarea manuală în `p25_test` a fost aprobată și confirmată. Backupul și orice migrare a bazei DEMO principale necesită aprobări separate.

Setul reproductibil din [fixture-ul de potrivire](../../fixtures/demo-stage93/matching.mjs), cu așteptări fixate înaintea evaluării, a produs 64 din 80 de potriviri automate corecte (80%), 0 greșite, 11 în verificare manuală și 5 neidentificate. Cele trei perechi de transferuri repetate au rămas în verificare. Testul PostgreSQL confirmă același set de 64 de asocieri și reluarea fără asocieri suplimentare.

## Avertismentul driverului PostgreSQL

În suita integrării 9.3, `--trace-deprecation` a identificat apelul `Client.query` din `pg`, prin `PgTransaction.queryRaw` și `PgTransaction.performIO` din adaptorul Prisma. Avertismentul apare când o tranzacție programează o interogare pe același client în timp ce interogarea anterioară rulează. `pg` anunță eliminarea acestui comportament în versiunea 9. Cele trei probe 9.3 au trecut și cu trasarea activă. Dependențele au rămas la versiunile existente.

## Date pentru validarea manuală

Instanța locală folosește portul 3025 și conexiunea verificată la `p25_test`. Contul bancar sintetic «9.3 Manual · DEMO» conține situațiile de potrivire, alocare și retur. Portalul folosește un apartament sintetic în domeniul logic REAL, în aceeași bază de test, cu o lună de tranziție și o lună completă. Verificările ghidate au confirmat scorurile și explicațiile, cele două reconcilieri automate, stările plăților incerte și neidentificate, alocarea manuală, mascarea și dezactivarea regulii IBAN și alocarea pe trei luni. Pentru decembrie, raportul a afișat 50,00 lei achitat și 50,00 lei rămas. Utilizatorul a confirmat global celelalte puncte ale listei, iar apoi a aprobat finalizarea validării manuale în `p25_test`.
