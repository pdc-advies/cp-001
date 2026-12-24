// Welk deel van het portaal hoort bij welke story, en hoe je het laat zien.
// Bijwerken bij elke release: status, schermen, demo (hoe tonen) en mist (wat nog ontbreekt).
// In een href wordt :contract vervangen door een voorbeeldcontract en :factuur door een geboekte contractfactuur.

export const SCHERMEN = {
  lijst: { label: 'Contracten', href: '/' },
  nieuw: { label: 'Contracten › Nieuw contract', href: '/' },
  export: { label: 'Contracten › Export Excel', href: '/' },
  import: { label: 'Contracten › Import Excel', href: '/' },
  contract: { label: 'Contract bewerken', href: '/contracts/:contract' },
  facturatieContract: { label: 'Contract › Facturatie', href: '/contracts/:contract#facturatie' },
  notities: { label: 'Contract › Notities', href: '/contracts/:contract' },
  klanten: { label: 'Klanten', href: '/customers' },
  kaart: { label: 'Kaart', href: '/kaart' },
  zoeken: { label: 'Zoeken', href: '/zoeken' },
  btw: { label: 'BTW Codes', href: '/btw-codes' },
  run: { label: 'Facturatie › Contractfacturen', href: '/facturatie' },
  heffingen: { label: 'Facturatie › Terugvorderen Grondgebonden Heffingen', href: '/facturatie?deel=heffingen' },
  correcties: { label: "Facturatie › Creditnota's en correcties", href: '/facturatie?deel=correcties' },
  factuur: { label: 'Factuur (geboekt)', href: '/facturen/:factuur' },
  indexatie: { label: 'Indexatie', href: '/indexatie' },
  unit4: { label: 'Unit4 (simulatie)', href: '/unit4' },
  koppelingen: { label: 'Koppelingen', href: '/koppelingen' },
  historie: { label: 'Contract › Wijzigingshistorie', href: '/contracts/:contract' },
  wijzigingen: { label: 'Contracten › Wijzigingen', href: '/wijzigingen' },
  crm: { label: 'CRM (simulatie)', href: '/crm' },
  proces: { label: 'Contractproces › Werkvoorraad', href: '/proces' },
  procesMeldingen: { label: 'Contractproces › Meldingen', href: '/proces?deel=meldingen' },
  procesDekking: { label: 'Contractproces › Dekking requirements', href: '/proces?deel=dekking' },
  procesNieuw: { label: 'Contractproces › Nieuwe contractaanvraag', href: '/proces/nieuw' },
  afdelingen: { label: 'Contractproces › Afdelingen, meldingen en termijnen', href: '/afdelingen' },
  procesVervolg: { label: 'Contractproces › Verlengen of beëindigen', href: '/proces?deel=vervolg' },
  procesDoorlooptijd: { label: 'Contractproces › Doorlooptijd', href: '/proces?deel=doorlooptijd' },
}

export const KOPPELINGEN = {
  // ---- Contractdossier
  'CP-12': {
    waar: ['contract', 'lijst'],
    demo: 'Veld "Type contract" op het contract; in de lijst filter je op type.',
    mist: 'Vrij tekstveld; nog geen beheerde lijst van contracttypes.',
  },
  'CP-16': {
    waar: ['nieuw'],
    demo: 'Contracten › Nieuw contract: vul de gegevens in, het contract start als Concept.',
    mist: 'Elk type krijgt hetzelfde formulier; nog geen velden per contracttype.',
  },
  'CP-62': {
    waar: ['btw'],
    demo: 'BTW codes zijn een beheerde lijst: toevoegen, wijzigen en percentage instellen.',
    mist: 'Andere lijsten (types, statussen, managers, zones) staan nog vast in de code.',
  },
  'CP-63': {
    waar: ['nieuw', 'contract'],
    demo: 'Nieuw contract › kies land en code › "Volgend nummer" (NL: OVET0032, BE: 26C01). Een nummer dat al bestaat wordt geweigerd; bij bewerken zie je dat direct onder het veld.',
    mist: 'Het nummer wordt voorgesteld met een knop, niet automatisch toegekend aan een concept. De nummerregels per land zijn nog niet instelbaar.',
  },
  'CP-72': {
    waar: ['contract'],
    demo: 'Op een Belgisch contract verschijnt de onroerende voorheffing, op een Nederlands de OZB; na afloop verschijnt "Gebied na afloop".',
    mist: 'Vaste regels in de code; niet instelbaar per land of type, lege velden worden niet verborgen.',
  },
  'CP-120': {
    waar: ['notities'],
    demo: 'Overige afspraken leg je vast als notitie bij het contract (met datum, tijd en auteur).',
    mist: 'Geen aparte sectie voor overige afspraken.',
  },
  'CP-141': {
    waar: ['contract'],
    demo: 'Veld "Manager" op het contract.',
    mist: 'Vrij tekstveld; nog geen selectielijst van CZ-managers.',
  },

  // ---- Klant
  'CP-69': {
    waar: ['contract', 'notities'],
    demo: 'Contract › Klant › Klant wijzigen: met reden en ingangsdatum; de wijziging komt in de notities.',
    mist: 'De vorige naam van de klant zelf wordt niet bewaard.',
  },
  'CP-155': { waar: ['klanten', 'contract'], demo: 'Klanten: debiteurnummer en naam; op het contract via "Klant koppelen".' },
  'CP-157': { waar: ['klanten'], demo: 'Klanten: adres en plaats; die komen op het factuurdocument.' },

  // ---- Kaart, terrein & GIS
  'CP-17': {
    waar: ['contract', 'kaart'],
    demo: 'Vul de kadastrale notatie in op het contract; de percelen verschijnen op de kaart (Kadaster NL, CadGIS BE).',
    mist: 'Geen koppeling met een polygoon uit de eigen ArcGIS-omgeving.',
  },
  'CP-57': {
    waar: ['kaart'],
    demo: 'Kaart: alle contracten als terreinen, gekleurd per status, met legenda en filter.',
    mist: 'Terreinen komen uit het Kadaster, niet uit de eigen ArcGIS-lagen.',
  },
  'CP-58': {
    waar: ['contract', 'kaart'],
    demo: 'Oppervlakte (m²) op het contract; op de kaart zie je contract-m² naast kadaster-m².',
    mist: 'Eén oppervlakte per contract; geen deelgebieden met een markering "gebruikt voor facturatie".',
  },
  'CP-80': {
    waar: ['contract', 'kaart'],
    demo: 'De kadastrale notatie wordt opgesplitst in percelen, elk zichtbaar op de kaart.',
    mist: 'Aandeel of oppervlakte per perceel wordt niet opgeslagen.',
  },
  'CP-NEW-012': {
    waar: ['kaart'],
    demo: 'Kaart met percelen per contract.',
    mist: 'Geen tweerichtingskoppeling met ArcGIS.',
  },
  'CP-NEW-CLM-03': {
    waar: ['contract', 'kaart'],
    demo: 'Contracten zijn gekoppeld aan kadastrale percelen.',
    mist: 'Alleen percelen; geen objecten zonder geometrie of met een bronverwijzing.',
  },

  // ---- Levenscyclus
  'CP-137': { waar: ['lijst', 'contract'], demo: 'Status Concept, Actief of Verlopen; een nieuw contract start als Concept. Filter in de lijst.' },
  'CP-142': {
    status: 'gerealiseerd',
    waar: ['lijst', 'contract'],
    demo: 'Onder de einddatum staat de resterende looptijd, in de lijst en op het contract ("nog 3 maanden").',
  },
  'CP-143': {
    status: 'gerealiseerd',
    waar: ['contract', 'wijzigingen'],
    demo: 'Startdatum op het contract; die bepaalt vanaf wanneer gefactureerd wordt. Contracten › Wijzigingen toont nieuwe, gewijzigde en verwijderde contracten per periode.',
  },
  'CP-144': {
    waar: ['lijst', 'contract', 'procesVervolg'],
    demo: 'Tegel "Lopen af binnen 6 maanden" op Contracten: klik erop en de lijst toont alleen die contracten. Contractproces › Verlengen of beëindigen toont dezelfde contracten (3, 6 of 12 maanden) met een knop om het vervolg te starten.',
    mist: 'Geen automatische melding of e-mail vóór de einddatum; het vervolg start je met de hand.',
  },
  'CP-97': {
    status: 'deels',
    waar: ['procesVervolg', 'contract'],
    demo: "Contract › 'Verlengen of beëindigen starten' (of vanuit Contractproces › Verlengen of beëindigen). Commercie besluit, Legal legt de verlenging of opzegging vast, Finance past einddatum en prijs aan; alles staat in de wijzigingshistorie.",
    mist: 'Alleen verlengen en beëindigen; hernieuwen, verbreken of ontbinden met eigen afspraken en de clausules zelf zijn nog niet gebouwd.',
  },
  'CP-117': {
    status: 'deels',
    waar: ['procesVervolg'],
    demo: 'Bij beëindigen worden einddatum en laatste factuurdatum gelijkgezet, zodat de facturatie op die datum stopt.',
    mist: 'Afspraken bij einde contract (opleveren, saneren, waarborg terug) worden niet per contract vastgelegd.',
  },
  'CP-222': {
    status: 'deels',
    waar: ['proces', 'afdelingen'],
    demo: 'Notaristraject: de getekende akte (PDF) gaat naar de contractmap in SharePoint en de link staat bij het proces. Na ondertekening via DocuSign wordt het getekende contract daar ook opgeslagen.',
    mist: 'Werkt pas als SharePoint is ingesteld; geen bewaartermijnen of archief van oudere contracten.',
  },
  'CP-NEW-CLM-05': {
    status: 'deels',
    waar: ['procesNieuw', 'proces', 'procesMeldingen', 'afdelingen', 'procesDoorlooptijd', 'notities'],
    demo: "Contractproces › Nieuwe contractaanvraag: een conceptcontract met tijdelijk nummer (CA-…). Elke afdeling ziet haar taken in de werkvoorraad; verplichte gegevens worden gecontroleerd voor Legal; bij elke overdracht gaat een e-mail naar de mailbox van de afdeling; na Finance wordt het contract actief met een definitief nummer. Het contract en de contractenlijst tonen de stap en wie aan zet is.",
    mist: 'Geen rechten per afdeling. E-mail, Teams, DocuSign en SharePoint werken pas als ze zijn ingesteld.',
  },
  'CP-264': {
    status: 'deels',
    waar: ['crm', 'proces', 'afdelingen', 'koppelingen'],
    demo: "CRM (simulatie): nieuwe deal › 'Voorbeeld invullen' › 'Gewonnen'. Aan het eind staan contractnummer en link naar het contract bij de deal. De echte koppeling (webhook vanuit Dynamics 365, gegevens opnieuw ophalen, nummer en link terugzetten) is gebouwd; de status staat onder Afdelingen, meldingen en termijnen.",
    mist: 'De koppeling met Dynamics 365 is nog niet aangesloten: er is een app-registratie en een veldkoppeling nodig.',
  },
  'CP-NEW-CLM-07': {
    status: 'deels',
    waar: ['proces', 'procesMeldingen', 'afdelingen'],
    demo: "Werkvoorraad: elke taak toont de uiterste datum in werkdagen en staat rood als hij te laat is. 'Termijnen nu controleren' stuurt een herinnering aan de afdeling en later een escalatie aan de leidinggevende. Termijnen T1–T7 zijn in te stellen onder Afdelingen, meldingen en termijnen.",
    mist: 'De termijnen zelf zijn nog aannames tot ze zijn vastgesteld; geen signalering op contractwijzigingen.',
  },

  // ---- Zoeken, rapportage & data
  'CP-220': {
    waar: ['zoeken', 'lijst'],
    demo: 'Zoek op nummer, klant, kadaster, bedrag- of m²-bereik, jaar en status, bv. "€1000-5000" of "ov 2024".',
    mist: 'Bereiken werken per jaar, nog niet op exacte start- of einddatum.',
  },
  'CP-215': {
    waar: ['export'],
    demo: 'Export Excel exporteert precies wat er in de lijst staat (zoekopdracht en filters), met type, land, looptijd en on hold.',
    mist: 'Geen koppeling met een dataplatform; geen autorisatie op rapportages.',
  },
  'CP-NEW-004': {
    waar: ['lijst', 'zoeken', 'export'],
    demo: 'Eén database; overal dezelfde slimme zoekfunctie; de export volgt de filters.',
    mist: 'Filters opslaan kan nog niet.',
  },
  'CP-224': {
    waar: ['import'],
    demo: 'Import Excel op Contracten: maakt contracten aan of werkt ze bij.',
    mist: 'Geen vaste koppeltabel per bronsysteem (Contractviewer, Exact, ENIGMA).',
  },
  'CP-NEW-002': {
    waar: ['import'],
    demo: 'Import Excel; elk geïmporteerd contract staat als "aangemaakt via Excel-import" in de wijzigingshistorie, en elke latere wijziging per veld.',
    mist: 'Geen log van afgekeurde regels bij de import.',
  },
  'CP-268': {
    status: 'gerealiseerd',
    waar: ['historie', 'wijzigingen', 'notities', 'koppelingen'],
    demo: 'Wijzig een veld op een contract en sla op: onderaan het contract staat in de Wijzigingshistorie wie, wanneer, welk veld, de oude en nieuwe waarde en via welk scherm. Contracten › Wijzigingen toont dit voor alle contracten; ook verwijderde contracten blijven zichtbaar. Notities, facturen en Unit4-berichten worden ook gelogd.',
  },

  // ---- Facturatie
  'CP-NEW-005': {
    waar: ['facturatieContract', 'run', 'factuur'],
    demo: 'Het portaal berekent het bedrag (m² × prijs, index, naar rato). Bij een deel van de periode staat op de factuurregel "naar rato 45/90 dagen (15-02 t/m 31-03)".',
    mist: 'De rekenregels staan in de code; een functioneel beheerder kan ze niet zelf instellen.',
  },
  'CP-NEW-FIN-01': {
    status: 'gerealiseerd',
    waar: ['contract', 'facturatieContract'],
    demo: 'Contract › Datums: vul een afwijkende ingangs- of einddatum voor de factuur in; de reden is dan verplicht en staat bij de facturatie van het contract.',
  },
  'CP-145/146': {
    waar: ['contract'],
    demo: 'Afwijkende ingangs- en einddatum factuur, met verplichte reden (zie CP-NEW-FIN-01).',
  },
  'CP-138': {
    status: 'gerealiseerd',
    waar: ['contract', 'lijst', 'run'],
    demo: 'Contract › Identificatie › "Facturatie on hold" met verplichte reden. De factuurrun slaat het contract over en toont de reden; in de lijst staat een badge en er is een filter.',
  },
  'CP-139': {
    waar: ['run', 'facturatieContract'],
    demo: 'Conceptfacturen blijven in het portaal tot ze verstuurd worden; een concept kun je verwijderen.',
    mist: 'Bij verwijderen wordt geen reden vastgelegd.',
  },
  'CP-140': {
    waar: ['contract', 'run'],
    demo: 'Frequentie Maand, Kwartaal of Jaar op het contract; de factuurrun werkt per frequentie en periode.',
    mist: 'De lijst met frequenties is niet zelf te beheren.',
  },
  'CP-152': { waar: ['contract', 'btw'], demo: 'BTW-code per contract; het percentage komt uit BTW Codes.' },
  'CP-168': { waar: ['contract', 'factuur'], demo: 'Veld "Referentie factuur" met #K (kwartaal) en #J (jaar); verschijnt als "Uw referentie" op de factuur.' },
  'CP-170': { waar: ['contract', 'factuur'], demo: 'Grootboek per contract; staat op elke factuurregel en in het bericht naar Unit4.' },
  'CP-135': {
    waar: ['contract'],
    demo: 'Eén kostenplaats per contract, meegestuurd per factuurregel.',
    mist: 'Meerdere kostendragers per contract.',
  },
  'CP-205': {
    waar: ['factuur'],
    demo: 'De omschrijving wordt opgebouwd uit vaste velden (type, periode, m², prijs, index).',
    mist: 'Het sjabloon is niet instelbaar.',
  },
  'CP-NEW-FIN-03': {
    waar: ['factuur'],
    demo: 'BTW-percentage en BTW-code staan per regel in het bericht naar Unit4.',
    mist: 'Alle regels krijgen de BTW-code van het contract; geen vrijstelling per regel.',
  },
  'CP-NEW-FIN-04': {
    waar: ['factuur', 'correcties', 'heffingen'],
    demo: 'Op een geboekte contractfactuur: "Crediteren", volledig of een deel, met reden. Na volledig crediteren kan de periode opnieuw gefactureerd worden. Ook: credit en nieuwe factuur bij een gewijzigde aanslag.',
    mist: 'Geen keuze per factuurregel of ingangsdatum; crediteren en opnieuw factureren zijn twee stappen.',
  },

  // ---- Grondgebonden heffingen
  'CP-70': {
    waar: ['facturatieContract', 'heffingen'],
    demo: 'Een ontvangen aanslag (OV in België, OZB in Nederland) wordt volledig doorbelast met een eigen factuur.',
    mist: 'Geen lijst van heffingen per contract of doorbelasting van een percentage.',
  },
  'CP-196': {
    waar: ['contract', 'facturatieContract'],
    demo: 'WOZ-waarde en OZB-tarief op het contract, als controle van de ontvangen aanslag.',
    mist: 'Geen belastbare objecten, geen watersysteemheffing.',
  },
  'CP-199': {
    waar: ['contract', 'facturatieContract'],
    demo: 'Het portaal berekent de onroerende voorheffing zelf uit het kadastraal inkomen en de opcentiemen.',
    mist: 'Andere aanpak dan de story (percelen naar Unit4 sturen); nog af te stemmen.',
  },

  // ---- Indexatie
  'CP-151': { waar: ['indexatie', 'facturatieContract'], demo: 'De geïndexeerde prijs staat naast de basisprijs; op de factuurregel staat de berekening.' },
  'CP-163': { waar: ['indexatie'], demo: 'Indexatie: CPI wordt opgehaald bij het CBS, PPI en PPIB voer je in; voorlopig of definitief.' },
  'CP-164': {
    waar: ['contract', 'indexatie'],
    demo: 'Basisprijs, basisjaar en reeks per contract.',
    mist: 'Een nieuwe basis met ingangsdatum.',
  },
  'CP-NEW-009': {
    waar: ['indexatie', 'correcties'],
    demo: 'Indexatie › herberekening: na een definitief cijfer stelt het portaal nabetalingen of creditnota\'s voor op al verstuurde facturen; die gaan naar Unit4.',
    mist: 'Een contractwijziging met ingangsdatum in het verleden wordt niet als zodanig vastgelegd.',
  },
  'CP-NEW-CLM-06': {
    waar: ['indexatie', 'correcties'],
    demo: 'Het portaal rekent, toont de actuele prijs en stelt correcties voor; Unit4 boekt; originele facturen blijven ongewijzigd.',
    mist: 'Reden en ingangsdatum van een contractwijziging; overdracht vanuit CRM.',
  },

  // ---- Unit4-koppeling
  'CP-NEW-006': {
    waar: ['run', 'koppelingen', 'unit4'],
    demo: 'Versturen stuurt elke factuur met contractnummer naar Unit4; elk bericht staat bij Koppelingen. Een afgewezen factuur blijft concept met de fout erbij en staat bovenaan Koppelingen met "Opnieuw". Opnieuw versturen na een verloren bevestiging gaat goed.',
    mist: 'Geen groepering per debiteur; contractgegevens zelf gaan niet naar Unit4.',
  },
  'CP-NEW-007': {
    waar: ['facturatieContract', 'unit4'],
    demo: 'Unit4 meldt boeking en betaling terug, met het Unit4-factuurnummer; zichtbaar per contract.',
    mist: 'Facturen die direct in Unit4 zijn gemaakt komen niet terug.',
  },
  'CP-NEW-CLM-08': {
    waar: ['facturatieContract', 'factuur', 'correcties'],
    demo: "Per contract: Unit4-nummer, soort (factuur, creditnota, nabetaling), datum, bedrag en status; creditnota's zijn gekoppeld aan hun originele factuur.",
    mist: 'Doorklikken naar het document in Unit4 zelf; autorisatie volgens Unit4.',
  },
  'CP-153': {
    waar: ['facturatieContract'],
    demo: 'Totalen per contract: gefactureerd, nabetaald, gecrediteerd en per saldo.',
    mist: 'Niet per jaar; alleen facturen die in het portaal zijn gemaakt.',
  },
}
