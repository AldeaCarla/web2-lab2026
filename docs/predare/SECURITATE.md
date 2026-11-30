# Verificarea înainte de publicare

`npm audit --json` a raportat 12 intrări de pachete, dintre care 5 high și 7 moderate. `npm audit --omit=dev --json` a raportat 5 intrări high. Niciun audit nu a raportat intrări critical. Intrările agregă cinci advisories distincte. Analiza lor este descrisă și în [auditul istoric](../security/DEPENDENCY-AUDIT-2026-11-26.md).

- `deepmerge-ts` și `effect` intră prin tooling-ul de configurare Prisma. Nu am identificat o cale în aplicație care să le furnizeze input din cereri.
- `mysql2` apare tranzitiv. Aplicația configurează exclusiv adaptorul PostgreSQL. Avertismentele nu sunt tratate ca remediate.
- `minimatch` afectat apare în lanțul ESLint. Nu am identificat prelucrarea de globuri furnizate de utilizator pe această cale.
- Nu s-au aplicat upgrade-uri majore, `npm audit fix --force` sau suprascrieri de dependențe. Ieșirile JSON rămân local în `build/stage10/`. Avertismentele de peer dependencies ESLint și deprecierea `pg` pentru interogări suprapuse rămân documentate.

## Istoric, date și licențe

Am scanat obiectele text din istoricul Git local disponibil pentru tipare de chei private, tokenuri, parole în URL și atribuiri de secrete. Rezultatele candidate găsite în documentație și suite sunt valori demonstrative, placeholder-e sau fixture-uri izolate. Raportul nu reproduce valorile. Istoricul conține o adresă de autor/committer care nu este de tip noreply. Publicarea acestui istoric cere confirmarea expunerii acelei metadate sau o decizie separată de tratare. Istoricul nu a fost rescris.

Fixture-urile binare au fost deschise și verificate structural. Cele nouă PDF-uri fixe au zero adnotări. Trei fișiere au autor generic în metadate. Dintre cele 12 fișiere cu extensia XLSX, un fixture este intenționat invalid. Cele 11 arhive valide nu au `docProps` sau legături externe. Conținutul este cel declarat fictiv în scenariile proiectului. Această verificare nu autentifică proveniența unor extrase bancare reale. Secretele locale, dumpurile, baza de test și capturile generate rămân în afara Git.

Fonturile Inter și Noto Sans includ textele SIL Open Font License în repository. Repository-ul nu are o licență proprie explicită. Alegerea accesului la repository și, dacă este cazul, a licenței pentru distribuirea codului sursă rămâne de confirmat înainte de publicare. Nu a fost adăugată sau presupusă o licență pentru codul proiectului.

Workflow-ul GitHub Actions este configurat cu PostgreSQL izolat și secrete efemere, dar nu a fost rulat încă pe GitHub. Nu se atribuie statut „passed” workflow-ului înainte de push și execuția reală. Înainte de publicare sunt necesare decizii explicite privind licența codului, vizibilitatea repository-ului, expunerea metadatei de autor din istoric și autorizarea push-ului. Nicio rescriere de istoric și nicio rotație de credențiale nu au fost efectuate.
