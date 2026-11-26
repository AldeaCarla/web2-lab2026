# Fixture-uri fictive DEMO pentru Etapa 3

`stage3-fixtures.json` este un set de date sintetice creat exclusiv pentru dezvoltarea și testarea P25. Nu provine de la o asociație, bancă, persoană sau furnizor real și nu conține IBAN-uri, CNP-uri, date de contact ori documente autentice. Toate înregistrările relaționale persistibile sunt marcate `environment: "DEMO"`; seed-ul DB le scrie numai în clusterul de test `p25_test` după verificarea fail-closed existentă. Nu rulați seed-ul fixture-urilor pe baza aplicației.

Datele calendaristice și sumele sunt arbitrare și ilustrative, exprimate în bani întregi. Ele nu reprezintă contribuții reale, scadențe, obligații legale, penalități sau reguli aprobate. Nu există procente ori valori de penalizare în set. Câmpul `amountMinor` al tranzacțiilor nu definește sensul debit/credit; formatele și semantica băncii rămân deschise în Q-004.

## Scopurile scenariilor

| Scenariu | Scop | Limitări / întrebări |
|---|---|---|
| `membership-history` | Două atribuiri în timp pentru apartamentul 03. | Nu stabilește responsabilul pentru o obligație; Q-013/Q-017. |
| `monthly-obligations` | Trei apartamente cu câte o obligație ilustrativă în fiecare din trei luni. | Sumele nu sunt tarife sau obligații aprobate; Q-005/Q-006/Q-013. |
| `partial-and-multi-obligation-payment` | Un input ipotetic de alocare explicită a unei tranzacții pe obligații din trei luni. | Nu este așteptare de alocare automată; Q-004/Q-008. |
| `unresolved-bank-reference` | Tranzacție fără referință clară, destinată revizuirii manuale conform D-004. | Parserul și deduplicarea rămân Q-004/Q-012. |
| `supplier-invoice-payments` | Factură plătită parțial apoi integral și a doua factură achitată integral; fiecare plată se leagă de o tranzacție fictivă. | Furnizorul, sumele și direcția tranzacției sunt ipotetice; tratamentul și relațiile sunt Q-004/Q-015. D-010: cash-flow numără tranzacția o dată. |
| `expense-correction-and-payment-reversal` | Corecție de factură și reversare cu referințe către plata/tranzacția inițială. | Forma corecției, efectul și aprobarea rămân Q-014/Q-015. |
| `penalty-calculation-blocked` | Confirmă că setul nu produce un rezultat de penalizare. | Calculul este blocat de Q-005–Q-007 și Q-014. |

Schema Prisma curentă nu conține încă entități pentru furnizori, facturi, plăți, alocări, corecții sau penalități. Aceste scenarii sunt descriptive și nu sunt încărcate ca rânduri DB. Seed-ul de test persistă numai apartamente, membri, atribuiri, obligații, cont, extras și tranzacții pe care schema curentă le suportă.
