# Etapa 9.4 — Penalități DEMO

## Configurare și calcul

În **Finanțe**, administratorul DEMO introduce o scadență per obligație și publică o politică după confirmarea datei, a procentului zilnic, a plafonului și a grației. Data efectivă minimă este ziua următoare în Europe/Bucharest. Versiunile publicate rămân în istoric. Parametrii de procent acceptă 0–100%, cu până la două zecimale. Grația se numără în zile calendaristice. Prima zi penalizabilă este după scadență și grație și cel mai devreme la activarea sistemului. Fără scadență sau politică aplicabilă se afișează „Necalculată”.

Regula folosește principalul restant și plafonul raportat la principalul inițial. Scadența, grația și plafonul se fixează la prima acumulare pozitivă. Procentul urmează versiunile intrate în vigoare. Calculul adună produsele exacte dintre principalul în bani, punctele de bază și zilele fiecărui interval, aplică plafonul și rotunjește o singură dată, cu jumătățile în sus. Plata parțială, aplicarea unui avans și redeschiderea principalului au efect din ziua următoare în calculul penalității. Datele efective ale soldului respectă D-019. Încasările bancare se alocă principalului. Stingerea penalităților din încasări este în afara acestei etape.

Procentul vechi și scadențele existente se păstrează la migrare. Înainte de activare, valoarea calculată prin metoda veche apare separat ca „Estimare istorică”. Pentru o referință istorică, estimarea folosește datele sursă disponibile. Modificările succesive ale setărilor vechi pot limita reproducerea unei estimări afișate anterior. REAL rămâne „Necalculată”.

## Ajustări și rapoarte

Administratorul poate anula o sumă din penalitatea rămasă, cu motiv. O corecție restaurează o parte din suma anulată și se înregistrează separat. Anularea păstrează plafonul consumat. Confirmarea închide perioada până la ziua civilă inclusiv, cu valoarea exactă înainte de rotunjire. Înregistrările confirmate mai târziu influențează baza doar pentru zilele încă deschise, cu datele efective ale alocărilor păstrate. Încărcarea unei pagini și exportul unui PDF lasă perioada deschisă. Un formular rămas în urmă cere reîncărcarea datelor.

Casierul vede principalul și sumele de penalități. Motivele interne sunt limitate la istoricul administratorului. Portalul afișează numai valorile permise pentru atribuirea membrului. Portalul disponibil în 9.4 este REAL. Încasările, ieșirile și soldul bancar din reconciliere nu includ penalități.

Ecranul de raport și exportul PDF folosesc aceeași selecție, referință și funcție de calcul. Exportul se generează la cerere. Aceleași date sursă produc aceleași valori. O alocare confirmată între vizualizare și descărcare poate modifica o perioadă încă deschisă, chiar pentru aceeași referință.

## Validare manuală în instanța izolată

1. Intră ca administrator de test și deschide **Finanțe**. Verifică politica didactică, scadențele și coloanele Calculată, Anulată și Rămasă. Într-un scenariu fără politică activă, verifică „Necalculată” și, dacă există o estimare veche, coloana distinctă.
2. Pe un scenariu sintetic cu politică deja activă, compară o obligație restantă cu o obligație achitată. Pentru testul publicării, alege o dată de mâine sau ulterioară, confirmă valorile și verifică versiunea afișată. Pentru acumulare imediată folosește numai o politică activă din datele de test.
3. În **Reconciliere**, verifică plata de 350 lei pe obligații de 200 și 180 lei în două scenarii separate. În FIFO rămân 30 lei pe a doua, iar în ordinea recentă rămân 30 lei pe prima. Compară penalitatea dacă numai una dintre obligații este în întârziere. Verifică separat avansul, eliberarea și realocarea.
4. În **Finanțe**, deschide „Ajustări și istoric” și anulează o parte din penalitate cu un motiv sintetic. Corectează o parte din anulare. Verifică istoricul, rezultatul și jurnalul. Cu două file deschise înainte de prima ajustare, confirmă că a doua filă cere reîncărcare.
5. În **Rapoarte**, compară lista de întreținere și raportul financiar cu PDF-urile deschise prin linkurile paginii. Verifică diferența bancară în raportul de reconciliere. Repetă la lățime de telefon și verifică derularea în interiorul tabelelor.
6. Ca membru REAL pe date sintetice, verifică afișarea „Necalculată” și vizibilitatea limitată la atribuirea activă. Ca administrator, verifică în **Audit** evenimentele de publicare, anulare și corecție. Ca utilizator casier verifică absența formularelor de modificare.

Migrarea `20261129150000_stage94_penalties` adaugă trei tabele. Validarea bazei principale necesită backup verificat prin restaurare, probă pe o copie nouă, aprobare explicită pentru migrare și verificare după migrare. Activarea unei politici DEMO se face separat.

## Rezultate în dezvoltare

Au trecut 60 de teste unitare și 43 PostgreSQL. Suita PostgreSQL dedicată etapei a trecut și la o rerulare de 5 teste. PostgreSQL 18.6 a rulat dintr-un director temporar nou, cu preflight-ul proiectului. Au trecut 10 migrări de la zero și upgrade-ul separat peste date sintetice create cu schema 9.3. În proba de upgrade, obligația, scadența și procentul istoric au rămas identice, iar tabelele noi au fost goale. Au trecut validarea Prisma, TypeScript, ESLint, Webpack, verificarea registrului și `git diff --check`. Chrome la 1440 și 390 px a verificat dashboardul, finanțele și rapoartele. Proba ecran/PDF a regăsit în export toate valorile monetare distincte afișate pentru cele două rapoarte testate.

Docker Desktop nu a răspuns în această sesiune. Avertismentul despre interogările suprapuse pe același client `pg`, deja consemnat în Etapa 9.3, a reapărut. Migrarea bazei principale rămâne în așteptare.


## Validare manuală confirmată de utilizator

În instanța izolată de la portul 3025, utilizatorul a confirmat autentificarea administratorului și afișarea politicii și penalităților. Pe obligația **DEMO 9.4 · Alocare** din octombrie a confirmat anularea a 1 leu și corecția de 0,50 lei, cele două intrări din istoric și audit, precum și respingerea formularului neactualizat. Încasarea de 350 lei a fost distribuită cu 200 lei pentru octombrie și 150 lei pentru noiembrie, cu 30 lei principal rămas pentru cele două obligații.

Dashboardul a afișat 350 lei încasări, 350 lei sold bancar, 7.030 lei principal restant, 13 lei penalitate calculată, 1 leu penalitate anulată și 12 lei penalitate rămasă. Situația a fost de o obligație achitată, una parțial achitată și 70 neachitate. Rapoartele au fost confirmate global.

Prima versiune a utilitarului temporar `manual-access.sh` a necesitat instalarea `ripgrep` pentru verificarea rezultatului. În copia temporară folosită local, verificarea a fost înlocuită cu `grep`. Utilitarul nu face parte din repository sau din cerințele aplicației.

## Verificări tehnice după feedback

Suita PostgreSQL și testele unitare acoperă separat avansurile, tranșele eliberate și realocarea, datele efective, drepturile casierului, închiderea perioadelor, publicarea prospectivă și fixarea condițiilor. Testele de portal REAL verifică accesul pe intervale, schimbarea locatarului și datele vizibile. Aceste scenarii au dovezi tehnice, iar rapoartele au confirmare manuală globală și probe automate separate.

În Chrome, varianta inițială a păstrat suma de 200 lei și mesajul de succes după actualizarea opțiunilor. Formularul este acum recreat când se schimbă versiunea încasării. Proba cu 200 lei și apoi 150 lei a confirmat ambele alocări în aceeași pagină, cu câmpurile și mesajul anterior resetate între confirmări.

La 1440 și 390 px au trecut probele pentru dashboard, finanțe și rapoarte. Istoricul separat nu a modificat înălțimea rândului, iar istoricul administratorului a afișat numele și ID-ul autorului. Auditul a afișat sumele în lei și a păstrat valorile tehnice în detaliile extensibile. Proba extrasului sintetic a dat diferența de reconciliere 0,00 lei. Ecranul și PDF-ul au coincis la aceeași referință pentru 36 de celule monetare în lista de întreținere și 12 în raportul financiar, în ordinea afișării.

După corecții au trecut 60/60 teste unitare și 43/43 teste PostgreSQL, precum și verificările Prisma, TypeScript, ESLint, Webpack, registrul și `git diff --check`. Probele au folosit PostgreSQL 18.6 izolat. Avertismentul de depreciere `pg` a reapărut. Contribuția manuală a utilizatorului este finalizată. Urmează aprobarea commitului local.
