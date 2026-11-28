# Obligații, cheltuieli și penalități P25

Din dashboard, deschide **Obligații și cheltuieli DEMO**. Principalul datorat vine din listele de întreținere. Principalul achitat este suma încasărilor asociate, iar diferența determină starea **Achitată**, **Achitată parțial** sau **Neachitată**. În **Reconciliere**, o încasare liberă poate fi asociată manual unei obligații cu sold suficient. La anulare, suma revine în principalul rămas. Potrivirea automată exactă tratează doar obligațiile fără asocieri.

Ieșirile sunt grupate după luna datei bancare și categorie. Categoriile identificate provin din descrierile didactice. Debitele necategorizate sunt afișate separat și nu intră în totalul cheltuielilor identificate. Soldul bancar DEMO este ultimul sold final importat pentru contul Bloc A.

Administratorul DEMO poate configura procentul zilnic și poate introduce explicit o scadență. Câmpurile goale înlătură valoarea configurată. **Necalculată** indică o scadență sau o regulă indisponibilă. Estimarea rămâne separată de principal și se recalculează cu setările curente. Folosește zile UTC de după scadență până la data de referință inclusiv. O încasare reduce soldul folosit începând din ziua următoare plății. Exemplul de 0,10% pe zi este exclusiv didactic. REAL afișează penalitățile ca necalculate până la confirmarea regulilor aplicabile.

## Verificare manuală

1. Pornește aplicația cu `p25_demo_stage5` și contul de la Etapa 5. Dacă migrarea lipsește, activează conexiunea acestei baze conform [ghidului Etapei 5](STAGE5-IMPORT.md), apoi rulează `npm run db:migrate:deploy` și `npm run db:generate`.
2. Din dashboard, deschide **Obligații și cheltuieli DEMO**. Verifică 19 apartamente, 57 de obligații achitate integral, 28.113,90 RON datorat și achitat și 0,00 RON principal rămas.
3. Verifică **Necalculată** la obligațiile fără scadență. Scenariul existent se verifică fără completarea scadențelor sau a procentului.
4. În secțiunea de ieșiri bancare, verifică 28.113,90 RON furnizori și servicii, 30,00 RON comisioane, 28.143,90 RON total cheltuieli identificate și 4.970,00 RON sold bancar final. Tabelul are șase categorii pe fiecare dintre cele trei luni.

Plățile parțiale, duplicatele concurente și penalitățile cu date fictive sunt verificate prin `npm run test:db` în serviciul izolat `p25_test`.

## Funcții amânate

Avansuri și supraplăți, împărțirea unei încasări între obligații, registru separat de furnizori, contracte, facturi și evidența facturilor neachitate.
