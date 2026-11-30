# Punct de reluare persistent — Etapa 10

Actualizat: 2026-11-30. Document operațional intern, fără secrete sau credențiale.

## Autoritate și scop aprobate

Etapa 10 este autorizată pornind de la commitul validat `3e9566594a48656751e3a93566eaff61c5879339`. Utilizatorul a aprobat integral raportul final de conformitate și cele patru decizii propuse, apoi a autorizat implementarea A–H fără aprobări tehnice intermediare.

- **A — scop funcțional:** scopul funcțional minimalist este închis pe baza enunțului original. Nu se adaugă registre independente de apartamente sau membri, generatoare complexe de întreținere, module distincte de cotizații, furnizori, facturi furnizori ori contabilitate suplimentară. Enunțul original se păstrează separat, iar matricea de conformitate se actualizează după validarea finală.
- **B — T4:** se implementează hash-ul SHA-256 versionat al tranzacției din mediu, cont, monedă, profil bancar, dată, sumă exactă în bani, referință normalizată și identificator bancar stabil când există. Amprenta veche rămâne pentru candidați și suprapuneri. Identificatorii bancari și contradicțiile se verifică separat. Hash-ul nu devine unic și nu elimină duplicate legitime. Compatibilitatea istorică este obligatorie; se preferă lipsa unei migrări.
- **C — instalare și demonstrație:** se livrează traseu reproductibil din clonă curată, PostgreSQL izolat, Docker Compose, `.env.example`, secrete locale, migrări, fixture-uri, patru roluri și scenarii Bloc A plus bancă/portal, fără backupuri private.
- **D — Playwright și CI:** Playwright acoperă 1440 px și 390 px, patru roluri, fluxuri financiare, acces direct, confidențialitate, revocare și PDF. GitHub Actions folosește PostgreSQL izolat și secrete efemere. Comenzile se validează local, iar workflow-ul nu este declarat trecut înainte de o rulare reală pe GitHub.
- **E — validare autonomă:** se rulează unitare, PostgreSQL, Prisma validate/generate, TypeScript, ESLint, build Webpack, Playwright, lintul registrului și `git diff --check`. Probele obligatorii includ chiriașul, același IBAN pentru apartamente diferite, două luni și jumătate, 0,02% pe zi, FIFO față de ordine inversă și diferențe pe perioade care se compensează. Se verifică cele trei întrebări de susținere și PDF-urile.
- **F — securitate:** se rulează `npm audit` complet și runtime, se analizează aplicabilitatea fără actualizări forțate și se verifică secretele, datele personale, binarele, licențele și istoricul Git publicabil. Rescrierea istoricului, rotația credențialelor ori schimbarea vizibilității necesită aprobare separată.
- **G — materiale:** se actualizează documentația tehnică și se pregătesc sursele pentru documentația academică Word/PDF în română, diagrame, matricea permisiunilor, algoritmi, tehnologii, capturi, rezultate, prezentare, demonstrație și întrebări de susținere. Lipsa datelor reale, statutului și interviului se declară transparent.
- **H — raportare:** sunt permise commituri locale tematice după verificare. Raportul unic final trebuie să acopere T4, schema, conformitatea, instalarea, toate testele, Playwright/CI, securitatea, commiturile, Git, materialele, limitele și deciziile rămase.

## Restricții obligatorii

- Nu se modifică bazele `p25_demo_stage5` și `p25_demo`.
- Nu se șterg backupuri sau copii izolate.
- Nu se introduc conturi demonstrative și nu se activează penalități în baza principală.
- Nu se efectuează push, tag, release, deploy sau rescriere de istoric.
- Nu se cere utilizatorului nicio verificare manuală, autentificare, completare de formular, captură ori confirmare vizuală.
- Operațiile care implică date sintetice folosesc exclusiv `p25_test`, scheme noi și medii izolate fail-closed.
- Nu se pretind drept trecute verificări neexecutate. GitHub Actions rămâne neverificat pe GitHub până la publicarea aprobată.

## Progres confirmat

1. Commit local `afe04c1` — `fix: implement P25 versioned transaction hashing and regressions`.
   - Hash T4 v2 fără migrare, păstrând amprenta v1 și verificarea separată a ID-ului stabil.
   - Teste pentru determinism, reimport, ID-uri distincte/incompatibile/absente, duplicate legitime, conturi și medii, concurență, rollback, Twist și penalități.
   - La momentul commitului: 73 teste unitare și 48 teste PostgreSQL trecute.
2. Commit local `4e2600ed9e704b222dbb87604ab9143cd52e9339` — `test: add isolated P25 demo, Playwright and CI`.
   - Playwright 1.65.1, proiecte desktop și mobil, fixture demonstrativ izolat, profilurile Bloc A și bancă/portal, workflow GitHub Actions.
   - O rulare locală anterioară Playwright a trecut 4/4; workflow-ul GitHub nu a fost rulat pe GitHub.
3. Audit executat: 12 constatări npm totale, dintre care 5 high și 7 moderate, zero critical; `--omit=dev` raportează 5 high. Analiza existentă indică lanțuri de tooling/driver nefolosit și nu justifică actualizări majore forțate. Rezultatele trebuie consemnate final.
4. Verificarea istoriei și fișierelor nu a identificat secrete reale sau date reale, dar metadatele Git conțin o adresă de autor nenoreply. Decizia de publicare/istoric rămâne separată.
5. Materialele ignorate din `build/stage10/` sunt pregătite: documentație DOCX/PDF, prezentare PPTX, arhitectură și ER în SVG/PNG, șase capturi Etapa 10 și cele zece capturi Etapa 9.5 păstrate. Au fost verificate structural și vizual în limitele instrumentelor disponibile.
6. Documentația urmărită este pregătită în `docs/predare/`, inclusiv enunțul original, conformitatea, instalarea, materialele și securitatea. D-023 și delimitarea scopului sunt în lucru în registre și documentația principală.

## Starea întreruptă și corecții necomise

- Worktree-ul păstrează documentația Etapei 10 și trei corecții tehnice necomise.
- `compose.yaml` verifică prin `psql` existența reală a bazei/rolului de test; `pg_isready` putea raporta disponibilitate înainte ca inițializarea `p25_test` să fie validă.
- `src/lib/imports/bank/store.ts` fixează `search_path` tranzacțional la schema izolată înainte de blocarea SQL a contului. Într-un cluster complet nou, SQL-ul brut căuta anterior în `public`, deși Prisma folosea schema de test.
- `tests/e2e/stage10.spec.mjs` folosește caracteristicile corecte ale proiectului browser și adaugă verificarea pozitivă a PDF-ului personal REAL.
- Validarea completă într-o clonă curată a fost întreruptă în timpul Playwright, după ce 73 unitare, 48 PostgreSQL, Prisma validate/generate, TypeScript, ESLint și build Webpack trecuseră într-un cluster PostgreSQL complet nou.

## Stare după reluare

Clona curată și volumul PostgreSQL nou au trecut instalarea, 11 migrări, 73 teste unitare, 48 PostgreSQL, Prisma, TypeScript, ESLint, build Webpack, 4 probe Playwright, registrul și `git diff --check` pentru `c77692bacdf0597ca006ddb4ab6c715ad6e732fc`. Containerul final este oprit, volumul este păstrat, iar serviciul obișnuit `p25_test` a fost restaurat sănătos. Documentația finală și jurnalul au fost actualizate.

Rămân numai verificările finale ale diff-ului documentar, commitul local de documentație și raportul către utilizator. Înainte de publicare sunt necesare deciziile separate privind licența proiectului, metadatele de autor/istoricul, vizibilitatea repository-ului și aprobarea push-ului.
