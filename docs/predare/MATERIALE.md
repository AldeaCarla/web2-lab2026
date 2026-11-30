# P25 · Reconciliere extrase bancare pentru o asociație

## Rezumat

P25 este o aplicație web universitară pentru reconcilierea încasărilor membrilor unei asociații. Acceptă liste didactice Excel și extrase PDF, CSV și XLSX, separă sursele bancare de alocări și produce rapoarte verificabile la ban. Interfața distinge administratorul, casierul, cenzorul și membrul. Demonstrația folosește exclusiv date fictive.

## Arhitectură

Browserul comunică cu Next.js. Better Auth gestionează sesiunile. Serverul verifică grantul, mediul și apartenența înainte de acces. Parserele produc un model comun. Serviciile de import, reconciliere și penalități scriu tranzacțional prin Prisma în PostgreSQL. Rapoartele și PDFKit citesc o proiecție comună. Testarea folosește un serviciu PostgreSQL neprivilegiat separat.

```mermaid
flowchart LR
  UI[Browser și portal] --> NEXT[Next.js server]
  NEXT --> AUTH[Better Auth și granturi]
  NEXT --> BANK[Import și reconciliere]
  NEXT --> REPORT[Rapoarte și PDFKit]
  BANK --> ORM[Prisma]
  REPORT --> ORM
  ORM --> PG[(PostgreSQL)]
  TEST[Vitest și Playwright] --> PGT[(p25_test izolat)]
```

## Modelul datelor

Entitățile financiare folosesc chei pe mediu. Atribuirea apartamentului este istorică și protejează datele fostului locatar. Obligația are perioadă, principal și scadență opțională. Tranzacția bancară poate finanța mai multe obligații prin tranșe. Anulările și retururile au date efective separate.

```mermaid
erDiagram
  USER ||--o{ USER_ROLE : are
  USER ||--o| PORTAL_MEMBER_LINK : acceseaza
  MEMBER ||--o{ APARTMENT_ASSIGNMENT : are
  APARTMENT ||--o{ APARTMENT_ASSIGNMENT : gazduieste
  APARTMENT ||--o{ OBLIGATION : genereaza
  BANK_ACCOUNT ||--o{ STATEMENT : include
  STATEMENT ||--o{ TRANSACTION : include
  TRANSACTION ||--o{ RECONCILIATION : finanteaza
  OBLIGATION ||--o{ RECONCILIATION : primeste
  RECONCILIATION ||--o{ ALLOCATION_RELEASE : corecteaza
  TRANSACTION ||--o{ BANK_RETURN : restituie
  OBLIGATION ||--o{ PENALTY_ADJUSTMENT : ajusteaza
```

## Algoritmi

Importul folosește SHA-256 pe document, hash versionat pe tranzacție și ID bancar stabil verificat separat. Amprenta de candidat păstrează multiplicitatea. Suprapunerile folosesc apariții unu-la-unu și verificarea soldurilor. Motorul de reguli acordă 70 puncte pentru un cod explicit sau IBAN unic, 20 pentru nume, 25 pentru sumă exactă și 10 pentru lună explicită. Scorul se plafonează la 100. Conflictele și IBAN-ul comun cer revizuire. Principalul și soldurile se reprezintă în bani întregi. Penalitățile folosesc ziua civilă, grația, plafonul, tranșele efective și rotunjirea finală.

## Permisiuni

| Rol | Citește | Operează | Exportă |
|---|---|---|---|
| Administrator | Finanțe, reconciliere, audit autorizat | Conturi și gestiune conform mediului | Rapoarte generale |
| Casier | Finanțe și reconciliere | Import DEMO și operații de alocare autorizate | Rapoarte generale |
| Cenzor | Finanțe, reconciliere și rapoarte | Parola proprie | Consultare pe ecran |
| Membru | Situația proprie și alerte | Parola proprie | Extras personal |

## Dovezi și limite

Bloc A reproduce 19 apartamente, 57 obligații, 75 tranzacții, 57 alocări și diferență 0,00 lei. Setul de potrivire cu 80 de tranzacții fictive are 64 decizii automate corecte. Statutul real, extrasele de la două bănci, interviul și validarea listei de către administrator lipsesc. Performanța sintetică nu reprezintă performanță pe date reale. Enunțul permite importul listelor de cote. D-023 delimitează produsul de contabilitatea furnizorilor.

Validarea finală dintr-o clonă curată a trecut 73 teste unitare, 48 teste PostgreSQL, Prisma, TypeScript, ESLint, buildul Webpack și patru probe Playwright. Cele două scenarii de browser au fost executate la 1440 și 390 px. Detaliile, corecțiile și limitările sunt în [VALIDARE-FINALA.md](VALIDARE-FINALA.md).

## Contribuția instrumentelor

ChatGPT și Codex au asistat analiza, planificarea, implementarea, revizuirea, verificarea automată, capturile și redactarea documentată în `AI_LOG.md`, commituri și rezultatele testelor. Utilizatorul a furnizat enunțul, a aprobat deciziile și a efectuat doar verificările manuale consemnate la etapele vechi. Borna 9.5 și Etapa 10 folosesc verificări autonome. Nu a fost realizat sau atribuit un interviu unei asociații reale.

## Structura prezentării

1. Problema și scope-ul universitar.
2. Arhitectura și separarea mediilor.
3. Modelul datelor și hash-ul tranzacției.
4. Importul și suprapunerea de extrase.
5. Potrivirea, alocarea și returul.
6. Penalități, notificări și cele patru roluri.
7. Rezultatele testelor, dovezi și limite.
8. Întrebările originale de susținere.

## Referințe interne

- [Enunțul original](ENUNT-P25.md) și [matricea de conformitate](CONFORMITATE.md).
- [Instalarea și scenariul demonstrației](INSTALARE.md), plus [validarea finală](VALIDARE-FINALA.md).
- [Ghidul rolurilor](../demo/STAGE95-ROLES-PORTAL.md), [schema Prisma](../../prisma/schema.prisma) și [jurnalul](../../AI_LOG.md).


## Fișiere de lucru generate

Materialele locale se păstrează în `build/stage10/materiale/`, separat de Git. Acest director conține `Documentatie-P25.docx`, `Documentatie-P25.pdf`, `Prezentare-P25.pptx` și diagramele SVG/PNG. Capturile sintetice produse de Playwright sunt în `build/stage10/capturi/`. Capturile 9.5 sunt păstrate separat în `build/p25-stage95/capturi/`. Sursa editabilă pentru redactare rămâne acest document, împreună cu matricea și ghidul de instalare.

Inventarul verificat cuprinde șapte fișiere academice, șase capturi Playwright Etapa 10 și zece capturi ale celor patru roluri din Etapa 9.5. Hash-urile SHA-256 ale livrabilelor principale sunt:

| Fișier | SHA-256 |
|---|---|
| `Documentatie-P25.docx` | `6c63125f14740d81c889fba6a261b1ac146ed3e8b30b63de071bd95f22896b25` |
| `Documentatie-P25.pdf` | `9f082eb3ea0c1b1a6bf14952d3785a1488564fcb5f987273f3fa63475b16bf16` |
| `Prezentare-P25.pptx` | `212d2decf5cf7fd0ed41c718dfc89f4b54149dda20dbedebbc23363451252c09` |
| `Arhitectura.svg` | `1d3627376259aa854cce055973efa2979c91565281e846926b8ef9400d339047` |
| `Model-ER.svg` | `7321f2576c3507a5a4cd21f0dc123edf66bd8f4106df541f99dee1c18193805c` |
