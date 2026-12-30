# DEKKORD Premium

Norsk Imposter-spill for 3 til 20 venner. Mobilen går rundt, alle får et hemmelig ord, og noen får et litt annet ord eller ikke noe ord i det hele tatt. Alt er åpent fra start.

## Spill på én mobil

Lokalspillet trenger ikke server eller innlogging. Det må bare åpnes fra en nettadresse, ikke ved å dobbeltklikke på filen:

    npm start            # åpne http://localhost:8080

Du trenger Node 20 eller nyere. Selve spillet har ingen avhengigheter å installere.

`dist/dekkord.html` er hele lokalspillet i én fil. Den kan åpnes direkte.

**På hjemskjermen:** Åpne spillet fra en adresse som starter med `https`.

- iPhone: Safari, «Del», «Legg til på Hjem-skjerm».
- Android: Chrome, menyen med tre prikker, «Installer app».

Etter første åpning virker lokalspillet i flymodus.

**Android-app:** `android/bygg.sh` lager en APK med hele lokalspillet inni. Appen ber ikke om nettilgang, og har derfor ikke «Spill på nett». Øverst i skriptet står det hva som må være installert. Nøkkelen den signeres med, skal ikke ligge i kodelageret. Ta vare på den, for telefonen godtar bare oppdateringer med samme nøkkel.

## To måter å spille på

- **Mobilen styrer:** Mobilen viser hvem som har turen, og går rundt når dere stemmer hemmelig.
- **Enkel runde:** Mobilen deler bare ut kortene og blir liggende på bordet. Dere gir hint høyt, peker samtidig og trykker på den som fikk flest fingre.

## Spill på nett

`npm start` starter også spillserveren. Mobiler på samme trådløse nett bruker adressen som står i terminalen. Verten lager et rom, og de andre skanner QR-koden eller skriver koden.

Nettsiden bruker en spillserver på Supabase, i et eget prosjekt som heter `dekkord`. Adressen står i `<meta name="dekkord-server">` i `spill.html`.

- `server/sky.js` er serveren. Den bruker de samme reglene som resten (`server/room.js` og `js/core/`), men henter og lagrer rommet i databasen ved hver handling.
- `server/supabase/` har databasen (`database.sql`), koblingen (`lager.js`) og funksjonen `spill` (`index.ts`).
- Mobilene får beskjed når noe er nytt, og henter så sitt eget bilde av rommet. Beskjeden inneholder aldri spilldata. Bare serveren kan lese databasen.
- Et rom slettes når alle har gått, eller etter en halvtime uten aktivitet.
- **Endrer du regler eller ord, må serveren få dem også.** Push endringen, bytt ut lagets id i `server/supabase/index.ts` og legg ut funksjonen `spill` på nytt, uten JWT-kontroll.
- På gratisplanen kan Supabase sette prosjektet på pause etter en uke uten bruk. Da forsvinner «Spill på nett» fra spillet til prosjektet er startet igjen i Supabase.

Du kan også kjøre `server/server.js` selv på en maskin med offentlig `https`-adresse. Serveren leser `PORT`. Bak en omvendt proxy setter du `TRUST_PROXY=1`. Ligger selve spillet et annet sted enn serveren, skriver du serveradressen i `<meta name="dekkord-server">` i `spill.html`.

«Spill på nett» vises bare når spillet får svar fra en ekte server.

## Nettsiden

`index.html` er nettsiden om spillet, og `spill.html` er selve spillet. Spillserveren åpner spillet direkte. Uten nett viser begge adressene spillet.

- Tekst og innhold står i `index.html`. Stil, prøvekort og bilder ligger i `nettside/`.
- `last-ned/DEKKORD.apk` er Android-appen. Legg inn en ny fil der når du har bygget en ny versjon.
- `node tools/delebilde.mjs` lager bildet som vises når noen deler lenken.

## Slik trekkes rollene

Trekningen er tilfeldig, men husker de åtte siste partiene i gjengen (`past` i lagringen, `remember` i `js/core/game.js`).

- Den som nettopp hadde en spesialrolle, får sjeldnere en ny. Ingen får det tre ganger på rad så lenge andre kan ta den.
- Den som lenge har vært Sivil, får større sjanse. Den forrige bedrageren kan fortsatt bli trukket, så ingen er automatisk frikjent.
- Halve bordet får begynne før noen får begynne igjen, og kategoriene fra de siste partiene hviler.
- I Blandet med tre eller fire trekkes det om bedrageren blir Imposter eller Mr. White.

## Slik er det bygget

| Del | Innhold |
| --- | --- |
| `js/core/` | Regler, ord, serier og historikk. Ingen skjermkode. Brukes av både mobilen og serveren. |
| `js/ui/` | Skjermene. |
| `js/store.js` | Lagring på enheten. |
| `js/net.js`, `server/` | Nettspill. Serveren trekker roller og ord, og sender hver spiller bare sitt eget kort. |
| `sw.js` | Bruk uten nett. Kjør `npm run build` etter endringer, slik at mobilene henter ny versjon. |

## Tester

    npm test                     # regler, ord, simulerte partier og server
    npm run test:nettleser       # hele spillet i Chromium, krever Playwright
    node tests/nettleser/android.mjs <utpakket APK>   # filen i Android-appen

Nettlesertestene følger de 15 punktene i spesifikasjonen. De går på 320, 390 og 430 px, med lange navn, stor tekst, åpent tastatur og redusert bevegelse.

## Begrensninger

- Rom på `server/server.js` ligger i serverens minne. Starter den på nytt, blir rommene borte.
- Historikk, gjenger og egne ord ligger bare på enheten. De følger ikke med til en ny mobil. Egne ord kan eksporteres.
- Testene kjører i Chromium på en datamaskin. Spillet er ikke prøvd på en ekte iPhone eller Android-telefon.
- iPhone lar ikke nettsider vibrere.
- Et skjermbilde eller en venn som titter over skulderen kan ingen app stoppe.
- Ordene er 240 par i 30 kategorier. Med ett nivå valgt er det 60 par.

## Lisenser

Skriftene Space Grotesk, DM Sans, DM Mono og Atkinson Hyperlegible Next har SIL Open Font License 1.1. Preact (MIT), htm (Apache 2.0) og uqr (MIT) ligger i `js/vendor/`. Lisenstekstene ligger i `lisenser/`.
