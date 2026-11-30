# Import didactic P25

Scenariul DEMO acoperă Blocul A, apartamentele 1–19 și lunile ianuarie–martie 2026. Decizia D-012 stabilește formatele și rolurile permise. Documentele sunt în [fixtures/demo-stage5](../../fixtures/demo-stage5/).

| Director | Documente | Date salvate la confirmare |
|---|---|---|
| `intretinere/` | 3 liste Excel | 19 obligații pe lună din coloana `Total (lei)` |
| `extrase-asociatie/` | 3 extrase PDF | 25 de tranzacții pe lună, cu debit negativ și credit pozitiv |
| `extrase-locatari/` | 6 extrase PDF pentru apartamentele 1 și 19 | PDF-ul justificativ, perioada și apartamentul |

Aplicația citește valorile de formulă salvate în Excel, verifică totalul blocului la ban și folosește textul extractibil din PDF. Rulajele se verifică față de rândurile extrasului, iar soldul final trebuie să coincidă cu soldul inițial plus creditele minus debitele. Extrasele folosesc identificatori de cont simulați. Confirmarea unui justificativ salvează documentul într-o singură tranzacție și creează zero mișcări bancare. Nu este nevoie de o anumită ordine între tipurile de documente.

## Pornire locală

Folosește Node.js din `.nvmrc`, dependențele din lockfile și configurarea locală `.env` descrisă în [README](../../README.md). Dacă baza `p25_demo_stage5` lipsește, creeaz-o o singură dată în serviciul local existent.

```bash
docker compose up -d --wait postgres
docker compose exec -T postgres sh -c 'createdb -U "$POSTGRES_USER" p25_demo_stage5'
```

Din rădăcina repository-ului, schimbă numele bazei numai pentru terminalul curent. Comenzile moștenesc conexiunea fără a scrie parola sau a schimba `.env`.

```bash
export DATABASE_URL="$(node -r dotenv/config -e 'const url = new URL(process.env.DATABASE_URL); if (!["localhost","127.0.0.1"].includes(url.hostname) || url.port !== "5432") process.exit(1); url.pathname = "/p25_demo_stage5"; process.stdout.write(url.href)')"
npm run db:generate
npm run db:migrate:deploy
npm run db:seed:demo-stage5
```

Verifică în ieșirea Prisma că destinația este `p25_demo_stage5`. Seed-ul dedicat pregătește doar apartamentele și contul asociației. Baza anterioară rămâne disponibilă în configurația originală.

### Primul administrator al bazei noi

Dacă baza are deja contul tău, pornește aplicația cu `npm run dev`. La prima pornire, generează în memorie un token de bootstrap și pornește aplicația cu tokenul în mediul procesului. Rulează comenzile de mai jos în același terminal configurat pentru `p25_demo_stage5`.

```bash
export P25_BOOTSTRAP_TOKEN="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
npm run dev &
```

După ce aplicația răspunde la adresa din `BETTER_AUTH_URL` (implicit `http://localhost:3000`), introdu datele unui cont demonstrativ. Parola se citește fără afișare. Serverul acceptă bootstrap-ul o singură dată.

```bash
read -rp 'E-mail DEMO: ' P25_ADMIN_EMAIL
read -rp 'Nume DEMO: ' P25_ADMIN_NAME
read -rsp 'Parolă DEMO (minimum 8 caractere): ' P25_ADMIN_PASSWORD
printf '\n'
P25_ADMIN_EMAIL="$P25_ADMIN_EMAIL" P25_ADMIN_NAME="$P25_ADMIN_NAME" P25_ADMIN_PASSWORD="$P25_ADMIN_PASSWORD" \
  node -r dotenv/config --input-type=module - <<'JS'
const { BETTER_AUTH_URL, P25_BOOTSTRAP_TOKEN, P25_ADMIN_EMAIL, P25_ADMIN_NAME, P25_ADMIN_PASSWORD } = process.env;
const response = await fetch(new URL("/api/auth/bootstrap", BETTER_AUTH_URL ?? "http://localhost:3000"), {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: P25_BOOTSTRAP_TOKEN, email: P25_ADMIN_EMAIL, name: P25_ADMIN_NAME, password: P25_ADMIN_PASSWORD, environments: ["DEMO", "REAL"] }),
});
console.log(response.ok ? "Administrator creat." : "Bootstrap respins.");
process.exitCode = response.ok ? 0 : 1;
JS
unset P25_ADMIN_EMAIL P25_ADMIN_NAME P25_ADMIN_PASSWORD P25_BOOTSTRAP_TOKEN
```

După bootstrap, oprește procesul de dezvoltare pornit în fundal și pornește-l din nou cu `npm run dev`.

## Probă manuală

1. Autentifică-te ca administrator sau casier DEMO și deschide **Import documente** din dashboard.
2. Alege un fișier, apasă **Previzualizează și validează**, verifică rândurile și apasă **Confirmă importul**. Repetă pentru cele 12 fișiere.
3. Reîncarcă un document deja confirmat. Previzualizarea trebuie să afișeze mesajul de duplicat. Încearcă și un fișier incompatibil și verifică mesajul de validare.
4. Întoarce-te la dashboard. Trebuie să vezi **19 apartamente, 57 obligații, 3 extrase, 75 tranzacții și 6 justificative**, cu **28.113,90 RON** încasări și **4.970,00 RON** ultimul sold final.

Testele unitare citesc documentele originale și verifică sumele și erorile de validare. Testele DB se rulează prin `npm run db:migrate:test` și `npm run test:db`, cu preflight pe serviciul separat `p25_test`.
