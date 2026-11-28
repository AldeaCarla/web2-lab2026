# Reconciliere bancară P25

Etapa 6 asociază o încasare unei singure obligații de aceeași valoare. Tabela `Reconciliation` păstrează legătura separat și include mediul în ambele relații. Documentele, obligațiile și tranzacțiile sursă rămân intacte.

În Bloc A DEMO, descrierea încasării indică apartamentul, iar extrasul lunar indică luna de întreținere. Potrivirea automată acceptă doar perechi unice în ambele direcții, la sumă exactă. Păstrează explicația și scorul 100. În REAL, administratorul și casierul pot confirma sau anula asocieri manuale în mediul autorizat. Un credit fără asociere rămâne **Nereconciliată**. Ieșirile sunt **Neaplicabilă** pentru asocierea cu obligații.


În Etapa 7, asocierea manuală acceptă și încasări parțiale. Vezi [ghidul Etapei 7](STAGE7-FINANCES.md).
## Verificare manuală pe baza existentă

1. Pornește aplicația cu baza `p25_demo_stage5` și administratorul deja configurat, conform [ghidului Etapei 5](STAGE5-IMPORT.md). Aplică migrarea prin `npm run db:migrate:deploy` cu acel URL activ și regenerează clientul cu `npm run db:generate` dacă migrarea și generarea nu au fost deja făcute.
2. Deschide **Reconciliere DEMO** din dashboard. Lasă **Toate lunile** și **Toate stările**, apoi apasă **Reconciliază automat**. Verifică **57 Reconciliată**, **0 Nereconciliată**, **18 Neaplicabilă** și **28.113,90 RON** total reconciliat.
3. Apasă din nou **Reconciliază automat**. Trebuie să raporteze zero asocieri noi. Selectează ianuarie și starea **Neaplicabilă**, apoi apasă **Aplică filtrele**. Tabelul trebuie să afișeze șase ieșiri.
4. Revino la toate stările. Anulează o asociere din ianuarie, găsește încasarea prin filtrul **Nereconciliată**, alege obligația cu apartamentul și luna corespunzătoare și apasă **Asociază manual**. Totalul pentru toate lunile trebuie să revină la valoarea de la pasul 2.

Filtrul de stare restrânge tabelul. Sumarele urmăresc luna selectată. După anulare, butonul automat poate reface o asociere care îndeplinește în continuare regula. Fluxul păstrează plățile parțiale, alocările multiple, penalitățile și raportul financiar pentru etapele ulterioare.
