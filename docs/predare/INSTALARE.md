# Instalare reproductibilă și demonstrație

Necesare: Git, Node.js **24.22.3** din `.nvmrc`, npm **11.19.1**, Docker cu Compose, Python 3 pentru lintul registrului și Chromium pentru Playwright. PostgreSQL este **18.7**, Next.js **16.4.6**, React **19.3.0**, Prisma **7.10.0**, TypeScript **5.9.3**, Tailwind **4.3.3**, Vitest **5.1.1**, Playwright **1.65.1**, PDFKit **0.21.0**, Better Auth **1.7.28**, adaptorul Prisma PostgreSQL **7.10.0**, pg **8.23.1**, PDF.js **6.5.438** și ESLint **10.15.0**. Versiunile tranzitive se instalează conform `package-lock.json`.

În clona curată, folosește exclusiv serviciul de test. Scriptul `docker/postgres-test/init-test-db.sh` trebuie să fie lizibil și executabil pentru utilizatorul PostgreSQL din container. Pentru o clonă cu umask restrictiv, rulează `chmod 755 docker/postgres-test/init-test-db.sh` înainte de inițializarea unui volum nou. Portul 5433 trebuie să fie liber pe o mașină nouă. Comenzile păstrează credențialele în mediul procesului.

```bash
npm ci
export POSTGRES_PASSWORD="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))')"
export BETTER_AUTH_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
export DATABASE_URL="postgresql://p25_test:${POSTGRES_PASSWORD}@127.0.0.1:5433/p25_test?schema=public"
export P25_TEST_DATABASE_URL="$DATABASE_URL"
docker compose -p p25-predare --profile test up -d --wait postgres-test
npm run db:validate
npm run db:generate
npm test -- tests/unit
npm run test:db -- --fresh-schema
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
python3 docs/agents/tools/ledger-lint.py
git diff --check
```

Pe un Linux nou cu biblioteci Chromium absente, instalarea administrată se poate face cu `npx playwright install --with-deps chromium`. `.env.example` enumeră variabilele pentru configurarea persistentă. Nu reutiliza secretele sau backupurile unei alte instalații. Pentru o a doua sesiune cu același volum se refolosesc credențialele locale ale acelei sesiuni de demonstrație.

## Demonstrație ghidată

În același terminal și după build:

```bash
read -rsp 'Parolă locală pentru conturile fictive (minimum 12 caractere): ' P25_DEMO_PASSWORD
printf '\n'
export P25_DEMO_PASSWORD
npm run demo -- bloc-a
# Sau, după oprirea aplicației demonstrative:
npm run demo -- banca-portal
unset P25_DEMO_PASSWORD
```

Launcherul pornește exclusiv pe `http://127.0.0.1:3095`, creează de fiecare dată o schemă nouă în `p25_test` și afișează adresele de autentificare. Conturile sunt fictive. Vitest și Playwright își generează credențialele autonom. Scenariile nu solicită backupuri private.

- **Bloc A.** Administratorul importă cele 3 liste XLSX, 3 extrase PDF și 6 justificative din `fixtures/demo-stage5/`. Rulează reconcilierea automată. Raportul trebuie să aibă 57 alocări, 75 tranzacții, încasări 28.113,90 lei, ieșiri 28.143,90 lei, sold final 4.970,00 lei și diferență zero. Acest scenariu păstrează indicatorii fără obligațiile suplimentare ale portalului.
- **Bancă și portal.** Casierul importă `2026-01.csv` și `2026-01.xlsx` din `fixtures/demo-stage92/`. Reimportul identic este refuzat. La `suprapunere.csv` confirmă cele două apariții comune și verifică soldul extins. Importează apoi `fixtures/demo-stage10/banca-flux.csv`. Reconcilierea automată găsește A10. Pentru încasarea de 350 lei a chiriașului fictiv, verifică manual A11, alocă 200 lei în ianuarie, apoi 150 lei în februarie. Disponibilul intermediar este 150 lei, iar la final rămân 30 lei principal. Asociază debitul de 80 lei cu transferul greșit. În Finanțe vezi politica fictivă de 0,02% și efectul asupra obligațiilor. Descarcă raportul și extrasul membrului. Cenzorul vede rapoartele în ecran. În portalul membrului există avans, plată și notificări. Un PDF personal expune numai obligațiile apartamentului autorizat.
- **Susținere.** Prezintă mai întâi formula soldului și suprapunerea, apoi alocarea, returul și accesul la portal. Folosește capturile din rulările izolate dacă demonstrația live nu poate fi pornită.

Oprirea serviciului Compose fără ștergerea datelor folosește `docker compose -p p25-predare --profile test stop postgres-test`. Publicarea pe GitHub rămâne separată de rularea locală. Workflow-ul nu accesează bazele principale.
