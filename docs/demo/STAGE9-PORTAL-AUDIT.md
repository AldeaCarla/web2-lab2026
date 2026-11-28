# Etapa 9 — Portal membru și audit

## Verificări automate

Rulează `npm run db:migrate:test` și `npm run test:db`. Ambele verifică mai întâi identitatea bazei și a rolului neprivilegiat `p25_test` pe portul 5433. Testele folosesc fixture-uri cu domeniul logic REAL și conturi temporare în această instanță izolată. Suitele își curăță rândurile proprii. Verifică și `npm test -- tests/unit`, `npm run db:validate`, `npm run typecheck`, `npm run lint` și `npm run build`.

## Verificare manuală în instanța de test

1. Aplică migrarea numai cu `npm run db:migrate:test`. Pentru interfață, pornește o instanță separată pe portul 3019 cu conexiunea preluată din preflight. Comanda următoare folosește Better Auth local cu un secret de test generat în memorie. Secretul se regenerează la fiecare pornire. Autentifică-te din nou după repornire.

   ```bash
   node -r dotenv/config --input-type=module <<'JS'
   import { randomBytes } from "node:crypto";
   import { spawn } from "node:child_process";
   import { createVerifiedTestPool } from "./tests/db/test-database.mjs";

   const { connectionString, pool } = await createVerifiedTestPool();
   await pool.end();
   const child = spawn(process.execPath, [
     "node_modules/next/dist/bin/next", "dev",
     "--hostname", "127.0.0.1", "--port", "3019",
   ], {
     stdio: "inherit",
     env: {
       ...process.env,
       DATABASE_URL: connectionString,
       BETTER_AUTH_URL: "http://127.0.0.1:3019",
       BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
     },
   });
   child.on("exit", (code) => { process.exitCode = code ?? 1; });
   JS
   ```

2. Folosește un administrator dedicat bazei `p25_test`. Dacă nu există, inițializează-l în instanța de test prin fluxul de bootstrap din [ghidul Etapei 5](STAGE5-IMPORT.md), cu un token temporar în mediul procesului și cererea trimisă către `http://127.0.0.1:3019`. Pentru o probă minimă, comanda de mai jos creează un apartament sintetic și o obligație pentru luna trecută, exclusiv după preflight-ul bazei de test.

   ```bash
   node -r dotenv/config --input-type=module <<'JS'
   import { randomUUID } from "node:crypto";
   import { createVerifiedTestPool } from "./tests/db/test-database.mjs";

   const { pool } = await createVerifiedTestPool();
   const id = randomUUID();
   const label = "Portal test " + id.slice(0, 8);
   try {
     const { rows } = await pool.query(`
       WITH apartment AS (
         INSERT INTO "Apartment" (id, environment, label)
         VALUES ($1, 'REAL', $2) RETURNING id
       )
       INSERT INTO "Obligation" (id, environment, "apartmentId", "periodStart", "periodEnd", "amountMinor")
       SELECT $3, 'REAL', id, (date_trunc('month', now() AT TIME ZONE 'UTC') - interval '1 month')::date,
         (date_trunc('month', now() AT TIME ZONE 'UTC') - interval '1 day')::date, 12345
       FROM apartment RETURNING "periodStart"::text AS start
     `, [id, label, randomUUID()]);
     console.log(label, rows[0].start);
   } finally { await pool.end(); }
   JS
   ```

3. Din dashboard, invită două conturi de membru de test. Cu primul cont, autentifică-te într-o sesiune separată și verifică mesajul de acces indisponibil la **Portalul meu**, înainte de asociere.
4. În sesiunea administratorului, la **Acces la portal · REAL**, alege contul verificat, membrul sau opțiunea de creare, apartamentul și prima zi a atribuirii. Pentru a testa obligația deja pregătită, prima zi trebuie să fie la începutul lunii respective sau mai devreme. Ca membru, reîncarcă portalul și verifică apartamentul, obligația, sumele și penalitățile necalculate. Istoricul arată data, suma și luna obligației pentru alocările din interval. Totalul achitat include alocările confirmate pentru obligațiile afișate, inclusiv alocările pe care filtrul temporal al istoricului le exclude.
5. Asociază al doilea membru aceluiași apartament de la o dată ulterioară din mijlocul unei luni și bifează încheierea atribuirii precedente. Verifică ascunderea lunii de tranziție și blocarea accesului vechi la expirare. Pentru verificarea datei de expirare fără a aștepta, folosește o dată din trecut și ține cont că portalul verifică ziua curentă în UTC. Revocă legătura și verifică accesul închis și după reautentificare. Schimbarea rolului din membru și înapoi cere reconfirmarea legăturii.
6. Deschide **Jurnal de audit** la `/audit`. Verifică ordinea, filtrul și domeniul evenimentelor. Evenimentele DEMO cer administrator DEMO, iar REAL, Global și Istoric cer administrator REAL. Cu un cont de membru sau de casier, pagina returnează 404.

## Limite

Atribuirile portalului folosesc intervale `[validFrom, validTo)`. Fluxul administratorului serializează schimbările și respinge suprapunerile. Dacă există deja intervale ambigue în baza de date, portalul blochează afișarea datelor financiare. Schema păstrează înregistrările istorice și protejează cheile pe mediu. Q-013, Q-017 și regulile reale de penalizare rămân deschise pentru deciziile de contabilitate sau relațiile extinse. Q-011 privind retenția rămâne deschisă. Portalul oferă consultare, iar modulul complet de cheltuieli, funcțiile amânate în Etapa 7 și livrarea din Etapa 10 rămân în plan.
