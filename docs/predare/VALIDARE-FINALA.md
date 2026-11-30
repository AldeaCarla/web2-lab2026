# Validarea finală locală — Etapa 10

Data: 30 noiembrie 2026. Validarea funcțională folosește exclusiv date fictive și serviciul izolat `p25_test`. Bazele `p25_demo_stage5` și `p25_demo` nu au fost modificate în Etapa 10.

## Rezultat

Commitul de cod validat în clona curată este `c77692bacdf0597ca006ddb4ab6c715ad6e732fc`. Instalarea a pornit fără `.env`, `node_modules` sau `.next`, a folosit `npm ci`, un secret efemer și un volum PostgreSQL nou. Toate cele 11 migrări au fost aplicate de la zero într-o schemă nouă.

| Verificare | Rezultat real |
|---|---|
| `npm ci` | trecut; 564 pachete instalate conform lockfile; avertismentele peer ESLint sunt documentate |
| `prisma validate` / `prisma generate` | trecut; Prisma Client 7.10.0 generat |
| Vitest unitare | 15 fișiere, 73 teste trecute |
| Vitest PostgreSQL | 11 fișiere, 48 teste trecute într-o schemă nouă |
| TypeScript | trecut, fără erori |
| ESLint | trecut, fără erori |
| Next.js Webpack | trecut; 19 pagini statice/dinamice generate |
| Playwright desktop | 2/2 scenarii trecute la 1440 × 1020 |
| Playwright mobil | 2/2 scenarii trecute la 390 × 844, touch mobil activ |
| Registrul agenților | `ledger ok` |
| `git diff --check` în clonă | trecut; clona a rămas curată |

Logul local complet este `build/stage10/validare-finala-clona-curata.log`. Containerul final a fost oprit fără ștergerea volumului `p25-stage10-final-20261130a_p25_test_postgres_data`, iar serviciul obișnuit `p25-postgres-test-1` a fost restaurat sănătos pe portul 5433.

## Acoperire verificată

- Cele 12 importuri Bloc A, respingerea reimportului, 57 de reconcilieri și cele trei PDF-uri generale.
- Import CSV și XLSX, suprapunere rezolvată explicit, duplicate legitime, ID bancar contradictoriu, confirmare concurentă și rollback.
- Plata fictivă de 350 lei cu referință goală, alocările 200 + 150 lei, avansul intermediar, obligația rămasă și returul de 80 lei.
- Chiriașul cu nume diferit, același IBAN pentru apartamente diferite, plata pe două luni și jumătate, 0,02% pe zi și FIFO față de ordinea inversă.
- Raportul care rămâne neconfirmat când diferențe locale se compensează numai în total.
- Administrator, casier, cenzor și membru; cereri directe, operații server, separare DEMO/REAL, portaluri și PDF personal.
- Revocare după expirarea atribuirii, dezactivare, eliminarea grantului, schimbarea rolului și revocarea legăturii.
- PDF-uri cu sume, semne, diacritice, numerotare, marcaj DEMO și excluderea datelor altui membru. PDF-ul personal REAL nu primește marcaj DEMO.

## Probleme găsite și corectate

1. Healthcheck-ul `pg_isready` putea declara containerul pregătit înainte ca rolul și baza `p25_test` să existe. Healthcheck-ul execută acum un `SELECT 1` autentificat.
2. Blocarea SQL brută a contului bancar urma `search_path=public` într-un cluster nou, în timp ce Prisma califica schema izolată. Tranzacția fixează acum local `search_path` la schema din `DATABASE_URL` înaintea blocării.
3. Prima probă Playwright desktop a expirat după cinci secunde în timp ce reconcilierea încă rula. Testul așteaptă finalizarea butonului, cu limită de 20 de secunde, și verifică mesajul exact. Proba vizată și apoi toate cele patru scenarii au trecut.
4. Prima încercare de clonă finală s-a oprit la `npm ci` din cauza limitei tmpfs, înainte de pornirea bazei. Copia și binarele existente au fost mutate, nu șterse, în arhiva ignorată `build/stage10/arhiva/`, apoi validarea a fost reluată cu succes.

## Securitate și limitări

`npm audit` raportează 12 constatări, 5 high și 7 moderate, zero critical. Varianta `--omit=dev` raportează 5 high. Aplicabilitatea și decizia de a nu forța actualizări majore sunt în [SECURITATE.md](SECURITATE.md).

GitHub Actions este configurat, însă nu a fost rulat pe GitHub deoarece push-ul nu este încă autorizat. Comenzile echivalente ale workflow-ului au trecut local. Instalarea locală Chromium cu `--with-deps` nu a fost executată deoarece necesită privilegii de sistem; browserul Playwright instalat și bibliotecile locale disponibile au rulat efectiv toate cele patru probe.

Nu există validare pe extrase reale, două bănci reale, statut sau interviu. Nu s-a comparat lista generată cu lista unui administrator real și nu există derogare confirmată de profesor. Aceste limite nu sunt prezentate ca teste trecute.
