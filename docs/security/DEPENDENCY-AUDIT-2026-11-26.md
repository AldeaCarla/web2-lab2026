# Audit npm al dependențelor — 2026-11-26

## Rezumat

Comanda `npm audit --json`, rulată la 2026-11-26, a raportat 12 intrări de pachete afectate: 5 `high` și 7 `moderate`, fără intrări `critical`. Acestea nu reprezintă 12 cauze independente: unele pachete Prisma și ESLint propagă vulnerabilități ale dependențelor tranzitive. Auditul a identificat cinci advisories distincte: două pentru MySQL2, câte unul pentru deepmerge-ts, Effect și minimatch.

Versiunile de mai jos sunt cele instalate în lockfile la data auditului. Pachetele directe Prisma sunt folosite ca unelte/dependențe de dezvoltare; aplicația rulează cu Prisma Client și adaptorul PostgreSQL. Arborele include MySQL2 tranzitiv, dar configurația P25 folosește PostgreSQL, nu conexiuni MySQL.

## Intrările din raportul npm

| Intrare raportată | Versiune instalată | Severitate npm | Vulnerabilitatea de bază și riscul |
|---|---:|---|---|
| `@prisma/config` | 7.10.0 | High | Depinde de `deepmerge-ts` și `effect` afectate; agregă riscurile descrise mai jos în fluxul de configurare Prisma. |
| `deepmerge-ts` | 7.1.5 | High | Obiecte JavaScript ciclice furnizate către funcțiile de merge pot produce recursie nelimitată și epuizarea stivei. [GHSA-ggr8-5vv4-36mx](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) |
| `effect` | 3.20.0 | High | Anumite `Schema.TemplateLiteral` cu mai multe segmente de tip șir pot provoca ReDoS când primesc input construit malițios. [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) |
| `mysql2` | 3.15.3 | High | Un server MySQL malițios sau un atacator intermediar poate provoca downgrade la `mysql_clear_password`, cu expunerea parolei în clar. [GHSA-3f6p-5ww8-9rcr](https://github.com/advisories/GHSA-3f6p-5ww8-9rcr) |
| `prisma` | 7.10.0 | High | Intrare agregată: propagă riscurile `@prisma/config` și `mysql2`; nu este o a șasea cauză independentă. |
| `@typescript-eslint/eslint-plugin` | 8.72.2 | Moderate | Dependența de procesare a globurilor folosește minimatch afectat; risc de consum excesiv CPU/memorie pentru pattern-uri malițioase. |
| `@typescript-eslint/parser` | 8.72.2 | Moderate | Propagă vulnerabilitatea minimatch prin `typescript-estree`; aceeași cauză, nu advisory distinct. |
| `@typescript-eslint/type-utils` | 8.72.2 | Moderate | Propagă vulnerabilitatea minimatch prin pachetele `typescript-eslint`; aceeași cauză. |
| `@typescript-eslint/typescript-estree` | 8.72.2 | Moderate | Folosește minimatch 10.2.6 afectat de amplificarea pattern-urilor glob. |
| `@typescript-eslint/utils` | 8.72.2 | Moderate | Propagă vulnerabilitatea minimatch prin `typescript-estree`; aceeași cauză. |
| `minimatch` | 10.2.6 | Moderate | Pattern-urile glob atent construite pot amplifica procesarea și consuma CPU/memorie. În arbore apare sub `typescript-estree`; nu este versiunea minimatch folosită de aplicație la runtime. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) |
| `typescript-eslint` | 8.72.2 | Moderate | Pachet agregat care propagă același advisory minimatch prin componentele sale. |

MySQL2 are și un advisory moderat suplimentar: decomprimarea unui pachet MySQL comprimat poate consuma memorie fără o limită suficientă, în condiții care presupun `compress: true` și un server compromis/malițios. [GHSA-rgwj-5xj2-c3m3](https://github.com/advisories/GHSA-rgwj-5xj2-c3m3). Raportul npm grupează pachetul `mysql2` la severitatea sa maximă (`high`), de aceea acest advisory nu apare ca o intrare separată în totalul de 12.

## Aplicabilitate în P25

- `deepmerge-ts` și `effect` sunt în lanțul `prisma` → `@prisma/config`; acestea țin de configurarea și uneltele Prisma. Codul P25 nu folosește API-urile vulnerabile pentru inputul cererilor utilizatorilor.
- `mysql2` este instalat tranzitiv prin dependențele pachetelor, însă P25 configurează `PrismaPg` și `provider: "postgresql"`. Nu este configurată o conexiune MySQL, autentificare MySQL sau compresie MySQL; scenariile advisory nu sunt activate de configurația curentă.
- `minimatch` afectat este sub `@typescript-eslint/typescript-estree`, în tooling-ul de lint/dezvoltare. Riscul ar presupune prelucrarea unor globuri malițioase prin această cale.

Aceste observații descriu configurația curentă și nu elimină vulnerabilitățile din arborele de dependențe. Reauditează înaintea unei publicări sau după modificarea dependențelor.

## Remedieri

Nu s-a rulat `npm audit fix`, nu s-au actualizat dependențele și nu s-au schimbat manifestul sau lockfile-ul ca parte a acestei documentări. Raportul npm indica opțiuni de remediere disponibile, inclusiv o versiune Prisma non-major; acestea nu au fost aplicate.

## Verificare Etapa 8

Auditul după adăugarea `pdfkit@0.21.0` și `@types/pdfkit@0.17.7` a raportat aceleași 12 intrări și aceleași cinci advisories ca mai sus, fără intrări pentru PDFKit, tipurile sale sau dependențele nou introduse. PDFKit rulează pe server și încorporează fontul Noto Sans din repository. Instalarea npm a afișat incompatibilitățile existente dintre versiunile declarate de pluginurile ESLint din `eslint-config-next` și ESLint 10. Auditul nu a aplicat remedieri automate.

Auditul cu `npm audit --omit=dev --json` a raportat cinci intrări `high` pe ramura Prisma, inclusiv dependențele tranzitive descrise mai sus.
