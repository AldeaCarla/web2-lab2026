# Evidența extraselor și a datelor

Pentru extrasele didactice acceptate în Etapa 5, vezi [ghidul de import DEMO](docs/demo/STAGE5-IMPORT.md). Inventarul de mai jos privește formatele bancare reale.

**Stare:** registru gol. Nu au fost furnizate sau inventariate extrase reale prin acest document.

Înregistrează aici numai existența și proveniența unui artefact, nu conținutul bancar propriu-zis. Păstrează fișierul într-o locație protejată, în afara repository-ului. Nu adăuga numere complete de cont, nume de plătitori, IBAN-uri, solduri reale sau date de autentificare în acest registru.

## Inventar

| ID local | Mediu (DEMO/REAL) | Sursă și responsabil de furnizare | Format / extensie | Perioadă acoperită | Date mascate? | Acord și scop | Locație securizată (fără conținut) | Status / întrebări |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

## Câmpuri de verificat pentru fiecare format

- Codificare și delimitatori (pentru formate text/CSV).
- Numele coloanelor și formatul datelor calendaristice.
- Monedă și reprezentarea sumei; semnul sau coloana pentru debit/credit.
- Identificatorul tranzacției, dacă este furnizat de bancă.
- Soldul inițial/final și relația lor cu intervalul extrasului.
- Câmpuri de descriere/remitent, cu exemple anonimizate.
- Antete, totaluri, rânduri repetate și rânduri fără tranzacție.

Valorile reale și regulile de interpretare trebuie confirmate cu administratorul/casierul și cu extrasul-sursă. Nu deduce un format real din date demonstrative.

## Etapa 9.2 — inventar sintetic

Solicitările de extrase autentice au fost refuzate. Proiectul folosește scenarii sintetice cu proveniență documentată. Validarea tehnică și manuală a profilurilor sintetice CSV/XLSX a fost finalizată în baza izolată `p25_test`. Compatibilitatea cu exporturi autentice rămâne neconfirmată. Nicio asociație reală nu a validat fluxul.

| Set | Proveniență și limită |
|---|---|
| P25 CSV, ianuarie–martie 2026 | Sume semnate și structură cu înregistrări de sold inspirate de [ghidul Lloyds CSV](https://resources.lloydsbank.com/uploadedFiles/CBOnline_upgrade/Pages/Activity_checklist/Exporting_data/col-exports-csv-balance-transaction.pdf), cu reguli CSV din [RFC 4180](https://www.rfc-editor.org/rfc/rfc4180). Antetul, codurile și adaptările RON sunt ale proiectului P25. |
| P25 XLSX, ianuarie–martie 2026 | Coloane separate pentru debit și credit după modelul descris pentru CSV în [ghidul RBS Bankline](https://www.rbs.co.uk/content/dam/rbs_co_uk/Business_and_Content/PDFs/Bankline/Export-file-layout-guide-Bankline-CSV-format_RBoS.pdf), transpuse de proiect într-un registru [SpreadsheetML ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/). [Ghidul Techcombank Business](https://techcombank.com/content/dam/techcombank/cdb-app/documents/pre-login/userguide-techcombank-business-mob-01032026.pdf) confirmă existența exportului XLSX, fără să stabilească schema folosită în P25. |

[Fișierele sintetice](fixtures/demo-stage92/) se regenerează cu `python3 fixtures/demo-stage92/generate.py`. Numele de plătitor sunt fictive. Identificatorii IBAN din fixture-uri au un cod de bancă sintetic și se pot repeta între plătitori. Scenariile includ chiriași, plăți parțiale, avansuri, supraplăți, plăți pentru mai multe luni și transferuri returnate. Aceste descrieri pregătesc date pentru etapa următoare. În Etapa 9.2 sunt verificate structura, deduplicarea și soldurile.

Fișierele suplimentare acoperă suprapuneri între luni, ID conflictual, referință lipsă, tranzacții legitime identice, sold lipsă, contradicții de continuitate, diferență de un ban, CSV neînchis, registru invalid, formulă și arhivă prea mare după decomprimare. Reimportul aceluiași document este testat folosind aceiași octeți. Ghidul tehnic descrie [formatul exact și verificările](docs/demo/STAGE92-BANKING.md).
