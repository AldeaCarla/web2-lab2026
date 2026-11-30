# P25 · Reconciliere extrase bancare pentru o asociație

Categoria E · Integrări & fișiere · Dificultate ★★★★ · Efort estimat ~38h · Runda 1 · 1 student

**Pe scurt:** aplicație pentru o asociație reală (de proprietari, de părinți, un ONG, un club): importă extrase bancare din formate diferite, potrivește încasările cu membrii și facturile / cotele lor, calculează solduri și penalități după statut, generează listele de plată și un portal pentru membri.

### Input uman obligatoriu

O asociație reală (asociația de proprietari din blocul tău e perfectă). Obții **extrase bancare reale, anonimizate**, de la **minim 2 bănci diferite** (formate CSV / XLSX / MT940 diferite), pe minim 3 luni, plus regulile din statut (termen de plată, penalități, ce se întâmplă la plata parțială). Interviu cu administratorul / casierul: cum potrivește azi plățile, ce îl înnebunește (oameni care plătesc fără să scrie apartamentul). INTERVIEW.md + STATEMENTS.md.

### Context real

În fiecare lună, cineva potrivește manual 80 de plăți cu 80 de apartamente, dintre care 15 au scris "întreținere" fără număr, 5 au plătit jumătate și 3 au plătit de două ori. Apoi calculează penalități cu calculatorul.

### Cerințe funcționale (must)

- Membri (apartamente / membri) cu obligații lunare (cote, cotizații) generate din liste importate sau introduse; facturi / cote cu scadență.
- **Import de extrase** din minim 2 formate de bănci reale, cu parser per bancă, previzualizare și **deduplicare** (același extras importat de două ori, extrase care se suprapun pe perioade).
- **Potrivire** a tranzacțiilor cu membrii și obligațiile: automată (referință, nume, IBAN cunoscut, sumă exactă), cu scor de încredere, apoi revizuire manuală a celor incerte; reguli învățate (IBAN-ul X = apartamentul 12).
- Plăți parțiale, plăți în avans, supraplăți (reportate), plăți pentru mai multe luni într-o singură tranzacție — toate reflectate în soldul membrului.
- **Penalități** calculate după statut (procent pe zi de întârziere, plafon, perioadă de grație), cu posibilitatea de anulare motivată.
- Listă de plată lunară (PDF, formatul real al asociației) și **raport de reconciliere** care închide la ban: sold inițial + încasări − cheltuieli = sold final, pe fiecare cont.
- Portal pentru membri: propriul sold, istoric, descărcare listă de plată; notificare la scadență.
- Roluri: membru, casier / administrator, cenzor (read-only), admin.

### Cerințe tehnice specifice

- **Toată aritmetica în decimal / întregi (bani)**; teste pe rotunjiri și pe sume care trebuie să închidă exact.
- Parser-ele de extrase sunt testate pe fixtures reale (anonimizate) din repo; un format nou se adaugă fără să atingi restul.
- Potrivirea e un motor de reguli cu scor, explicabil ("potrivit prin IBAN cunoscut + sumă exactă, 0.95"); pragurile sunt configurabile.
- Importul e tranzacțional și idempotent (hash per tranzacție: dată + sumă + referință + id bancă).

### Twist: plata care nu seamănă cu nimic și penalitatea de 0.02% pe zi

Potrivirea trebuie să rezolve cazurile reale din extrasele tale: referință goală, nume diferit de proprietar (plătește chiriașul), sumă care acoperă 2 luni și jumătate, două plăți de la același IBAN pentru apartamente diferite, un transfer greșit returnat. Fiecare caz are o decizie explicită și o cale manuală. Penalitățile se calculează **pe zile calendaristice de întârziere, pe fiecare obligație, cu perioadă de grație și plafon din statut**, iar o plată parțială se alocă întâi pe obligația cea mai veche (sau după regula statutului) — ordinea de alocare schimbă penalitatea și trebuie testată. Raportul de reconciliere nu se poate închide dacă nu dă exact; aplicația arată unde e diferența.

### Variabilele tale

- Asociația reală, băncile și formatele lor.
- Regulile din statut (grație, procent, plafon, ordine de alocare).
- Pragul de încredere pentru potrivire automată.

### Definition of Done

- Cele 3 luni reale sunt importate pe live și reconciliate la ban (raportul închide).
- Parser-ele celor 2 bănci au teste pe fixtures; reimportul nu dublează nimic (test).
- Potrivirea rezolvă automat minim 70% din tranzacțiile reale și explică fiecare decizie.
- Penalitățile au minim 6 teste, inclusiv plata parțială alocată pe obligația veche.
- Administratorul a comparat lista de plată generată cu a lui; diferențele sunt în INTERVIEW.md.

### La susținere te întrebăm

- Un membru plătește 350 lei cu referință goală, având restanțe de 200 (oct) și 180 (nov): cum aloci și ce penalitate rămâne?
- Cum detectezi că un extras se suprapune cu unul importat deja?
- De ce nu folosești float pentru bani și unde s-ar vedea?
