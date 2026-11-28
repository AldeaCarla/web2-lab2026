# Etapa 8 — Rapoarte și PDF

## Verificare în DEMO

1. Pornește sau repornește aplicația cu codul Etapei 8 și baza existentă `p25_demo_stage5`, folosind configurarea conexiunii din [ghidul Etapei 5](STAGE5-IMPORT.md). Dacă datele sunt deja importate și reconciliate, treci direct la pornirea serverului. Deschide `http://localhost:3000/rapoarte` sau intră în **Rapoarte DEMO** din dashboard după autentificare ca administrator sau casier.
2. În **Lista de întreținere**, selectează **Toate lunile**. Verifică 19 apartamente, 57 de obligații achitate, 28.113,90 RON datorat și achitat și 0,00 RON rămas. Pentru datele DEMO de referință, penalitățile sunt **Necalculate**. Data de referință în UTC apare în ecran și PDF.
3. În **Raport de reconciliere**, verifică 75 de tranzacții, dintre care 57 de încasări și 18 ieșiri. Pentru setul reconciliat, verifică zero încasări nereconciliate. Sumarul contului Bloc A trebuie să afișeze **5.000,00 + 28.113,90 − 28.143,90 = 4.970,00 RON**, cu diferență 0,00 RON și „Sold confirmat”.
4. În **Raport financiar**, verifică aceleași rulaje și solduri, comisioanele de 30,00 RON și totalul ieșirilor de 28.143,90 RON. Alege apoi februarie 2026 și verifică 4.990,00 RON sold inițial, 9.724,00 RON încasări, 9.734,00 RON ieșiri, 4.980,00 RON sold final și 25 de tranzacții.
5. Folosește **Descarcă PDF** pentru fiecare raport. Compară totalurile, perioada, data și tabelele cu ecranul. Verifică „Asociația Bloc A”, diacriticele, marcajul DEMO pe fiecare pagină, anteturile repetate și „Pagina X din Y” în rapoartele cu mai multe pagini. Ecranul și exportul citesc datele la fiecare cerere. Dacă datele se schimbă între consultare și export, reafișează raportul înainte de comparație.

## Comportamentul rapoartelor bancare

Lunile provin din obligații pentru întreținere și din începutul perioadei extraselor pentru rapoartele bancare. Fiecare cont are propriul sumar. Pentru toate lunile, soldul inițial provine din primul extras și soldul final din ultimul. Diferența reprezintă soldul final din extras minus soldul calculat. Golurile, suprapunerile, soldurile lipsă și diferențele marchează sumarul ca „Sold neconfirmat”. Ieșirile sunt grupate din tranzacțiile bancare. În REAL, debitele fără o categorie stabilită apar ca „Necategorizate”.

## Verificare în REAL și audit

Setează `P25_REAL_ASSOCIATION_NAME` în configurația serverului și repornește aplicația. Cu un cont autorizat ca administrator sau casier în REAL, deschide `/real/rapoarte`. Verifică denumirea configurată, datele exclusiv REAL și sumarul separat pentru fiecare cont. Un membru, un utilizator anonim sau un cont cu rol de personal numai în celălalt mediu primește HTTP 403 la ruta de export.

PDFKit folosește fontul local Noto Sans Regular din proiectul Noto, distribuit cu [licența SIL Open Font License 1.1](../../src/lib/reports/fonts/OFL.txt). Vezi [rezultatul auditului de dependențe](../security/DEPENDENCY-AUDIT-2026-11-26.md#verificare-etapa-8).
