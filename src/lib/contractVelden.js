// Leesbare namen en weergave van contractvelden, voor de wijzigingshistorie
export const VELD_LABELS = {
  _aangemaakt: 'Contract aangemaakt',
  _verwijderd: 'Contract verwijderd',
  contractNumber: 'Contractnummer',
  customerName: 'Klantnaam',
  debiteurnummer: 'Debiteurnummer',
  kostenplaats: 'Kostenplaats',
  description: 'Omschrijving',
  startDate: 'Startdatum',
  endDate: 'Einddatum',
  contractValue: 'Contractwaarde',
  m2: 'Oppervlakte (m²)',
  pricePerM2: 'Prijs per m²',
  priceIndex: 'Index factor',
  basePricePerM2: 'Basisprijs per m²',
  baseIndexYear: 'Basisjaar index',
  indexSeries: 'Indexreeks',
  indexatie: 'Indexatie',
  contractType: 'Type contract',
  invoiceFrequency: 'Frequentie',
  manager: 'Manager',
  invoiceStartDate: 'Afwijkende ingangsdatum factuur',
  invoiceEndDate: 'Afwijkende einddatum factuur',
  invoiceDateReason: 'Reden afwijkende factuurdatums',
  kadastrale: 'Kadastrale notatie',
  grootboekNieuw: 'Grootboek nieuw',
  grootboekOud: 'Grootboek oud',
  btwCode: 'BTW code',
  invoiceRef: 'Referentie factuur',
  fixedPrice: 'Vaste prijs',
  status: 'Status',
  onHold: 'Facturatie on hold',
  onHoldReason: 'Reden on hold',
  vervolgStatus: 'Gebied na afloop',
  gereserveerdVoor: 'Gereserveerd voor',
  notes: 'Eerdere notitie',
  kadastraalInkomen: 'Kadastraal inkomen',
  ovGemeente: 'Gemeente (OV)',
  ovProvincie: 'Provincie (OV)',
  ovOpcentiemenGemeente: 'Opcentiemen gemeente',
  ovOpcentiemenProvincie: 'Opcentiemen provincie',
  wozWaarde: 'WOZ-waarde',
  ozbTarief: 'OZB-tarief',
}

export const BRON_LABELS = {
  formulier: 'Contractformulier',
  kaart: 'Kaart',
  klantwijziging: 'Klant wijzigen',
  import: 'Excel-import',
  indexatie: 'Indexatie',
  verwijderd: 'Verwijderen',
  proces: 'Contractproces',
  crm: 'Dynamics 365 (CRM)',
}

const STATUS = { draft: 'Concept', active: 'Actief', expired: 'Verlopen' }
const DATUM = new Set(['startDate', 'endDate', 'invoiceStartDate', 'invoiceEndDate'])
const BEDRAG = new Set(['contractValue', 'pricePerM2', 'basePricePerM2', 'kadastraalInkomen', 'wozWaarde'])

// Opgeslagen waarde (tekst) zoals de gebruiker hem leest
export function veldWaarde(field, v) {
  if (v == null || v === '') return '—'
  if (v === 'true') return 'Ja'
  if (v === 'false') return 'Nee'
  if (field === 'status') return STATUS[v] ?? v
  if (DATUM.has(field)) return v.split('-').reverse().join('-')
  if (BEDRAG.has(field) && !isNaN(Number(v))) return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(Number(v))
  if (field === 'm2' && !isNaN(Number(v))) return new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(Number(v))
  return v
}
