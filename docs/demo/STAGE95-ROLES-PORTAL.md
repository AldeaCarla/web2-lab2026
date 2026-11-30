# Etapa 9.5 · Roluri, portal și notificări

Decizia D-022 stabilește rolurile, granturile și limitele portalului. Mediul și permisiunile se verifică pe server la fiecare intrare. Conturile se administrează în `/admin`. Invitațiile cer rolul și granturile explicite. Un membru poate primi un singur mediu. O invitație emisă înainte de Etapa 9.5 fără medii explicite trebuie reemisă.

| Suprafață | Administrator | Casier | Cenzor | Membru |
|---|---|---|---|---|
| Dashboard DEMO, finanțe, reconciliere și rapoarte | Citește | Citește | Citește | — |
| Importuri DEMO și API-ul lor | Operează | Operează | — | — |
| Acțiuni de identificare, alocare, anulare și retur | Operează | Operează | — | — |
| Reconciliere automată | DEMO | DEMO | — | — |
| Reguli, setări, scadențe și penalități | Conform mediului operației | — | — | — |
| Administrare conturi și invitații | REAL, cu verificarea tuturor mediilor afectate | — | — | — |
| Asocieri, încheiere și revocare portal | Administratorul mediului | — | — | — |
| Audit | Domeniile autorizate administratorului | — | — | — |
| PDF general | Descarcă | Descarcă | — | — |
| Portal, alerte și PDF personal | — | — | — | Date proprii |
| Schimbarea parolei | Cont propriu | Cont propriu | Cont propriu | Cont propriu |

Portalul REAL este la `/portal`, iar portalul DEMO la `/demo/portal`. Extrasul PDF se solicită la `/api/portal/{real,demo}/pdf?luna=AAAA-LL`. Luna este singurul parametru acceptat. Portalul și extrasul folosesc aceeași proiecție autorizată. La expirare, revocare, dezactivare sau pierderea grantului, cererile ulterioare pierd accesul. Fișierele deja descărcate rămân pe dispozitivul utilizatorului.

Atribuirile folosesc ziua UTC și intervalul `[validFrom, validTo)`. O lună apare numai dacă prima și ultima zi sunt cuprinse integral. Istoricul filtrează atât data bancară, cât și data efectivă. Avansul include doar încasările identificate ale membrului, din atribuirea curentă la data bancară. Principalul, avansul și penalitatea sunt afișate distinct.

Notificările folosesc ziua civilă Europe/Bucharest. Se afișează pentru principalul restant, cu 1–7 zile înaintea scadenței, în ziua scadenței și după termen. După plata integrală, alerta dispare la următoarea încărcare. Grația se aplică în calculul penalității. Fluxul de notificări nu are tabele, programări sau livrare externă.

## Scenarii reproductibile

`tests/browser/stage95.mjs` pornește o instanță locală pe portul 3095 numai după preflight pe `p25_test`. Creează o schemă nouă, aplică toate migrările, generează în memorie datele de autentificare și rulează probele cu Chrome prin CDP. Fixture-urile au cinci sesiuni pentru cele patru roluri, cu câte un membru fictiv pe mediu. Demonstrația include sumă achitată parțial, avans, fost locatar, date martor ale unui vecin și cele trei stări de notificare.

Automatizarea folosește buildul Webpack existent și executabilul indicat în `P25_CHROME`. Directorul capturilor se configurează prin `P25_SCREENSHOTS`. Suita PostgreSQL completă pe date curate se rulează cu `npm run test:db -- --fresh-schema`. Comparația de integritate se rulează autonom cu `node tests/browser/stage95-migration.mjs`. Aceasta reconstruiește schema 9.4 cu date fictive, compară manifestul la upgrade și face rollback al probei.

## Rezultate verificate

| Probă | Rezultat |
|---|---|
| Vitest | 68 din 68 teste unitare trecute. |
| PostgreSQL | 48 din 48 teste trecute pe schemă curată. Inclusiv invitații și promovări concurente, păstrarea unui administrator REAL, refuzuri fără efecte în bază, avansul fostului locatar și penalitatea DEMO în portal. |
| Migrare | 11 migrări de la zero. La upgrade, manifest identic pentru rândurile preexistente din 30 de tabele pe schema 9.4 reconstruită cu date fictive, excluzând coloana nouă și rolul nou așteptate. |
| Browser | 10 combinații sesiune–viewport trecute în Chrome, la 1440 și 390 px. Formulare și navigare, grant explicit pentru invitație, parola proprie a cenzorului, acces condiționat de grantul REAL și acces direct la pagini și API-uri. |
| Portal și PDF | Cele două PDF-uri personale au fost citite și comparate cu ecranul. Testele acoperă parametri suplimentari sau duplicați, mediu străin și acces refuzat după cinci situații de revocare. Plata integrală elimină alerta la reîncărcare. |
| Verificări statice | Prisma, TypeScript, ESLint, build Webpack, lint registru și `git diff --check` trecute. |

La prima rulare, schema de test existentă conținea date care afectau numărul de administratori și totalurile dashboardului. Rularea în schemă nouă a păstrat datele locale și a eliminat interferența. Au fost corectate mesajul de asociere, tipurile parametrilor din fixture, închiderea documentului PDF în harness și pauzele dintre grupurile de autentificări pentru a respecta limita Better Auth. Verificarea vizuală a dus la dezactivarea comenzilor de auto-administrare în interfață, conform refuzului deja aplicat pe server.

Execuția finală nu are verificări eșuate sau blocate în mediul izolat. Avertismentul de depreciere `pg` rămâne. Validarea vizuală folosește Chrome la două dimensiuni de viewport. Migrarea și probele în baza principală nu fac parte din această execuție.

## Capturi pentru documentație și prezentare

| Rol | Desktop | Mobil |
|---|---|---|
| Administrator | [Administrare](../../build/p25-stage95/capturi/administrator-1440.png) | [Administrare](../../build/p25-stage95/capturi/administrator-390.png) |
| Casier | [Importuri](../../build/p25-stage95/capturi/casier-1440.png) | [Importuri](../../build/p25-stage95/capturi/casier-390.png) |
| Cenzor | [Consultare finanțe](../../build/p25-stage95/capturi/cenzor-1440.png) | [Consultare finanțe](../../build/p25-stage95/capturi/cenzor-390.png) |
| Membru DEMO | [Portal](../../build/p25-stage95/capturi/membru-demo-1440.png) | [Portal](../../build/p25-stage95/capturi/membru-demo-390.png) |
| Membru REAL fictiv | [Portal](../../build/p25-stage95/capturi/membru-real-1440.png) | [Portal](../../build/p25-stage95/capturi/membru-real-390.png) |

Capturile sunt păstrate local în `build/p25-stage95/capturi/`, director exclus din Git. Pentru regenerare, automatizarea acceptă această destinație prin `P25_SCREENSHOTS`. Capturile conțin exclusiv date fictive. Sesiunile, parolele și linkurile de invitație au fost folosite numai în timpul probelor.
