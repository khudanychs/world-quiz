# Anti-Slop, Naming & SEO Audit — World Quiz

Datum auditu: 16. 12. 2026  
Režim: `anti-slop` v režimu `detect` (pouze audit, bez úprav kódu či obsahu) + technicko-obsahový SEO audit + inventura generického pojmenování.  
Ověření: Zdrojové soubory, překlady (`en`, `cs`, `de`), konfigurace hostingu/sitemapy a vygenerovaný prerender v `FrontEnd/dist/` (build ze 7. 12. 2026). Pass prošel povinným nezávislým *completeness verifier* subagentem, který doplnil přehlédnuté P0–P2 nálezy a odfiltroval dvě přehnané vlajky (`over-corrections`) v `README.md`.

> Poznámka k voice specu: Projekt nemá vlastní `protect-list.local.md` ani stylový manuál. Audit proto používá výchozí kontextové profily ze skillu `anti-slop`: `docs` pro `README.md` a právní stránky, `blog` (produktový/marketingový text) pro `mainMenu`, `seo.routes`, `seo.h1` a `seo.guides`. Report pojmenovává pouze ověřitelné vzory v textu, nikoli spekulace o autorství.

---

## 1. Zhodnocení skillu `anti-slop`: dává v roce 2026 ještě smysl?

Krátká odpověď: **Ano, ale jen pokud se používá jako strukturální a faktický filtr, ne jako cenzorský seznam zakázaných slov.**

### Co na skillu stále funguje dobře

1. **Priorita struktury nad slovníkem.** Seznamy typu *delve / tapestry / beacon* jsou dnes zastaralé — moderní modely už je při běžném psaní téměř negenerují (v celém World Quiz nepadlo ani jedno). Přetrvávají ale strukturální vzory: jednotná šablona odstavců, nucené trojice (rule-of-three), binární kontrasty (*nejen X, ale Y*), opatrné superlativy (*ultimate, iconic, nejoblíbenější*) a „mannered prose“ (ozdobná metafora místo přímého sdělení, zde např. `"The map bends to your memory."`). Tyto vzory audit zachytil spolehlivě.
2. **Architektura okolo pravidel (hlavní přidaná hodnota).**
   - *Context-profile matrix* zabraňuje slepému škrtání: v `README.md` (`docs`) verifier správně odmítl zbytečné označení slov `ekosystém` a `funguje jako`.
   - *Living corpus* a *size budget* (~40 mechanizmů) řeší posun modelů (*displacement* — když se zakáže em-dash, rytmus se přesune do en-dashů a dvojteček, což je v českých a německých `seo.guides` přímo vidět).
   - *Povinný fresh-context completeness verifier* se ukázal jako nejcennější část celého skillu. Při tomto auditu nezávisle odhalil P0 faktické halucinace (`max 25` vs. `250` v `README.md`, nepravdivý popis prvního pokusu v `Guess the Country`) i dvě falešná pozitiva prvního průchodu.
3. **Přímý přesah do SEO v roce 2026.** Google i Bing nepenalizují samotné použití AI, ale trestají zaměnitelnou šablonovou výplň (*scaled content abuse*), faktické nepřesnosti a texty bez vlastní informační hodnoty. *Portability test* ze skillu (může ta věta bez úprav stát na jiném webu?) míří přesně na slabinu hromadně generovaných SEO sekcí.

### Kde skill naráží na limity

1. **Silný anglocentrismus.** Tabulky v `references/patterns.md` pokrývají angličtinu. Na vícejazyčném projektu (EN/CS/DE) nechytají lokální AI-ismy, které snižují důvěryhodnost stejně silně: český Title Case v podnadpisech (`Komplexní Architektura Systému`), anglické `&` v českých titulcích, německá roztržená složená slova (*Deppenleerzeichen*, např. `Europa Flaggen-Quiz`, `World Quiz Konto`) nebo rozbitou českou pluralizaci (`{{count}} dnů`).
2. **Neřeší technické SEO ani datovou správnost mimo text.** Skill neodhalí neplatné Schema.org, plošné `meta keywords`, prázdný prerender mapových her nebo rozbitý `site.webmanifest`. Pro webové projekty funguje dobře pouze v kombinaci s technickým SEO auditem a ověřením kódu.
3. **Provozní náklad verifieru.** Povinný subagent dává smysl pro `README`, landing pages, delší články a projektové audity; na jednotlivé mikro-stringy v UI je zbytečně drahý.

---

## 2. SEO-zhoršující nálezy

Nálezy jsou seřazené podle dopadu na relevanci, indexaci a důvěryhodnost.

### P0 — Faktické rozpory v SEO textech a právních stránkách

1. **Záměna kategorií `waters` a `rivers` (jezera jsou inzerovaná na špatné URL)**
   - **Důkaz v kódu:** `FrontEnd/src/components/physicalGeoGame/modes/marines.ts:4-11` (`key: "waters"`) načítá `lakes: false` a `FrontEnd/src/utils/waterFeatures.ts:6-35` neobsahuje Bajkal, Viktorii ani Tanganiku (ani Kaspické moře v `PLAYABLE_WATER_FEATURE_NAMES`). Jezera jsou v `modes/rivers.ts:20-27` (`lakes: true`) a UI kategorie se jmenuje `Rivers & Lakes` / `Řeky a jezera` / `Flüsse & Seen` (`translation.json:417`).
   - **Co vidí vyhledávače:**
     - `/game/physical-geo/waters` má v `<title>`, `<h1>`, `description` i `seo.guides.physicalGeoWaters` slíbená jezera (`Seas, Oceans & Lakes Map Quiz`, `Caspian, Baikal`, `Victoria, and Tanganyika` — `en/cs/de/translation.json:602-605, 623, 720-727`, ověřeno v `FrontEnd/dist/en/game/physical-geo/waters/index.html`).
     - `/game/physical-geo/rivers` má naopak SEO titulek i průvodce pouze o řekách (`World Rivers Map Quiz – Nile & Amazon`, `en/cs/de/translation.json:594-597, 621, 704-711`) a o jezerech mlčí.
     - Stejná chyba se propsala do `FrontEnd/scripts/generate-sitemap.mjs:128-131`, kde `waters` sleduje `lakes.json` místo `rivers`.
   - **Dopad na SEO:** Uživatel hledající kvíz na jezera přistane na stránce bez jezer (rychlý odchod / špatný engagement signál) a stránka s jezery o klíčové slovo přichází.

2. **Halucinované herní mechaniky v SEO průvodci pro `Guess the Country`**
   - **Důkaz v kódu:** `FrontEnd/src/components/GuessCountryGame.tsx:366-375` barví tipy binárně (`#22c55e` správně, `#ef4444` špatně). `FrontEnd/src/components/GuessResultRow.tsx:48-61` odemyká nápovědy postupně: 1. pokus jen kontinent/subregion, 2. pokus populace/rozloha, 3. pokus směr, 4. pokus přesná vzdálenost.
   - **Co tvrdí SEO texty:** `en/cs/de/translation.json:731-732` tvrdí, že už první pokus ukáže vzdálenost (`"submit your first guess and reveal how close you are"`) a že hráč sleduje `"color temperature"` / `"barevného odlišení"` / `"Farbabstufung"` (pravděpodobně záměna s jinou hrou typu Globle).

3. **Nepřesný popis obsahu u `/game/physical-geo/mountains`**
   - **Důkaz v kódu:** `FrontEnd/src/utils/mountainFeatures.ts:7-108` obsahuje ~56 bodových vrcholů (`marker`), ~22 sopek (`marker`), prolákliny a ~27 pohoří (`path`); UI kategorie se jmenuje `Elevation Extremes & Ranges`.
   - **Co tvrdí SEO texty:** `en/cs/de/translation.json:590-593, 696-703` popisuje hru primárně jako „mountain ranges“ a `rule1` mluví o klikání na `"highlighted polygon"` (`vyznačenou oblast pohoří`), přestože většina prvků jsou bodové ikony vrcholů a sopek.

4. **Rozpory v právních stránkách (důvěryhodnost / compliance)**
   - **Licence:** `FrontEnd/src/pages/legal/TermsEn.tsx:89`, `TermsCs.tsx:85`, `TermsDe.tsx:85` uvádějí, že kód je licencován pod open-source **MIT License**. Soubory `LICENSE:3-18` a `README.md:196-198` naopak uvádějí **Proprietary / All Rights Reserved**.
   - **Analytika:** `FrontEnd/index.html:18-19` (a každé prerenderované HTML) načítá dva skripty **Umami** (`umami.world-quiz.com/client.js`, `session.js`). `seo.routes.privacy.description` v EN/CS/DE (`translation.json:548`) slibuje popis cookies a analytiky, ale `PrivacyEn.tsx` (ani `PrivacyCs.tsx`, `PrivacyDe.tsx`) Umami nikde nezmiňuje.
   - **Zdroj dat:** `TermsEn.tsx:29` (`TermsCs:28`, `TermsDe:28`) uvádí encyklopedii `"with live data"` a `PrivacyEn.tsx:146` zmiňuje „REST Countries API“, i když data států běží ze statického `/countries-full.json` a živě se stahují pouze měnové kurzy.

---

### P0/P1 — Technické SEO, strukturovaná data a prerender

5. **Neplatné Schema.org JSON-LD na všech 57 prerenderovaných URL**
   - **Důkaz:** `FrontEnd/src/components/SEOHelmet.tsx:167-179` a ověřené výstupy v `FrontEnd/dist/en/index.html:83`, `FrontEnd/dist/en/game/guess-country/index.html:83`, `FrontEnd/dist/cs/privacy/index.html`, `FrontEnd/dist/404.html`:
     - Na neherních stránkách generuje `"@type": "EducationalApplication"` — tento typ ve Schema.org neexistuje (jde pouze o povolenou textovou hodnotu pro `applicationCategory` u `WebApplication`/`SoftwareApplication`). Navíc se vkládá i na `/privacy`, `/terms`, `/leaderboards` a `404.html` s `"applicationCategory": "Game"`.
     - Na herních stránkách generuje `"@type": "Quiz"` společně s `"applicationCategory": "Game"` a `"operatingSystem": "Any"`, což jsou neplatné vlastnosti pro `Quiz` (podtyp `LearningResource`).
     - V `SEOHelmet.tsx` existují dva paralelní mechanismy pro JSON-LD: `useEffect` (ř. 199–209, který reálně zapisuje `<script data-wq-jsonld="true">`) a mrtvý blok uvnitř `<Helmet>` (ř. 253–259).

6. **Hardcoded anglický `<meta name="keywords">` na každé stránce i v CS/DE**
   - **Důkaz:** `FrontEnd/src/components/SEOHelmet.tsx:229-232` a `FrontEnd/index.html:24` zapisují na všech 57 URL včetně `/cs/privacy`, `/de/game/physical-geo/waters` a `404.html`:
     `content="country flag matching game, flag matching game, flag match, geography quiz"`.
   - **Dopad:** Google tag ignoruje, ale Bing jej může při masivním opakování na tematicky a jazykově nesouvisejících stránkách hodnotit jako spam signál.

7. **Prázdné prerenderované tělo her + skryté `<h1>` a zavřený `<details>` průvodce**
   - **Důkaz:**
     - `GuessCountryGame.tsx:403`, `FlagMatchGame.tsx:300`, `PhysicalGeoGame.tsx:335`, `WorldMap.tsx:337` pod podmínkou `!isPrerender` úplně vynechávají hrací plochu a mapu. V `FrontEnd/dist/en/game/guess-country/index.html:85` tvoří viditelnou část `<body>` pouze odkaz `Menu` a zavřené tlačítko `Guide`.
     - Na `MainMenu.tsx:34`, `FlagMatchGame.tsx:312`, `PhysicalGeoGame.tsx:347`, `GuessCountryGame.tsx:390`, `CardMatchGame.tsx:326,345,378,452,575,684` a `WorldMap.tsx:148` je `<h1>` vizuálně skryté třídou `sr-only` a nese jiný (SEO-optimalizovaný) text než viditelný `<h2>`.
     - `GameSeoSection.tsx:75` drží veškerý vysvětlující obsah v zavřeném `<details>` (minimální viditelnost při prvním vykreslení).
     - `CardMatchGame.tsx` (`/game/shape-match`) nemá `GameSeoSection` ani křížové interní odkazy vůbec.
     - `LeaderboardsPage.tsx:47` skrývá při prerenderu celý obsah žebříčků přes `visibility: hidden`.

8. **Interní odkazy na `noindex` sekci, necrawlable přepínač jazyků a neoznačený partner odkaz**
   - **Odkazy na `noindex`:** `Navbar.tsx:155-160, 270-275`, `NotFound.tsx:33` i všechny `GameSeoSection` `relatedLinks` (`FlagMatchGame.tsx:552`, `PhysicalGeoGame.tsx:543`, `GuessCountryGame.tsx:502`) posílají interní link equity na `/countries`, které je záměrně vyřazené ze sitemapy a označené `noindex, follow` (`SEOHelmet.tsx:126-129`, `generate-sitemap.mjs:211-213`). Naopak hlavní menu v `Navbar.tsx` neodkazuje na žádnou hru ani na `/map`.
   - **Přepínač jazyků:** `Navbar.tsx:103-123` používá `<button onClick>` místo `<Link to>` a v prerenderu se kvůli `authPending === true` nevykreslí vůbec (`FrontEnd/dist/en/index.html:85`). Jazykové verze jsou tak propojené jen přes `hreflang` v `<head>`, nikoli přes HTML odkazy v dokumentu.
   - **Externí odkaz Partner:** `MainMenu.tsx:68-80` odkazuje z hlavní stránky na tematicky nesouvisející karetní hru `bang.honzaa.cz` se štítkem `Partner`, ale pouze s `rel="noopener"` (chybí `nofollow` nebo `sponsored`).
   - **Emoji v anchor textu:** Odkazy na `/map` v `MainMenu.tsx:96` a v `GameSeoSection` `relatedLinks` (`PhysicalGeoGame.tsx:542`, `GuessCountryGame.tsx:501`) používají text `🗺️ Explore Map` / `🗺️ Prozkoumat mapu`.

9. **Rozbitý `site.webmanifest` a nevhodný `og:image`**
   - `FrontEnd/public/site.webmanifest:5-6` odkazuje na `/android-chrome-192x192.png` a `/android-chrome-512x512.png` — ani jeden ze souborů v `FrontEnd/public/` ani `FrontEnd/dist/` neexistuje (HTTP 404).
   - `FrontEnd/index.html:31-42` a `SEOHelmet.tsx:158` používají pro `twitter:card="summary_large_image"` čtvercový obrázek `/newtablogo.png` (`800×800`) místo doporučeného formátu 1200×630 (1.91:1).

10. **Nekonzistentní `<title>` šablony a chybějící značka**
    - Na `/en`, `/cs`, `/en/map`, `/cs/map`, `/de/map` chybí v `<title>` název značky `World Quiz` (`en/translation.json:511,519`, `cs/translation.json:511,519`, `de/translation.json:519`), zatímco ostatní routy končí `| World Quiz`.
    - Záložní `<title>` v `FrontEnd/index.html:21` je `Country Flag Matching Game | World Quiz` — příliš úzký pro celou doménu (projevuje se u tras obsluhovaných přes `/index.html` před hydratací).
    - Titulky míchají oddělovače `|`, `–`, `:`, `&` a `-` (`seo-translations.ts` používá `-`, `translation.json` používá `|` a `–`).

---

## 3. Generické a nekonzistentní názvy

### 3.1 Roztříštěné pojmenování herních módů a sekcí

Jeden a týž herní mód má často 3–5 různých jmen mezi URL, kódem, UI a SEO metadaty. To tříští signály pro vyhledávače a mate uživatele.

| Mód / sekce | URL & klíč v kódu | Komponenta / kód | EN (UI / SEO) | CS (UI / SEO) | DE (UI / SEO) | Problém |
|---|---|---|---|---|---|---|
| Přiřazování karet | `/game/shape-match` (`shapeMatch`) | `CardMatchGame.tsx`, `cardsMatch` | `Cards Match` / `Cards Match Geography Game` | `Přiřazovačka` / `Geografická přiřazovačka` / `Pexeso` (README) | `Geo-Match` / `Geo-Zuordnungsspiel` | URL říká `shape-match`, ale hra páruje i vlajky, státy a hlavní města; každá vrstva i jazyk používá jiný pojem. |
| Hádání státu | `/game/guess-country` (`guessCountry`) | `GuessCountryGame.tsx` | `Guess the Country` / `Guess Country` | `Hádej zemi` / `Hádání státu podle nápověd na mapě` / `Uhodni tajný stát` | `Land erraten` / `Land raten` / `Länder-Raten` | 3 různé názvy téže hry v češtině i němčině. |
| Encyklopedie | `/countries` (`countries`) | `CountryIndex.tsx` | `Countries` / `Country Encyclopedia` | `Země` / `Encyklopedie vlajek` (`cs:469`) / `Zeměpisná encyklopedie` (`cs:742`) | `Länder` / `Länderlexikon` | V češtině se encyklopedie států jmenuje „Encyklopedie vlajek“, což splývá se subdoménou JEF. |
| Vodstvo | `/game/physical-geo/waters` | `modes/marines.ts` (`waters`) | UI: `Seas, Straits & Oceans` / SEO: `Seas, Oceans & Lakes` | UI: `Moře, oceány a průlivy` / SEO: `Slepá mapa moří, oceánů a jezer` | UI: `Gewässer` (příliš obecné) / SEO: `Meere, Ozeane & Seen` | Nesoulad UI vs. SEO + faktická chyba s jezery; DE `Gewässer` zahrnuje i řeky. |
| Řeky a jezera | `/game/physical-geo/rivers` | `modes/rivers.ts` (`rivers`) | UI: `Rivers & Lakes` / SEO: `World Rivers Map Quiz` | UI: `Řeky a jezera` / SEO: `Slepá mapa řek světa` | UI: `Flüsse & Seen` / SEO: `Flüsse der Welt Quiz` | URL i SEO zatajují jezera, ačkoli tvoří druhou polovinu režimu. |
| Právní podmínky | `/terms` | `TermsConditions.tsx` | `Terms & Conditions` / `Terms and Conditions` / `Terms of Service` | `Podmínky` / `Obchodní podmínky` / `Podmínky použití` | `AGB` / `Nutzungsbedingungen & AGB` | Nekonzistentní právní názvosloví (nejde o e-shop, „Obchodní podmínky“ / `AGB` nesedí k bezplatné hře). |

### 3.2 Generické produktové nadpisy a neexpirující štítky

- **Homepage (`MainMenu.tsx:37-38`, `translation.json:20-21`):** Viditelný nadpis `Choose a Game Mode` / `Vyberte herní režim` / `Wähle ein Spiel` je zaměnitelný s libovolnou herní aplikací. Konkrétní kontext (geografie, slepá mapa, vlajky) je odsunutý do skrytého `sr-only` `<h1>`.
- **Statické štítky `"New"` / `"Nové"` / `"Neu"`** (`translation.json:27,40`): Dvě ze čtyř her mají natvrdo zapsaný tag „Nové“ bez data expirace; po měsících v produkci jde o prázdný šum.

### 3.3 Generické a pracovní názvy assetů, souborů a kódových artefaktů

- **Veřejné obrázky v `FrontEnd/public/`:** `newlogo.png`, `newlogo.webp`, `newtablogo.png`, `newtablogo.webp`. Název `newtablogo.png` je vystavený přímo v `<link rel="icon">`, `og:image` a `twitter:image` (`index.html:14-15,32,42`, `SEOHelmet.tsx:158`). Pro image SEO a čistotu nasazení jsou vhodné popisné názvy (např. `world-quiz-logo.webp`, `world-quiz-og.png`, `favicon.png`).
- **Veřejné datasety v `FrontEnd/public/`:** `fixed_rivers.json`, `FinalMarines10m.json`, `GeoLand.json`, `region_polys/Mountain ranges.json`. Názvy míchají pracovní přívlastky (`fixed_`, `Final`), čtyři konvence zápisu (`snake_case`, `PascalCase`, `kebab-case`, mezera v názvu souboru `Mountain ranges.json`).
- **Pracovní skripty a soubory v kořeni repozitáře:** `kw.js` (jednorázový autocomplete scraper), `update-dict.js`, `update-locales.js`, `TODO.md`, `TODO-preklady.md`, `firestore-debug.log`.
- **Kódové artefakty v překladech a produkčním JS:**
  - CSS třídy zapsané v i18n slovnících: `placeholderClass` (`en/cs/de/translation.json:72,387-388`).
  - Zapomenutý český debug log v produkční komponentě: `CardMatchGame.tsx:137` (`console.warn("🚨 PŘETÉKÁNÍ: ...")`).
  - Polomrtvý fallback `FrontEnd/src/seo/seo-translations.ts:37-112`: většina rout už čte metadata z `translation.json`, ale `seo-translations.ts` se stále importuje v 11 souborech a nese zastaralé anglické texty (např. `:48-49` zmiňuje jen Flag Match a Cards Match a vynechává Guess the Country; JSDoc `:135` uvádí koncové lomítko `/en/`, které funkce `:142` nevrací).

---

## 4. `anti-slop` detect audit (P0 / P1 / P2)

### P0 — Zabijáci důvěryhodnosti (faktické halucinace a drift v textech)

Kromě P0 SEO rozporů z části 2 (`waters` jezera, `guessCountry` color temperature a 1. pokus, `mountains` polygony, `Terms` MIT vs. Proprietary, chybějící Umami v `Privacy`):

| Soubor a řádek | Citace | Porušené pravidlo / závada |
|---|---|---|
| `README.md:133` | `(např. max 25 pro flag-match)` | **Faktická chyba.** `firestore.rules:75,84,105,115` povoluje `streak <= 250`, nikoli `25`. |
| `README.md:94` | `Cards Match (Pexeso):` | **Faktická chyba.** Hra je časovaná dvousloupcová přiřazovačka (`matchFrom` / `matchTo`), ne otočné Pexeso. |
| `README.md:110` | `generuje obsáhlou XML mapu stránek (včetně jazykových mutací pro státy z countriesData.ts)` | **Faktický drift.** `generate-sitemap.mjs:211-213` stránky států vyřadil; sitemap má 57 URL, ne státy. |
| `README.md:175,179,186,191` | `npm run install:frontend`, `npm run dev`, `npm run build:frontend:seo` | **Faktický drift.** Repozitář používá `pnpm` (`pnpm-lock.yaml`, `pnpm-workspace.yaml`, `AGENTS.md`). |
| `FrontEnd/src/seo/seo-translations.ts:43,48-49` | `Track top scores in Flag Match and Cards Match. See daily and all-time World Quiz champions.` | **Faktický drift + promo.** Vynechává `Guess the Country` (a `:43` vynechává i `Cards Match`). |

---

### P1 — Zjevné AI vzory, šablonovitost a nepodložená hyperbola

1. **Šablonová uniformita + nucený Rule-of-Three ve všech 14 `seo.guides`** (`en/cs/de/translation.json:632-744`)
   - Všech 14 položek v každém jazyce (42 bloků celkem) dodržuje identický strojový půdorys:
     - nadpis `About [Mode] Quiz` / `O kvízu [Mode]` / `Über das [Mode]-Quiz`,
     - 1–2 větné `summary` s výčtem regionů (`from X to Y`),
     - přesně 3 odrážky (`rule1`, `rule2`, `rule3` — tvrdě zakódované v `GameSeoSection.tsx:66-70`),
     - přesně 1 věta `scope` začínající šablonou `Covers... / Includes... / Great for... / Ideal for... / Designed to help you...`.
   - **Proč to škodí:** Podle `anti-slop` je strukturální uniformita detekční signál č. 1; pro SEO vytváří 14 vysoce podobných šablonových bloků se slabou informační diferenciací.

2. **Mannered prose (ozdobná metafora místo přímého výroku)**
   - `FrontEnd/src/locales/en/translation.json:462` — `"The map bends to your memory."` (`flagMatch.legendaryQuote`; CS a DE na stejném řádku mají konkrétní vtip s diplomaty).
   - `FrontEnd/src/locales/en/translation.json:572,576` — `"master geography"`, `"sharpen your geography"` (vyprázdněné klišé fráze).

3. **Binární kontrasty (`not just X, it's Y` / `goes beyond X`)**
   - `README.md:21` — `"Aplikace přesahuje rámec běžné znalostní hry – funguje jako ucelená geografická platforma."`
   - `README.md:132` — `"Pravidla neslouží jen k ověření totožnosti (...), ale fungují jako robustní validátor dat:"`
   - `FrontEnd/src/locales/en/translation.json:690` — `"Go beyond political borders and test where Earth’s major landforms..."`
   - `FrontEnd/src/locales/de/translation.json:690` — `"Lerne die Erde jenseits politischer Grenzen kennen..."`

4. **Tier 1 slovník a copula avoidance (v marketingovém copy)**
   - `comprehensive`: `en/translation.json:726` (`"in one comprehensive water quiz"`), `TermsEn.tsx:29` (`"A comprehensive country encyclopedia"`), `TermsCs.tsx:28` (`"Komplexní encyklopedii"`), `TermsDe.tsx:28` (`"Eine umfassende Länderenzyklopädie"`).
   - `robust` / `komplexní` / `obsáhlou`: `README.md:21,110,132` (`"komplexní matematické výpočty"`, `"obsáhlou XML mapu stránek"`, `"robustní validátor dat"`).
   - Copula avoidance (`serves as` / `slouží jako` na marketingovém povrchu): `cs/translation.json:636` (`"slouží k cílenému procvičování"`), `:668` (`"slouží kulaté značky"`), `:742` (`"Slouží jako rychlá vizuální pomůcka"`), `en/translation.json:742` (`"Built as a fast visual study companion"`).

5. **Nepodložené superlativy, inflace významu a promo hyperbola (Portability fail)**
   - `en/translation.json:31,512` — `"The ultimate country flag matching game"` / `"Play the ultimate country flag matching game!"`
   - `cs/translation.json:31,512` — `"Nejlepší kvíz na vlajky států."` / `"Zahrajte si nejoblíbenější zeměpisný kvíz!"`
   - `de/translation.json:31,512` — `"Das ultimative Flaggen-Quiz."` / `"Spiele das beste Geografie-Quiz!"`
   - `en/cs/de/translation.json:49` — `"world's largest flag database"` / `"největší databázi vlajek na světě"` / `"größte Flaggendatenbank der Welt"` (nepodložený superlativ).
   - `en/cs/de/translation.json:44` — `"legendary"` / `"legendární"` / `"legendäre"` (u Bang! Online).
   - `en/translation.json:524` & `cs/translation.json:470,524` — `"complete World Quiz geography encyclopedia"` / `"Kompletní přehled"` / `"Kompletní databáze států"` (ve skutečnosti filtrovaný seznam ~200 nezávislých států + vybraných území).
   - `en/translation.json:536,694` — `"iconic deserts"`, `"iconic natural features"`.
   - `cs/translation.json:556` — `"pod kterým budete drtit konkurenci"` (generický gaming hype v SEO popisu pro `setNickname`).
   - `README.md:6,21,91,93,94,96,100,108` — `"Pokročilá interaktivní geografická platforma."`, `"rozsáhlá, produkčně nasazená..."`, `"čtyři vysoce optimalizované herní módy"`, `"vlastní implementaci sférické geometrie"` (pro standardní Haversine vzorec), `"pro prokazatelně spravedlivé a rovnoměrné rozložení karet na ploše spoléhá na matematický algoritmus *Fisher-Yates Shuffle*"`, `"Nejsložitější modul platformy. Pracuje s masivními datasety polygonů"`, `"klade projekt extrémní důraz na optimalizaci"`, `"řeší nekompromisní buildovací pipeline"`, pleonasmus `"SEO optimalizaci"`.

6. **False ranges (`from X to Y`)**
   - `en/cs/de/translation.json:572` — `"from Iceland to Greece"` / `"od Islandu po Řecko"` / `"von Island bis Griechenland"`.
   - `en/cs/de/translation.json:650,658,666,698` — opakovaná konstrukce `"from [subregion A] to [subregion B]"` v `flagMatchEurope`, `flagMatchAsia`, `flagMatchAfrica`, `physicalGeoMountains`.

7. **Emoji v nadpisech**
   - `en/cs/de/translation.json:166` — `"📧 Verify Your Email"` / `"📧 Ověřte svůj e-mail"` / `"📧 E-Mail bestätigen"`.
   - `LeaderboardsPage.tsx:41` — `<h1 className="leaderboards-title">🏆 {t('leaderboardsPage.title')}</h1>`.
   - `FlagMatchGame.tsx:324` — `<h2 className="region-selector-title">🌍 {t('flagMatch.regionSelectorTitle')}</h2>`.

---

### P2 — Formátování, stylistika a lokální (CS/DE) artefakty

1. **Opakovaný rytmus en-dashů (`–`)** (*anti-em-dash displacement*)
   - Stejný vložený rytmus `tvrzení – výčet/dovysvětlení` se opakuje napříč CS/DE `seo.guides`: `cs/translation.json:650,690,698,706,714,738` a `de/translation.json:646,650,698,706,714`, plus ve většině SEO titulků (`515,527,535,567-599,610`).
2. **Title Case v českých nadpisech a próze + anglický ampersand `&`**
   - `README.md:14,23,89,98,102,103,159`: `Komplexní Architektura Systému`, `Geodata a Výkon`, `Herní moduly a Logika`, `Zpracování geodat a Správa výkonu`, `Vícevrstvá Memoizace`, `Intent-based Prefetching Žebříčků`, `Začínáme (Lokální vývoj)`.
   - `cs/translation.json:488,511,515,519,527,535,567-591,610`: velká písmena po pomlčce (`Poznávačka vlajek – Výběr regionu`, `Slepá mapa pohoří světa – Zeměpisný kvíz`) a `&` v českém titulku (`Poznávačka vlajek & Zeměpisný kvíz slepé mapy`).
   - `PrivacyCs.tsx:131,150,155,160,172`: `ID uživatele, E-mail, Uživatelské jméno, Skóre`, `(Článek 15)` až `(Článek 20)`.
3. **Německé kalky z angličtiny (*Deppenleerzeichen*), pleonasmy a zastaralé termíny**
   - `de/translation.json:552,560,571-599,613-623`: `World Quiz Konto`, `Europa Flaggen-Quiz`, `Land erraten Quiz`, `Gebirge der Welt Quiz` (nekonzistentně proti `Gebirge-der-Welt-Quiz` na `:697`).
   - `de/translation.json:434`: pleonasmus `"Weltmeer-Ozean"`.
   - `de/translation.json:638` vs. `:646`: `"rund 200 Staaten"` vs. `"alle souveränen Staaten"`.
   - `de/translation.json:825`: `"Weißrussischer Rubel"` (zastaralé oproti současnému německému úzu *Belarussischer Rubel*).
4. **Smíšené uvozovky a apostrofy**
   - `en/translation.json:690,706,722` (`Earth’s`, `world’s`) míchá typografický apostrof `’` s rovným `'` jinde v souboru (`:49,600`). Totéž `cs/translation.json:596,706` (`Jang-c’-ťiang`).
   - `TermsCs.tsx:16,32` (`„Služba“`) vs. `:151` (`"Naposledy aktualizováno"`); `PrivacyDe.tsx:160` (`„Recht auf Vergessenwerden“`) vs. `:165` (`"Konto löschen"`).
5. **Bezpodmětové promo fragmenty, `-ing` participia a technický žargon v copy**
   - Fragmenty: `en/translation.json:520` (`"Perfect for fast learning and practice."`), `de/translation.json:520`, `cs/translation.json:584`.
   - Participiové ocasy: `en/translation.json:662` (`", helping you separate..."`), `:742` (`", supporting English, Czech, and German names."`).
   - Žargon / brožurové přívlastky: `seo-translations.ts:55` (`"Explore a responsive world map ... in World Quiz Explore mode."` — vývojářský pojem `responsive` + opakování `Explore`), `en/translation.json:730` (`"real-time geodesic distance"` pro výpočet Haversine nad centroidy), `en/translation.json:638` (`"crisp vector flags"` / DE `"scharfen Vektorflaggen"`).
6. **Chybějící pluralizace v češtině**
   - `cs/translation.json:76` (`"za {{count}} den/dní."`), `:199` (`"počkejte {{count}} dnů"`).

---

## 5. Doporučené pořadí náprav (bez provedení změn)

1. **Fáze 1 — P0 opravy (nejvyšší návratnost pro SEO a důvěryhodnost):**
   - Opravit obsahové rozpory u `physicalGeoWaters`, `physicalGeoRivers` (včetně `generate-sitemap.mjs`), `physicalGeoMountains` a `guessCountry` ve všech 3 jazycích.
   - Opravit Schema.org JSON-LD v `SEOHelmet.tsx` (použít validní `WebApplication` / `VideoGame` / `WebPage` podle typu stránky, odstranit mrtvý `<Helmet>` skriptový blok a vynechat herní schema na `/privacy`, `/terms`, `404`).
   - Odstranit hardcoded `<meta name="keywords">` z `SEOHelmet.tsx` a `index.html`.
   - Sladit právní stránky (`Terms` licence vs. `LICENSE`, doplnit Umami do `Privacy`, opravit zmínky o „live data“ / REST Countries API).
   - Doplnit chybějící ikony do `FrontEnd/public/` nebo aktualizovat `site.webmanifest`.

2. **Fáze 2 — Architektura SEO a sjednocení názvů:**
   - Zvolit **jeden kanonický název** pro každý herní mód v EN, CS i DE a sjednotit jej v menu, H1, `<title>`, žebříčcích i průvodcích (včetně případného 301 přesměrování nebo alespoň sjednocení kolem `/game/shape-match`).
   - Převést přepínač jazyků v `Navbar.tsx` na skutečné `<Link to>` a přehodnotit odkazování z hlavní navigace a `GameSeoSection` na `noindex` `/countries` (místo toho odkazovat na indexované hry a mapu). Přidat `rel="noopener sponsored"` (nebo `nofollow`) na partnerskou kartu Bang! Online.
   - Zvážit viditelný (ne `sr-only`) hlavní nadpis na vstupních stránkách a přidání kontextové sekce pro `CardMatchGame`; připravit dedikovaný 1200×630 OG obrázek s popisným názvem místo `newtablogo.png`.

3. **Fáze 3 — De-slop textů a úklid repozitáře:**
   - Přepsat `seo.guides` (rozbít jednotnou 3-bodovou šablonu, přidat konkrétní počty prvků a reálné ovládání), odstranit nepodložené superlativy a opravit CS/DE typografii (Title Case, Deppenleerzeichen, uvozovky, pluralizaci).
   - Vyčistit `README.md` od promo inflace a faktických chyb (`max 25` -> `250`, `pnpm`, aktuální sitemap, popis Cards Match).
   - Odebrat `console.warn` z `CardMatchGame.tsx`, přesunout `placeholderClass` mimo `translation.json`, uklidit mrtvý `SEO_TRANSLATIONS` a jednorázové skripty v kořeni repozitáře.
