# Design P25 — propunere

**Stare:** tokens rămân o propunere de sistem vizual. Ecranul și mock-ul **DS-001** au fost aprobate de utilizator la 2026-11-19, după revizuire vizuală în browser pe desktop și mobil. Aprobarea se referă la designul ecranului existent; mock-ul nu trebuie modificat fără o nouă revizuire.

## Direcție vizuală

Interfață modernă, sobră și clară, cu densitate moderată, contrast bun și stări explicite. Accentele financiare sunt rezervate pentru sume și alerte. Mediul activ trebuie să fie vizibil permanent; în DEMO, eticheta folosește textul `DEMO · DATE FICTIVE`. Stilul nu presupune brandul sau identitatea vizuală a unei asociații reale.

## Design tokens — propunere

| Token | Valoare propusă | Utilizare |
|---|---|---|
| `color.canvas` | `#F4F7FB` | Fundal general |
| `color.surface` | `#FFFFFF` | Carduri și panouri |
| `color.text` | `#172033` | Text principal |
| `color.muted` | `#5B6678` | Text secundar |
| `color.border` | `#DCE3EC` | Delimitări |
| `color.primary` | `#2457A7` | Acțiuni și navigare |
| `color.success` | `#166534` | Confirmări |
| `color.warning` | `#92400E` | Atenționări și starea DEMO |
| `color.error` | `#B42318` | Erori și blocaje |
| `font.body` | `Inter, Arial, sans-serif` | Text UI; Inter doar dacă este disponibilă legal și local |
| `radius.card` | `16px` | Carduri |
| `radius.control` | `10px` | Câmpuri și butoane |
| `space.base` | `4px` | Grilă de spațiere; multiplii se folosesc în layout |
| `shadow.card` | `0 1px 3px rgb(23 32 51 / 8%)` | Elevare discretă |

Dimensiuni de citire și interacțiune propuse: text de bază de 16px, etichete de cel puțin 13–14px și controale cu înălțime minimă de 48px. Aceste valori sunt aplicate în mock pentru a îmbunătăți lizibilitatea și folosirea pe telefon.

## DS-001 — dashboard administrator

[Mock HTML](mocks/dashboard-admin-draft.html) ilustrează câte o versiune desktop și mobil pentru fiecare stare. Conținutul propus include:

- cont bancar și perioadă selectate, cu identificator mascat;
- sold inițial, încasări, cheltuieli, sold final și diferență de reconciliere;
- numărul tranzacțiilor potrivite și al celor care așteaptă verificare;
- ultimele importuri, inclusiv marcarea duplicatelor;
- apartamentele cu restanțe și plăți parțiale;
- marcajul vizibil al mediului DEMO.

Valorile din mock sunt placeholders, nu date bancare. Diferența de reconciliere trebuie explicată împreună cu ecuația `sold inițial + încasări − cheltuieli = sold final`; ținta ilustrată pentru o reconciliere închisă este diferență zero.

### Stări

- **Loading:** schelete vizuale pentru indicatori și panouri, cu mesaj că se încarcă datele contului/perioadei.
- **Empty:** explică lipsa datelor, lasă indicatorii fără valori și oferă acțiunea de adăugare a unui extras.
- **Error:** mesaj clar, fără valori financiare posibil stale, și buton de reîncercare.
- **Success:** prezintă contextul selectat, indicatorii, tranzacțiile, importurile/duplicatele și apartamentele restante sau cu plăți parțiale.

### Adaptare

- **Desktop:** navigare laterală vizibilă; conținutul folosește grilă pentru indicatori și două panouri alăturate, apoi lista apartamentelor.
- **Mobil:** navigarea laterală este înlocuită de butonul „Meniu” și scurtături persistente în bara de jos; indicatorii și listele se așază pe o coloană, cu controale de cel puțin 48px.
- La îngustarea ferestrei de prezentare, mock-ul permite derularea orizontală a previzualizării desktop ca să păstreze dimensiunea acesteia.

### Limitări și confirmări

Mock-ul este static: butoanele și legăturile nu execută fluxuri. Contul, perioada, metricile și statusurile folosesc placeholders; nu implică format bancar, reguli statutare sau date reale. Confirmarea interviului, a vocabularului și a ierarhiei rămâne necesară.

## Comportament adaptiv

- Desktop: navigare laterală, conținut într-o grilă fluidă și tabele cu coloane esențiale.
- Mobil: navigare compactă, carduri într-o singură coloană și controale ușor de atins.
- Stările loading, empty, error și success trebuie să explice ce se întâmplă și ce acțiune este disponibilă.
- Culoarea nu este singurul mijloc de comunicare; statusurile au și text/iconografie.
- Contrastul și navigarea de la tastatură se verifică înainte de aprobarea vizuală.
- În ecranele financiare, diferențele și totalurile se prezintă cu explicația calculului; indicatorii nu se bazează numai pe culoare.

## Decizii deschise pentru revizuire

- Confirmarea paletei și a fonturilor de către utilizator.
- Confirmarea vocabularului și a priorităților ecranului după interviul real.
- DS-001 este aprobat; mock-urile pentru ecrane noi necesită propria revizuire și aprobare.

## DS-002 — Redesign UI/UX Etapa 9.1

Direcția, planul tehnic și implementarea au fost aprobate de utilizator după validarea vizuală și manuală. Mock-ul DS-001 rămâne referință pentru versiunea precedentă.

- Verde pădure `#173D32`, crem `#F7F5EF`, alb `#FFFFFF`, auriu discret `#B79B65`, salvie `#DCE8DF` și text `#24352E`. Auriul pe fundal deschis este accent decorativ. Stările esențiale folosesc text și contrast.
- Inter este distribuit local în format WOFF2 cu licența SIL OFL. Pictogramele sunt SVG inline. Cadrul folosește meniu lateral pe desktop și meniu compact pe telefon.
- Dashboardul de la `/` rămâne DEMO și afișează agregări ale extraselor Bloc A și ale obligațiilor. Cardurile și graficul circular urmează filtrul, iar graficul comparativ păstrează toate lunile și marchează selecția.
- Portalul prezintă soldul și lunile achitate numai din obligațiile deja autorizate. Designul PDF rămâne definit de D-015.
- Probe de acceptare vizuală: autentificare, dashboard, import, reconciliere, finanțe, rapoarte, audit și portal. Verifică desktop și mobil, focusul și meniul, ecranele goale și drepturile fiecărui rol.

**Validare manuală confirmată:** autentificarea și controlul de vizibilitate a parolei, meniul pe mobil, dashboardul pe desktop și filtrul pentru februarie 2026. Cardurile și graficul circular au reflectat luna selectată. Graficul comparativ a evidențiat februarie și a păstrat toate cele trei luni. Utilizatorul a confirmat lizibilitatea și ușurința de folosire a paginilor verificate.
