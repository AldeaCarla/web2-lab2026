# Etapa 9 — Portal membru și audit

## Verificări automate

Rulează `npm run db:migrate:test` și `npm run test:db`. Ambele verifică mai întâi identitatea bazei și a rolului neprivilegiat `p25_test` pe portul 5433. Testele folosesc fixture-uri cu domeniul logic REAL și conturi temporare în această instanță izolată. Suitele își curăță rândurile proprii. Verifică și `npm test -- tests/unit`, `npm run db:validate`, `npm run typecheck`, `npm run lint` și `npm run build`.

## Verificare în browser

Probele de portal și audit sunt automate în mediul izolat. Scenariile, granturile explicite și capturile actuale sunt în [ghidul Etapei 9.5](STAGE95-ROLES-PORTAL.md).

## Limite

Atribuirile portalului folosesc intervale `[validFrom, validTo)`. Fluxul administratorului serializează schimbările și respinge suprapunerile. Dacă există deja intervale ambigue în baza de date, portalul blochează afișarea datelor financiare. Schema păstrează înregistrările istorice și protejează cheile pe mediu. Q-013, Q-017 și regulile reale de penalizare rămân deschise pentru deciziile de contabilitate sau relațiile extinse. Q-011 privind retenția rămâne deschisă. Portalul oferă consultare, iar modulul complet de cheltuieli, funcțiile amânate în Etapa 7 și livrarea din Etapa 10 rămân în plan.
