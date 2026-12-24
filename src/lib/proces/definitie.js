// Contractproces van onderhandeling tot facturatie, naar het BPMN-schema "Proces contract", plus het
// vervolgproces verlengen of beëindigen. Taken staan op naam van een afdeling of rol, nooit van een persoon.
// De dagen hieronder zijn aannames tot de termijnen zijn vastgesteld (Afdelingen, meldingen en termijnen).

export const ROLLEN = {
  commercie: { label: 'Commercie', kleur: 'bg-amber-50 border-amber-200', kop: 'bg-amber-100 text-amber-900' },
  legal: { label: 'Legal', kleur: 'bg-gray-50 border-gray-200', kop: 'bg-gray-200 text-gray-800' },
  finance: { label: 'Finance', kleur: 'bg-slate-50 border-slate-200', kop: 'bg-slate-200 text-slate-800' },
  notaris: { label: 'Notaristraject (rol nog te bepalen)', kleur: 'bg-gray-50 border-gray-200', kop: 'bg-gray-200 text-gray-800' },
  portaal: { label: 'Contractenportaal (automatisch)', kleur: 'bg-cyan-50 border-cyan-200', kop: 'bg-cyan-100 text-cyan-900' },
}

// Banen in het schema, van boven naar beneden; het notaristraject staat in de baan van Legal
export const BANEN = ['commercie', 'legal', 'finance', 'portaal']

// Velden die Commercie in CRM moet vastleggen voordat de aanvraag naar Legal kan (randvoorwaarde)
export const AANVRAAG_VELDEN = {
  klantNaam: 'Klant',
  onderwerp: 'Onderwerp',
  land: 'Land',
  kadastrale: 'Kadastrale notatie / locatie',
  contractType: 'Type contract',
  m2: 'Oppervlakte (m²)',
  prijsPerM2: 'Jaarprijs per m²',
  startDatum: 'Ingangsdatum',
  looptijdJaren: 'Looptijd (jaren)',
}

// systeem: waar de stap gebeurt; termijn: code uit het schema; dagen: aanname voor de simulatie
// kolom/baan: plek in het schema; requirements: stories die deze stap afdekken
export const STAPPEN = {
  onderhandelen: {
    label: 'Onderhandelen en afspraken vastleggen', rol: 'commercie', systeem: 'CRM', kolom: 1, baan: 'commercie',
    requirements: ['CP-NEW-CLM-09', 'CP-NEW-CLM-01'],
  },
  aanvraag: {
    label: 'Contractaanvraag opstellen en naar Legal sturen', rol: 'commercie', systeem: 'CLM', termijn: 'T1', dagen: 5, kolom: 2, baan: 'commercie',
    requirements: ['CP-264', 'CP-NEW-CLM-04', 'CP-12', 'CP-142', 'CP-143'],
  },
  juridisch: {
    label: 'Juridische toets en contracttekst opstellen', rol: 'legal', systeem: 'CLM, SharePoint', termijn: 'T2', dagen: 10, kolom: 3, baan: 'legal',
    requirements: ['CP-NEW-CLM-10'],
  },
  ontbrekend: {
    label: 'Ontbrekende informatie aanleveren', rol: 'commercie', systeem: 'CLM', termijn: 'T3', dagen: 5, kolom: 4, baan: 'commercie',
    requirements: ['CP-NEW-CLM-07'],
  },
  basiscontract: {
    label: 'Basiscontract gereed melden', rol: 'legal', systeem: 'CLM', kolom: 4, baan: 'legal',
    requirements: ['CP-NEW-CLM-10'],
  },
  beoordelen: {
    label: 'Contract beoordelen met de klant', rol: 'commercie', systeem: 'CLM', termijn: 'T4', dagen: 10, kolom: 5, baan: 'commercie', extern: 'Klant: afstemmen',
    requirements: ['CP-NEW-CLM-09'],
  },
  docusign: {
    label: 'Ondertekenen via DocuSign (klant en NSP)', rol: 'commercie', systeem: 'DocuSign → CLM', termijn: 'T5', dagen: 10, kolom: 6, baan: 'commercie', extern: 'Klant: ondertekenen',
    requirements: [],
  },
  notaris: {
    label: 'Natte handtekening via de notaris; akte vastleggen', rol: 'notaris', systeem: 'CLM, SharePoint', termijn: 'T5b', dagen: 20, kolom: 6, baan: 'legal', extern: 'Notaris: akte',
    requirements: ['CP-222'],
  },
  debiteur: {
    label: 'Debiteur controleren of aanvragen', rol: 'finance', systeem: 'CRM → Unit4', termijn: 'T6', dagen: 5, kolom: 7, baan: 'finance', onderzoek: 'In onderzoek: aanmaken debiteur',
    requirements: ['CP-155', 'CP-157', 'CP-249'],
  },
  financieel: {
    label: 'Financiële gegevens vastleggen', rol: 'finance', systeem: 'CLM', termijn: 'T7', dagen: 5, kolom: 8, baan: 'finance',
    requirements: ['CP-140', 'CP-152', 'CP-88', 'CP-91', 'CP-NEW-FIN-01'],
  },
  factuurinfo: {
    label: 'Factuurinformatie klaarzetten', rol: 'finance', systeem: 'CLM → Unit4', kolom: 9, baan: 'finance',
    requirements: ['CP-NEW-006', 'CP-170', 'CP-168'],
  },
  actief: {
    label: 'Contract op actief zetten en contractnummer registreren', rol: 'portaal', systeem: 'CLM', kolom: 10, baan: 'portaal',
    requirements: ['CP-63', 'CP-137', 'CP-268'],
  },
  crmlink: {
    label: 'Contractnummer met link naar het contract in CRM zetten', rol: 'portaal', systeem: 'CLM → CRM', kolom: 11, baan: 'portaal',
    requirements: ['CP-264', 'CP-NEW-CLM-02'],
  },
  afgerond: { label: 'Contract actief; nummer en link zichtbaar in CRM', rol: 'portaal', systeem: 'CRM', kolom: 12, baan: 'portaal', einde: true, requirements: [] },

  // Vervolgproces op een actief contract (PROC-12): verlengen of beëindigen
  vervolg_besluit: {
    flow: 'vervolg', label: 'Besluiten: verlengen of beëindigen', rol: 'commercie', systeem: 'CLM', termijn: 'T8', dagen: 15, kolom: 1, baan: 'commercie',
    requirements: ['CP-97', 'CP-117', 'CP-144'],
  },
  vervolg_juridisch: {
    flow: 'vervolg', label: 'Verlenging of beëindiging juridisch vastleggen', rol: 'legal', systeem: 'CLM, SharePoint', termijn: 'T9', dagen: 10, kolom: 2, baan: 'legal', extern: 'Klant: tekenen of bevestigen',
    requirements: ['CP-97', 'CP-117'],
  },
  vervolg_finance: {
    flow: 'vervolg', label: 'Facturatie aanpassen (einddatum, prijs)', rol: 'finance', systeem: 'CLM → Unit4', termijn: 'T10', dagen: 5, kolom: 3, baan: 'finance',
    requirements: ['CP-117', 'CP-152'],
  },
  vervolg_afgerond: { flow: 'vervolg', label: 'Contract verlengd of beëindigd', rol: 'portaal', systeem: 'CLM', kolom: 4, baan: 'portaal', einde: true, requirements: [] },
}

export const flowVan = (stap) => STAPPEN[stap]?.flow ?? 'nieuw'
export const isEinde = (stap) => Boolean(STAPPEN[stap]?.einde)
export const EINDSTAPPEN = Object.keys(STAPPEN).filter(isEinde)

// Onderdelen van het proces die geen eigen stap zijn, maar wel eisen stellen
export const PROCESEISEN = [
  { label: 'Melding via Teams en e-mail bij elke overdracht', requirements: [] },
  { label: 'Termijnen T1–T7, herinnering per e-mail, escalatie naar de leidinggevende', requirements: ['CP-NEW-CLM-07', 'CP-NEW-CLM-05'] },
  { label: 'Taken per afdeling of rol (werkvoorraad), nooit per persoon', requirements: ['CP-NEW-CLM-05'] },
  { label: 'Randvoorwaarde: juiste en volledige informatie in CRM', requirements: ['CP-NEW-CLM-04', 'CP-264'] },
  { label: 'Vastleggen wie wat wanneer deed (audit trail)', requirements: ['CP-268'] },
  { label: 'Doorlooptijd per stap en afdeling (rapportage)', requirements: ['CP-NEW-CLM-05'] },
]

// Openstaande vragen uit het schema ("Nog te bespreken")
export const NOG_TE_BESPREKEN = [
  'Termijnen T1 t/m T7 en de totale doorlooptijd.',
  'Rolnamen per afdeling en wie de leidinggevende is voor escalatie.',
  'Welke gegevens levert Commercie minimaal aan Legal (metadatacatalogus)?',
  'Hoe wordt ondertekend, en wie tekent namens NSP?',
  'Wie maakt de debiteur aan en wie keurt goed (governance relaties en debiteuren)?',
  'Wie bepaalt de factuurperiode per contract?',
  'Wie bij Commercie en Finance ziet het contractnummer en de link in CRM?',
  'Welke contracten moeten via de notaris, en welke afdeling regelt dat traject?',
]

// Inschatting MVP en iteraties (Scrum): voorstel om te bespreken, geen besluit
export const BACKLOG = [
  { id: 'PROC-01', status: 'gebouwd', titel: 'Processtap en eigenaar (afdeling) per contract zichtbaar', moscow: 'Must', iteratie: 'MVP', waarom: 'Basis om te zien waar een contract staat; geen koppelingen nodig.' },
  { id: 'PROC-02', status: 'gebouwd', titel: 'Werkvoorraad per afdeling (Commercie, Legal, Finance)', moscow: 'Must', iteratie: 'MVP', waarom: 'Vervangt mail en Excel-lijstjes; taken op rol, niet op persoon.' },
  { id: 'PROC-03', status: 'gebouwd', titel: 'Verplichte gegevens per stap (randvoorwaarde)', moscow: 'Must', iteratie: 'MVP', waarom: 'Zonder volledige gegevens geen overdracht; voorkomt terugsturen.' },
  { id: 'PROC-04', status: 'gebouwd', titel: 'E-mailmelding bij overdracht naar de volgende afdeling', moscow: 'Must', iteratie: 'MVP', waarom: 'Eenvoudig te bouwen, direct merkbaar.' },
  { id: 'PROC-05', status: 'gebouwd', titel: 'Contract actief zetten met contractnummer na Finance', moscow: 'Must', iteratie: 'MVP', waarom: 'Sluit aan op wat het portaal al kan (nummering, facturatie).' },
  { id: 'PROC-06', status: 'gebouwd', titel: 'CRM-koppeling: deal → contractaanvraag; nummer en link terug naar CRM', moscow: 'Should', iteratie: 'Iteratie 2', waarom: 'Vraagt toegang tot Dynamics 365 en afspraken over de bron per gegeven.', noot: 'Gebouwd, nog niet aangesloten: wacht op een app-registratie en de veldkoppeling.' },
  { id: 'PROC-07', status: 'gebouwd', titel: 'Termijnen T1–T7 met herinnering en escalatie', moscow: 'Should', iteratie: 'Iteratie 2', waarom: 'Termijnen en leidinggevenden zijn nog niet vastgesteld.', noot: 'Termijnen zijn instelbaar; tot ze zijn vastgesteld gelden de aannames.' },
  { id: 'PROC-08', status: 'gebouwd', titel: 'Meldingen in Teams', moscow: 'Should', iteratie: 'Iteratie 2', waarom: 'Vraagt een Teams-koppeling; e-mail volstaat voor de MVP.', noot: 'Werkt zodra per afdeling een Teams-webhook is ingesteld.' },
  { id: 'PROC-09', status: 'gebouwd', titel: 'Debiteur aanvragen vanuit CRM naar Unit4', moscow: 'Should', iteratie: 'Iteratie 2', waarom: 'Governance relaties en debiteuren is nog in onderzoek.', noot: 'Tegen de Unit4-simulatie; zonder koppeling legt Finance het nummer vast.' },
  { id: 'PROC-10', status: 'gebouwd', titel: 'DocuSign-koppeling: ondertekening bevestigt het contract', moscow: 'Could', iteratie: 'Iteratie 3', waarom: 'Licentie en koppeling nodig; tot dan handmatig registreren.', noot: 'Gebouwd, nog niet aangesloten: wacht op een DocuSign-account, integratiesleutel en sjabloon.' },
  { id: 'PROC-11', status: 'gebouwd', titel: 'Notaristraject met akte in SharePoint', moscow: 'Could', iteratie: 'Iteratie 3', waarom: 'Afhankelijk van de afspraak welke contracten via de notaris gaan.', noot: 'Gebouwd; het bestand gaat naar SharePoint zodra dat is ingesteld, anders een link naar het archief.' },
  { id: 'PROC-12', status: 'gebouwd', titel: 'Vervolgproces verlengen of beëindigen', moscow: 'Could', iteratie: 'Iteratie 3', waarom: 'Bouwt voort op dezelfde processtappen.', noot: 'Verlengen en beëindigen; het vervolg start je met de hand.' },
  { id: 'PROC-13', status: 'gebouwd', titel: 'Rapportage doorlooptijd per stap en afdeling', moscow: 'Could', iteratie: 'Iteratie 3', waarom: 'Zinvol zodra er echte procesdata is.', noot: 'Werkdagen per stap en afdeling, uit het logboek.' },
]

export const FACTUURPERIODES = ['Maand', 'Kwartaal', 'Jaar']

// Openstaande taak per rol: de huidige stap, behalve automatische stappen en het einde
export const isTaak = (stap) => STAPPEN[stap] && !STAPPEN[stap].einde && STAPPEN[stap].rol !== 'portaal'

// Contractaanvraag in het portaal: verplichte gegevens op het conceptcontract (randvoorwaarde voor Legal)
export const CONTRACT_AANVRAAG_VELDEN = {
  customerName: 'Klant',
  description: 'Omschrijving',
  kadastrale: 'Kadastrale notatie / locatie',
  contractType: 'Type contract',
  m2: 'Oppervlakte (m²)',
  prijs: 'Jaarprijs per m² of vaste jaarprijs',
  startDate: 'Startdatum',
  endDate: 'Einddatum',
}
const leeg = (v) => v == null || String(v).trim() === ''
export const ontbrekendeContractVelden = (c) =>
  Object.entries(CONTRACT_AANVRAAG_VELDEN)
    .filter(([k]) => (k === 'prijs' ? (c.fixedPrice ? leeg(c.contractValue) : leeg(c.pricePerM2)) : k === 'm2' ? !c.fixedPrice && leeg(c.m2) : leeg(c[k])))
    .map(([, l]) => l)

export const ontbrekendeAanvraagVelden = (deal) =>
  Object.entries(AANVRAAG_VELDEN).filter(([k]) => deal[k] == null || String(deal[k]).trim() === '').map(([, l]) => l)
