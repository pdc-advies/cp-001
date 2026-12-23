// Indexering van contractprijzen en het herberekenen van wat al gefactureerd is.
//
// Indexeringsclausule: prijs per m² voor factuurjaar J = basisprijs × index(J − 1) / index(basisjaar).
// Zo sluit de formule aan op de prijzen in Unit4: de prijs voor 2026 is geïndexeerd met het jaargemiddelde van 2025.
// Is het jaargemiddelde nog niet gepubliceerd, dan rekent het portaal met een voorlopig cijfer. Komt later het
// definitieve cijfer, dan levert de herberekening per contract een nabetaling of creditnota op voor Unit4.

export const PEILJAAR_VERSCHIL = 1

export const INDEX_REEKSEN = {
  CPI: { label: 'CPI alle huishoudens', bron: 'CBS 86141NED, 2025 = 100', cbs: true },
  PPI: { label: 'Producentenprijsindex', bron: 'handmatig' },
  PPIB: { label: 'Producentenprijsindex (PPIB)', bron: 'handmatig' },
}

export const INDEX_STATUS = {
  definitief: { label: 'Definitief', className: 'bg-green-50 text-green-700' },
  voorlopig: { label: 'Voorlopig', className: 'bg-amber-50 text-amber-800' },
}

export const CORRECTIE_REDENEN = {
  indexcorrectie: 'Indexcorrectie',
  oppervlaktecorrectie: 'Oppervlaktecorrectie',
  prijscorrectie: 'Prijscorrectie',
  herberekening: 'Herberekening',
  handmatig: 'Handmatige creditnota',
}

// Facturen die al naar Unit4 zijn gegaan: daarop volgt een correctiefactuur, een concept wordt gewoon bijgewerkt
export const VERSTUURD = ['verzonden', 'geboekt', 'betaald']

const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100
const leeg = (v) => v === '' || v == null
export const fmtIndex = (v) => Number(v).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// rows uit de tabel index_cijfers → { CPI: { 2025: { waarde, status, bron } } }
export function indexKaart(rows = []) {
  const kaart = {}
  for (const r of rows) (kaart[r.reeks] ??= {})[r.jaar] = { waarde: r.waarde, status: r.status, bron: r.bron }
  return kaart
}

export const isGeindexeerd = (c) =>
  Boolean(c.indexatie) && !c.fixedPrice && Boolean(c.indexSeries) && !leeg(c.basePricePerM2) && !leeg(c.baseIndexYear)

// Prijs per m² volgens de indexeringsclausule. Geeft null (contract niet geïndexeerd), { error } of de berekening.
export function geindexeerdePrijs(c, jaar, kaart, { ookZonderVinkje = false } = {}) {
  if (!ookZonderVinkje && !isGeindexeerd(c)) return null
  if (c.fixedPrice || !c.indexSeries || leeg(c.basePricePerM2) || leeg(c.baseIndexYear)) return null
  const reeks = c.indexSeries
  const basisJaar = Number(c.baseIndexYear)
  const peiljaar = Number(jaar) - PEILJAAR_VERSCHIL
  const basis = kaart?.[reeks]?.[basisJaar]
  const peil = kaart?.[reeks]?.[peiljaar]
  if (!basis) return { error: `Geen indexcijfer ${reeks} ${basisJaar} (basisjaar) bekend` }
  if (!peil) return { error: `Geen indexcijfer ${reeks} ${peiljaar} bekend` }
  const factor = peil.waarde / basis.waarde
  return {
    reeks,
    basisJaar,
    basisWaarde: basis.waarde,
    basisprijs: Number(c.basePricePerM2),
    peiljaar,
    waarde: peil.waarde,
    status: peil.status,
    factor,
    prijsPerM2: round2(Number(c.basePricePerM2) * factor),
  }
}

// Sluit de formule aan op de prijs die nu op het contract staat? Bepaalt of indexatie veilig aan kan.
export function formuleControle(c, kaart, prijsjaar = new Date().getFullYear()) {
  if (c.fixedPrice) return { state: 'vast', reden: 'Vaste jaarprijs' }
  if (!c.indexSeries || leeg(c.basePricePerM2) || leeg(c.baseIndexYear)) return { state: 'onvolledig', reden: 'Reeks, basisprijs of basisjaar ontbreekt' }
  const g = geindexeerdePrijs(c, prijsjaar, kaart, { ookZonderVinkje: true })
  if (g.error) return { state: 'geen-cijfers', reden: g.error }
  if (leeg(c.pricePerM2)) return { state: 'onvolledig', reden: 'Geen huidige prijs per m²', berekend: g }
  const huidig = Number(c.pricePerM2)
  const afwijking = huidig ? g.prijsPerM2 / huidig - 1 : null
  const sluitAan = Math.abs(g.prijsPerM2 - huidig) <= Math.max(0.011, huidig * 0.005)
  return { state: sluitAan ? 'sluit-aan' : 'wijkt-af', berekend: g, huidig, afwijking }
}

// Toelichting bij een index op een factuurregel, bv. "CPI 2026: 104,63 (voorlopig) / 2015: 74,36"
export const indexTekst = (g) =>
  `${g.reeks} ${g.peiljaar}: ${fmtIndex(g.waarde)}${g.status === 'voorlopig' ? ' (voorlopig)' : ''} / ${g.basisJaar}: ${fmtIndex(g.basisWaarde)}`

// ---- Herberekening -----------------------------------------------------------------------------------------

const dag = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10))

// Waarom wijkt het nieuwe bedrag af van het gefactureerde? Vergelijkt de grondslag op de factuurregel.
function bepaalReden(oud, nieuw) {
  if (!oud) return 'herberekening'
  const oi = oud.index
  const ni = nieuw.index
  if (oi && ni && (oi.waarde !== ni.waarde || oi.peiljaar !== ni.peiljaar)) return 'indexcorrectie'
  if (Boolean(oi) !== Boolean(ni)) return 'indexcorrectie'
  if (Number(oud.m2) !== Number(nieuw.m2)) return 'oppervlaktecorrectie'
  if (Number(oud.prijsPerM2) !== Number(nieuw.prijsPerM2) || Number(oud.jaarprijs) !== Number(nieuw.jaarprijs)) return 'prijscorrectie'
  return 'herberekening'
}

const grondslagVan = (invoice) => invoice.lines?.find((l) => l.grondslag)?.grondslag ?? null

/**
 * Vergelijkt per contractfactuur wat gefactureerd is (plus eerdere correcties) met wat het nu zou zijn.
 * - invoices: alle facturen (contract, correctie, ...) van de betrokken contracten
 * - herbereken(invoice) → { subtotal, lines, grondslag } of { error }: de factuur opnieuw opgebouwd met de huidige gegevens
 * Geeft { voorstellen: [per contract en jaar], concepten: [verouderde concepten], overgeslagen: [...], vastePrijs: [niet vergeleken] }
 */
export function herberekening(invoices, herbereken) {
  const correcties = {}
  const laatsteGrondslag = {}
  // Een handmatige creditnota is een bewuste keuze (korting, fout, beëindiging): de herberekening draait die niet terug
  for (const inv of [...invoices.filter((i) => i.type === 'correctie' && !i.correctie?.handmatig)].sort((a, b) => a.id - b.id)) {
    for (const l of inv.lines) {
      if (!l.factuurId) continue
      correcties[l.factuurId] = round2((correcties[l.factuurId] ?? 0) + l.bedrag)
      if (l.grondslag) laatsteGrondslag[l.factuurId] = l.grondslag
    }
  }
  // Waar de vorige berekening van uitging: de laatste correctie, anders de factuur zelf
  const vorige = (inv) => laatsteGrondslag[inv.id] ?? grondslagVan(inv)

  const groepen = new Map()
  const concepten = []
  const overgeslagen = []
  const vastePrijs = []
  const originelen = invoices.filter((i) => i.type === 'contract' && !i.creditOfId && !i.credited)
  for (const inv of originelen) {
    const opnieuw = herbereken(inv)
    if (!opnieuw || opnieuw.error) {
      if (opnieuw?.error) overgeslagen.push({ invoice: inv, reden: opnieuw.error })
      continue
    }
    // Gemaakt tegen de afgesproken contractprijs, voordat de indexatie aanstond: indexatie aanzetten verandert dat niet
    if (opnieuw.grondslag?.index && !vorige(inv)?.index) {
      vastePrijs.push(inv)
      continue
    }
    const gefactureerd = round2(inv.subtotal + (correcties[inv.id] ?? 0))
    const verschil = round2(opnieuw.subtotal - gefactureerd)
    if (Math.abs(verschil) < 0.01) continue
    const reden = bepaalReden(vorige(inv), opnieuw.grondslag)

    if (!VERSTUURD.includes(inv.status)) {
      // Nog niet bij Unit4: het concept zelf bijwerken, geen correctiefactuur
      if (!correcties[inv.id]) concepten.push({ invoice: inv, nieuw: opnieuw, verschil, reden })
      continue
    }
    const jaar = Number(dag(inv.periodStart).slice(0, 4))
    const key = `${inv.contractId}-${jaar}`
    if (!groepen.has(key)) {
      groepen.set(key, { key, contractId: inv.contractId, contractNumber: inv.contractNumber, customerName: inv.customerName, jaar, regels: [] })
    }
    groepen.get(key).regels.push({ invoice: inv, gefactureerd, nieuw: opnieuw.subtotal, verschil, reden, oud: vorige(inv), grondslag: opnieuw.grondslag, line: opnieuw.lines[0] })
  }

  const voorstellen = [...groepen.values()].map((g) => {
    const verschil = round2(g.regels.reduce((s, r) => s + r.verschil, 0))
    const redenen = [...new Set(g.regels.map((r) => r.reden))]
    return {
      ...g,
      gefactureerd: round2(g.regels.reduce((s, r) => s + r.gefactureerd, 0)),
      nieuw: round2(g.regels.reduce((s, r) => s + r.nieuw, 0)),
      verschil,
      reden: redenen.length === 1 ? redenen[0] : 'herberekening',
      soort: verschil > 0 ? 'nabetaling' : 'creditnota',
    }
  })
  voorstellen.sort((a, b) => a.contractNumber.localeCompare(b.contractNumber) || a.jaar - b.jaar)
  return { voorstellen, concepten, overgeslagen, vastePrijs }
}

// Omschrijving van een correctieregel, bv. "Indexcorrectie Q1 2027: CPI 2026 104,63 (voorlopig) → 104,90"
export function correctieOmschrijving(r) {
  const label = r.invoice.periodLabel
  const oi = r.oud?.index
  const ni = r.grondslag?.index
  if (r.reden === 'indexcorrectie' && ni) {
    const van = oi ? `${fmtIndex(oi.waarde)}${oi.status === 'voorlopig' ? ' (voorlopig)' : ''}` : 'geen index'
    return `Indexcorrectie ${label}: ${ni.reeks} ${ni.peiljaar} ${van} → ${fmtIndex(ni.waarde)}${ni.status === 'voorlopig' ? ' (voorlopig)' : ''}`
  }
  if (r.reden === 'oppervlaktecorrectie' && r.oud) return `Oppervlaktecorrectie ${label}: ${r.oud.m2} m² → ${r.grondslag.m2} m²`
  return `${CORRECTIE_REDENEN[r.reden]} ${label}`
}

// Regels en totalen van de correctiefactuur voor één voorstel
export function correctieFactuur(voorstel) {
  const lines = voorstel.regels.map((r) => {
    const btwPct = r.line?.btwPct ?? r.invoice.lines?.[0]?.btwPct ?? 0
    return {
      code: 'CORRECTIE',
      omschrijving: correctieOmschrijving(r),
      grootboek: r.invoice.lines?.[0]?.grootboek ?? r.line?.grootboek,
      jaarbedrag: r.line?.jaarbedrag ?? null,
      bedrag: r.verschil,
      btwPct,
      btw: round2((r.verschil * btwPct) / 100),
      factuurId: r.invoice.id,
      gefactureerd: r.gefactureerd,
      opnieuwBerekend: r.nieuw,
      reden: r.reden,
      grondslag: r.grondslag,
    }
  })
  const subtotal = round2(lines.reduce((s, l) => s + l.bedrag, 0))
  const vatAmount = round2(lines.reduce((s, l) => s + l.btw, 0))
  const index = voorstel.regels.map((r) => r.grondslag?.index).find(Boolean)
  const oudIndex = voorstel.regels.map((r) => r.oud?.index).find(Boolean)
  return {
    lines,
    subtotal,
    vatAmount,
    total: round2(subtotal + vatAmount),
    correctie: {
      reden: voorstel.reden,
      soort: voorstel.soort,
      jaar: voorstel.jaar,
      originelen: voorstel.regels.map((r) => r.invoice.id),
      index: index
        ? { reeks: index.reeks, peiljaar: index.peiljaar, oud: oudIndex?.waarde ?? null, oudStatus: oudIndex?.status ?? null, nieuw: index.waarde, nieuwStatus: index.status }
        : null,
    },
  }
}
