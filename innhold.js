/* Alt som er lett å bytte ut, ligger her: lenker, folk og stillinger.
   La feltet stå tomt ('') når du ikke har det ennå, så viser siden «Kommer snart». */

const LENKER = [
  { id: 'discord', navn: 'Discord', tekst: 'Nyheter, avganger og svar på søknader', url: 'https://discord.gg/72b9Kd377' },
  { id: 'spill', navn: 'Spillet på Roblox', tekst: 'Her går du om bord når spillet åpner', url: '' },
  { id: 'gruppe', navn: 'Roblox-gruppa', tekst: 'Bli medlem og få rollen din i spillet', url: '' },
  { id: 'tiktok', navn: 'TikTok', tekst: 'Korte klipp fra byggingen', url: '' },
];

/* bilde: filnavn i mappa bilder/. rolle: det som står under navnet. intro er valgfri.
   Discord-ID-er skal ikke stå her, for alle kan lese denne fila.
   Gruppene står i rekkefølge, med den høyeste først. */
const GJENG = [
  { gruppe: 'Prosjektledere', om: 'Den høyeste rollen i prosjektet.', stor: true, hatt: 'kaptein', folk: [
    { navn: 'Trond_dev', rolle: 'Prosjektleder', bilde: 'folk-trond.jpg', intro: '' },
    { navn: 'NorthX', rolle: 'Prosjektleder', bilde: 'folk-northx.jpg', intro: '' },
    { navn: 'Even (ELG)', rolle: 'Prosjektleder og utvikleransvarlig', bilde: 'folk-even.jpg', intro: '' },
  ] },
  { gruppe: 'Konsernsjef', om: 'Medeier i prosjektet.', stor: true, hatt: 'kaptein', folk: [
    { navn: 'Lucas', rolle: 'Konsernsjef', bilde: '', intro: '' },
  ] },
  { gruppe: 'Utviklere', om: 'Modellerer, skripter og tester.', hatt: 'hjelm', tomt: 'Utviklerne legges ut her.', sok: 'Søk som utvikler', folk: [] },
  { gruppe: 'Staff', om: 'Hjelper spillere og holder orden på Discord og om bord.', hatt: 'headset', tomt: 'Staff legges ut her.', sok: 'Søk som staff', folk: [] },
];

const STILLINGER = [
  { id: 'overstyrmann', navn: 'Første styrmann', tekst: 'Styrer skipet fra brua og legger til kai.', hatt: 'kaptein' },
  { id: 'styrmann', navn: 'Andre styrmann', tekst: 'Navigerer, følger radaren og hjelper ved kai.', hatt: 'kaptein' },
  { id: 'maskin', navn: 'Maskinist', tekst: 'Passer motorene og maskinrommet.', hatt: 'hjelm' },
  { id: 'dekk', navn: 'Matros', tekst: 'Fortøyer, åpner porter og viser biler på plass.', hatt: 'hjelm' },
  { id: 'terminal', navn: 'Terminalvert', tekst: 'Sjekker inn passasjerer i Oslo og Kiel.', hatt: 'headset' },
  { id: 'ombord', navn: 'Vert om bord', tekst: 'Resepsjon, restaurant og hjelp på turen.', hatt: 'headset' },
  { id: 'staff', navn: 'Staff', tekst: 'Holder orden på Discord og i spillet.', hatt: 'headset' },
  { id: 'utvikler', navn: 'Utvikler', tekst: 'Bygger, modellerer eller skripter.', hatt: 'hjelm' },
];

/* Der søknadene lagres. Nøkkelen er laget for å være synlig: den kan bare sende inn søknader.
   Hvem som kan lese dem, styres av låsene i databasen. */
const DATABASE = {
  url: 'https://rigwtkxfkhjcygrzoxpo.supabase.co',
  nokkel: 'sb_publishable_HKBWa94eOSM2SDkX9cz4QA_v96jicu7',
};
