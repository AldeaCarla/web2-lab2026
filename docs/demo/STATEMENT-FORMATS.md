# Fișiere demonstrative P25 — formate fictive

Aceste fișiere sunt create exclusiv pentru demonstrație. Nu reproduc extrase reale și nu sunt asociate unei bănci. Toate descrierile, referințele, datele și sumele sunt fictive.

Fișierele sunt exemple de două structuri diferite, nu parser-e și nu date de intrare pentru aplicație în Build 2. Nu sunt încărcate, citite sau importate de dashboard. Importul Etapei 5 folosește documentele Excel și PDF descrise în [ghidul DEMO](STAGE5-IMPORT.md).

## Format A — CSV cu separator punct și virgulă

Fișier: `fixtures/demo-statements/format-a.csv`.

| Câmp | Tip | Semnificație |
|---|---|---|
| `demo_marker` | text | Marcajul constant `DEMO`. |
| `booking_date` | dată ISO `YYYY-MM-DD` | Data fictivă a înregistrării. |
| `direction` | `CREDIT` sau `DEBIT` | Direcție ilustrativă, fără a defini semantica unui format bancar real. |
| `amount_minor` | întreg | Valoare în bani RON; `10000` înseamnă `100,00 RON`. |
| `currency` | text | Constant `RON`. |
| `reference` | text | Referință fictivă unică în exemplu. |
| `description` | text | Descriere fictivă, fără date personale sau de cont. |

Primul rând este antetul; delimitatorul este `;`. Valorile sunt ilustrative și nu reprezintă convenții confirmate ale unei bănci.

## Format B — JSON cu metadate și listă de înregistrări

Fișier: `fixtures/demo-statements/format-b.json`.

Documentul conține `environment` (`DEMO`), `format_name`, `currency` (`RON`), intervalul `period` și lista `entries`. Fiecare înregistrare folosește `bookedAt` în format ISO, `flow` (`CREDIT`/`DEBIT`), `amountMinor` ca întreg în bani RON, `transactionRef` fictiv și `memo` fictiv.

Acest format este independent de CSV-ul Format A și nu implică compatibilitate cu un produs bancar real.

## Valori pentru obligațiile seed-ului

Seed-ul Build 2 creează câte o obligație demonstrativă de `100,00 RON` pentru fiecare apartament DEMO și fiecare lună din ianuarie–martie 2026. Suma este doar o valoare fictivă necesară exemplelor; nu este regulă de cotizație și nu descrie o obligație reală.
