// Ordbanken som følger med spillet. Én kategori per linje, åtte par per kategori.
// Par 1–2 er lette, 3–4 normale, 5–6 vanskelige og 7–8 ekstreme.
export const BANK = `Dyr|Hund/Katt|Hest/Ku|Elg/Reinsdyr|Ulv/Rev|Gepard/Leopard|Kanin/Hare|Krokodille/Alligator|Ravn/Kråke
Havet|Hai/Krabbe|Blekksprut/Manet|Sel/Hvalross|Delfin/Spekkhogger|Hummer/Kreps|Torsk/Sei|Laks/Ørret|Blåskjell/Østers
Blomster og planter|Kaktus/Palme|Rose/Solsikke|Lilje/Tulipan|Bjørk/Gran|Mose/Lav|Bregne/Lyng|Blåklokke/Blåveis|Furu/Lerk
Natur|Fjell/Strand|Ørken/Regnskog|Innsjø/Fjord|Vulkan/Isbre|Dal/Kløft|Foss/Stryk|Holme/Skjær|Bukt/Vik
Vær|Sol/Regn|Vind/Snø|Torden/Lyn|Tåke/Sky|Hagl/Sludd|Storm/Orkan|Dugg/Rim|Snøfokk/Snøbyge
Middag|Pizza/Taco|Burger/Sushi|Lasagne/Spagetti|Pølse/Kjøttkake|Wrap/Burrito|Vårrull/Dumpling|Kebab/Gyros|Fiskebolle/Fiskekake
Snacks og søtt|Potetgull/Sjokolade|Is/Popkorn|Seigmenn/Lakris|Vaffel/Pannekake|Muffins/Bolle|Sorbet/Saftis|Brownie/Sjokoladekake|Pepperkake/Sirupsnipp
Drikke|Kaffe/Melk|Brus/Te|Saft/Juice|Kakao/Milkshake|Smoothie/Slush|Iste/Iskaffe|Caffè latte/Cappuccino|Tonic/Sodavann
Frukt og grønt|Eple/Gulrot|Banan/Vannmelon|Pære/Plomme|Jordbær/Bringebær|Sitron/Lime|Paprika/Chili|Fersken/Nektarin|Klementin/Mandarin
Norge|Bunad/Viking|Brunost/Flagg|Hytte/Lavvo|Troll/Nisse|Kvikk Lunsj/Smash|Lefse/Lompe|Hardingfele/Langeleik|Rømmegrøt/Risgrøt
Sunnmøre|Ferje/Topptur|Fiskebåt/Fotballstadion|Ålesund/Fosnavåg|Sjøbu/Naust|Aksla/Sukkertoppen|Geiranger/Hellesylt|Valderøya/Godøya|Hareid/Ulsteinvik
Land|Norge/Japan|Spania/Canada|Italia/Hellas|Brasil/Argentina|Sverige/Finland|Portugal/Frankrike|Belgia/Nederland|Østerrike/Sveits
Byer|London/Tokyo|Paris/Dubai|Oslo/Bergen|Roma/Madrid|Stockholm/København|Berlin/Hamburg|Milano/Torino|Trondheim/Tromsø
Yrker|Lege/Kokk|Pilot/Lærer|Politi/Vekter|Snekker/Elektriker|Fotograf/Regissør|Baker/Konditor|Journalist/Reporter|Arkitekt/Ingeniør
Skole|Blyant/Sekk|Rektor/Elev|Friminutt/Matpause|Matte/Naturfag|Viskelær/Blyantspisser|Prøve/Eksamen|Tavle/Lerret|Gruppearbeid/Prosjektarbeid
Sport|Fotball/Svømming|Ski/Boksing|Håndball/Basketball|Tennis/Badminton|Langrenn/Skiskyting|Surfing/Snowboard|Squash/Padel|Stafett/Lagtempo
Fotball|Keeper/Dommer|Mål/Ball|Takling/Heading|Straffespark/Frispark|Spiss/Ving|Innbytter/Reservekeeper|Gult kort/Rødt kort|Overtid/Ekstraomgang
Transport|Bil/Fly|Sykkel/Tog|Buss/Trikk|Båt/Helikopter|Motorsykkel/Moped|Varebil/Minibuss|SUV/Stasjonsvogn|T-bane/Bybane
Til sjøs|Anker/Seil|Fyrtårn/Livbøye|Kaptein/Matros|Ferjekai/Småbåthavn|Hurtigbåt/Bilferje|Sjøkart/Kompass|Styrbord/Babord|Landgang/Kjørelem
Nødetater|Brannbil/Politihelikopter|Ambulanse/Brannstasjon|Sirene/Blålys|Båre/Rullestol|Røykdykker/Redningsdykker|Patruljebil/Sivilbil|Redningsskøyte/Redningshelikopter|Brannslange/Brannslukker
Teknologi|Mobil/TV|Tastatur/Høyttaler|Nettbrett/Bærbar PC|Hodetelefoner/Ørepropper|Prosessor/Skjermkort|Lader/Nødlader|Ruter/Modem|Minnepinne/Minnekort
Spill|Sjakk/Fotballspill|Minecraft/Mario Kart|Roblox/Fortnite|Monopol/Uno|Rocket League/EA Sports FC|Subnautica/Raft|Valorant/Counter-Strike|Simulator/Tycoon
Film og serier|Kino/Fjernkontroll|Skrekkfilm/Komedie|Skuespiller/Stuntperson|Trailer/Reklame|Dokumentar/Realityserie|Premiere/Finale|Episode/Kapittel|Teksting/Dubbing
Musikk|Tromme/Fløyte|Gitar/Piano|Festival/Konsert|DJ/Artist|Bass/Ukulele|Fiolin/Cello|Vers/Refreng|Rytme/Takt
Klær|Sko/Lue|Bukse/Vott|Genser/Jakke|Skjerf/Hette|Joggesko/Fjellsko|Kjole/Skjørt|Fleecejakke/Ulljakke|Slips/Sløyfe
Hjemme|Seng/Kjøleskap|Lampe/Dusj|Stol/Sofa|Speil/Vindu|Dyne/Teppe|Stekepanne/Gryte|Kopp/Krus|Kommode/Skjenk
Høytider|Jul/Påske|Halloween/17. mai|Juletre/Påskeegg|Fyrverkeri/Konfetti|Julebrus/Julegløgg|Karneval/Kostymefest|Julaften/Nyttårsaften|Advent/Romjul
Fritid|Fisking/Dans|Lesing/Klatring|Tegning/Maling|Camping/Fjelltur|Bowling/Biljard|Klatrepark/Trampolinepark|Strikking/Hekling|Kajakk/Kano
Følelser|Glede/Sinne|Frykt/Lykke|Stress/Spenning|Stolthet/Lettelse|Nervøsitet/Uro|Skam/Skyldfølelse|Misunnelse/Sjalusi|Savn/Lengsel
Abstrakte ord|Tid/Penger|Lys/Mørke|Hemmelighet/Løgn|Flaks/Uflaks|Drøm/Fantasi|Frihet/Ansvar|Ro/Stillhet|Tillit/Tro`;
