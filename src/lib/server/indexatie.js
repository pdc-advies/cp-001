import { prisma } from '@/lib/prisma'
import { buildInvoice, periodsFor } from '@/lib/invoicing'
import { INDEX_REEKSEN, correctieFactuur, formuleControle, herberekening, indexKaart } from '@/lib/indexatie'
import { contractDates } from '@/lib/server/invoices'

const fail = (status, error) => ({ status, body: { error } })
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100
const day = (d) => (d ? d.toISOString().slice(0, 10) : null)

export const loadIndexen = async () => indexKaart(await prisma.indexCijfer.findMany())

// Eén indexcijfer vastleggen; de vorige waarde blijft bewaard zodat zichtbaar is wat er veranderde
async function bewaar({ reeks, jaar, waarde, status, bron }, user, { overschrijfHandmatig = true } = {}) {
  const bestaand = await prisma.indexCijfer.findUnique({ where: { reeks_jaar: { reeks, jaar } } })
  if (bestaand && bestaand.waarde === waarde && bestaand.status === status) return 'ongewijzigd'
  if (bestaand && !overschrijfHandmatig && bestaand.bron === 'handmatig') return 'handmatig'
  const data = { waarde, status, bron, bijgewerktDoor: user }
  if (bestaand) {
    await prisma.indexCijfer.update({ where: { id: bestaand.id }, data: { ...data, vorigeWaarde: bestaand.waarde, vorigeStatus: bestaand.status } })
    return 'bijgewerkt'
  }
  await prisma.indexCijfer.create({ data: { reeks, jaar, ...data } })
  return 'nieuw'
}

export async function saveIndexCijfer(body, user) {
  const reeks = String(body.reeks ?? '').trim().toUpperCase()
  const jaar = Number(body.jaar)
  const waarde = Number(body.waarde)
  if (!reeks) return fail(400, 'Kies een reeks')
  if (!Number.isInteger(jaar) || jaar < 1950 || jaar > 2100) return fail(400, 'Ongeldig jaar')
  if (!(waarde > 0)) return fail(400, 'Vul een indexcijfer groter dan 0 in')
  const status = body.status === 'voorlopig' ? 'voorlopig' : 'definitief'
  const result = await bewaar({ reeks, jaar, waarde, status, bron: 'handmatig' }, user)
  return { status: 200, body: { result } }
}

// ---- CBS --------------------------------------------------------------------------------------------------

const CBS = 'https://opendata.cbs.nl/ODataApi/odata'
const ALLE_BESTEDINGEN = "Bestedingscategorieen eq 'T001112  '"

async function cbs(tabel, pad) {
  const res = await fetch(`${CBS}/${tabel}/${pad}${pad.includes('?') ? '&' : '?'}$format=json`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`CBS ${tabel} gaf HTTP ${res.status}`)
  return (await res.json()).value
}

// CPI-jaargemiddelden van het CBS (2025 = 100). Vóór 2010 uit de oude reeks (2015 = 100), omgerekend.
// Voor het lopende jaar, zolang het jaargemiddelde er niet is: het gemiddelde van de maanden tot nu toe, voorlopig.
export async function cbsOphalen(user) {
  const filter = encodeURIComponent(ALLE_BESTEDINGEN)
  const [nieuw, perioden, oud] = await Promise.all([
    cbs('86141NED', `TypedDataSet?$filter=${filter}&$select=Perioden,CPI_1`),
    cbs('86141NED', 'Perioden?$select=Key,Status'),
    cbs('83131NED', `TypedDataSet?$filter=${filter} and substringof('JJ',Perioden)&$select=Perioden,CPI_1`),
  ])
  const statusVan = Object.fromEntries(perioden.map((p) => [p.Key.trim(), p.Status]))
  const cijfers = []
  const jaren = new Map()
  for (const r of nieuw) {
    const key = r.Perioden.trim()
    if (r.CPI_1 == null) continue
    if (key.endsWith('JJ00')) {
      jaren.set(Number(key.slice(0, 4)), true)
      cijfers.push({ jaar: Number(key.slice(0, 4)), waarde: r.CPI_1, status: statusVan[key] === 'Definitief' ? 'definitief' : 'voorlopig', bron: INDEX_REEKSEN.CPI.bron })
    }
  }
  // Omrekenen oude reeks: 2015 = 100 → 2025 = 100 via het jaar 2015 in beide reeksen
  const oud2015 = oud.find((r) => r.Perioden.startsWith('2015'))?.CPI_1
  const nieuw2015 = cijfers.find((c) => c.jaar === 2015)?.waarde
  if (oud2015 && nieuw2015) {
    for (const r of oud) {
      const jaar = Number(r.Perioden.slice(0, 4))
      if (jaren.has(jaar) || r.CPI_1 == null) continue
      cijfers.push({ jaar, waarde: round2((r.CPI_1 * nieuw2015) / oud2015), status: 'definitief', bron: 'CBS 83131NED (2015 = 100), omgerekend naar 2025 = 100' })
    }
  }
  // Voorlopig jaarcijfer voor het lopende jaar
  const maanden = nieuw.filter((r) => /MM\d\d$/.test(r.Perioden.trim()) && r.CPI_1 != null).map((r) => ({ key: r.Perioden.trim(), waarde: r.CPI_1 }))
  const laatste = maanden.at(-1)
  if (laatste) {
    const jaar = Number(laatste.key.slice(0, 4))
    const ditJaar = maanden.filter((m) => m.key.startsWith(`${jaar}MM`))
    if (!jaren.has(jaar) && ditJaar.length) {
      const maand = Number(laatste.key.slice(6, 8))
      const naam = new Date(Date.UTC(jaar, maand - 1, 1)).toLocaleDateString('nl-NL', { month: 'long', timeZone: 'UTC' })
      cijfers.push({
        jaar,
        waarde: round2(ditJaar.reduce((s, m) => s + m.waarde, 0) / ditJaar.length),
        status: 'voorlopig',
        bron: `CBS 86141NED, schatting: gemiddelde januari t/m ${naam} ${jaar}`,
        schatting: true,
      })
    }
  }

  const telling = { nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, handmatig: 0 }
  for (const c of cijfers.sort((a, b) => a.jaar - b.jaar)) {
    // Een schatting overschrijft geen handmatig vastgelegd cijfer; een CBS-jaarcijfer wel
    const r = await bewaar({ reeks: 'CPI', ...c }, user, { overschrijfHandmatig: !c.schatting })
    telling[r]++
  }
  return { status: 200, body: { ...telling, laatsteMaand: laatste?.key ?? null, jaren: cijfers.length } }
}

// ---- Contracten ------------------------------------------------------------------------------------------

export async function contractOverzicht(prijsjaar) {
  const [contracten, kaart] = await Promise.all([
    prisma.contract.findMany({
      where: { status: { not: 'expired' } },
      select: { id: true, contractNumber: true, customerName: true, status: true, indexatie: true, fixedPrice: true, m2: true, pricePerM2: true, basePricePerM2: true, baseIndexYear: true, indexSeries: true },
      orderBy: { contractNumber: 'asc' },
    }),
    loadIndexen(),
  ])
  const rows = contracten.map((c) => {
    const controle = formuleControle(c, kaart, prijsjaar)
    return { ...c, controle: { state: controle.state, reden: controle.reden ?? null, berekend: controle.berekend?.prijsPerM2 ?? null, afwijking: controle.afwijking ?? null, index: controle.berekend ?? null } }
  })
  return { status: 200, body: { prijsjaar, rows } }
}

export async function indexatieAanzetten({ ids, aan = true }, user, prijsjaar) {
  const lijst = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger)
  if (!lijst.length) return fail(400, 'Geen contracten gekozen')
  const [contracten, kaart] = await Promise.all([prisma.contract.findMany({ where: { id: { in: lijst }, indexatie: !aan } }), loadIndexen()])
  // Aanzetten mag alleen als de clausule compleet is (reeks, basisprijs, basisjaar en cijfers)
  const geschikt = aan ? contracten.filter((c) => ['sluit-aan', 'wijkt-af'].includes(formuleControle(c, kaart, prijsjaar).state)) : contracten
  if (!geschikt.length) return { status: 200, body: { gewijzigd: 0 } }
  await prisma.$transaction([
    prisma.contract.updateMany({ where: { id: { in: geschikt.map((c) => c.id) } }, data: { indexatie: aan } }),
    prisma.contractChange.createMany({
      data: geschikt.map((c) => ({ contractId: c.id, contractNumber: c.contractNumber, field: 'indexatie', oldValue: String(!aan), newValue: String(aan), source: 'indexatie', changedBy: user })),
    }),
    prisma.contractNote.createMany({
      data: geschikt.map((c) => ({
        contractId: c.id,
        author: user,
        text: aan
          ? `Indexatie aangezet: prijs per m² = basisprijs € ${c.basePricePerM2} × ${c.indexSeries}(jaar − 1) / ${c.indexSeries} ${c.baseIndexYear}.`
          : 'Indexatie uitgezet: de vaste prijs per m² op het contract geldt weer.',
      })),
    }),
  ])
  return { status: 200, body: { gewijzigd: geschikt.length } }
}

// ---- Herberekening ---------------------------------------------------------------------------------------

async function context() {
  const [invoices, kaart, btw] = await Promise.all([
    prisma.invoice.findMany({ where: { type: { in: ['contract', 'correctie'] } }, orderBy: { id: 'asc' } }),
    loadIndexen(),
    prisma.btwCode.findMany(),
  ])
  const ids = [...new Set(invoices.map((i) => i.contractId))]
  const contracten = Object.fromEntries((await prisma.contract.findMany({ where: { id: { in: ids } } })).map((c) => [c.id, c]))
  const btwPct = Object.fromEntries(btw.map((b) => [b.code, b.percentage]))

  // De factuur opnieuw opbouwen met de huidige contractgegevens en indexcijfers
  const herbereken = (inv) => {
    const c = contracten[inv.contractId]
    if (!c) return { error: 'Contract bestaat niet meer' }
    const start = day(inv.periodStart)
    const period = periodsFor(inv.frequency, Number(start.slice(0, 4))).find((p) => p.start === start)
    if (!period) return { error: `Periode ${inv.periodLabel} niet te herleiden` }
    const pct = inv.lines?.[0]?.btwPct ?? btwPct[c.btwCode]
    return buildInvoice(contractDates(c), period, pct, kaart)
  }
  return { invoices, herbereken, contracten }
}

const zonderZwaar = (r) => ({ ...r, invoice: { id: r.invoice.id, periodLabel: r.invoice.periodLabel, status: r.invoice.status, subtotal: r.invoice.subtotal, unit4Number: r.invoice.unit4Number } })

export async function herberekeningOverzicht() {
  const { invoices, herbereken } = await context()
  const r = herberekening(invoices, herbereken)
  return {
    status: 200,
    body: {
      voorstellen: r.voorstellen.map((v) => ({ ...v, regels: v.regels.map(zonderZwaar) })),
      concepten: r.concepten.map((c) => ({ ...zonderZwaar(c), nieuw: { subtotal: c.nieuw.subtotal }, contractNumber: c.invoice.contractNumber })),
      overgeslagen: r.overgeslagen.map((o) => ({ id: o.invoice.id, contractNumber: o.invoice.contractNumber, periodLabel: o.invoice.periodLabel, reden: o.reden })),
      vastePrijs: r.vastePrijs.length,
      gecontroleerd: invoices.filter((i) => i.type === 'contract').length - r.vastePrijs.length,
    },
  }
}

// Maakt een correctiefactuur (concept) per voorgesteld contract en jaar; keys = welke voorstellen (leeg = alle)
export async function correctiesMaken({ keys } = {}, user) {
  const { invoices, herbereken, contracten } = await context()
  const { voorstellen } = herberekening(invoices, herbereken)
  const gekozen = Array.isArray(keys) && keys.length ? voorstellen.filter((v) => keys.includes(v.key)) : voorstellen
  const gemaakt = []
  for (const v of gekozen) {
    const f = correctieFactuur(v)
    const eerste = v.regels[0].invoice
    const c = contracten[v.contractId]
    const customer = c?.debiteurnummer ? await prisma.customer.findFirst({ where: { debiteurnummer: c.debiteurnummer } }) : null
    const starts = v.regels.map((r) => r.invoice.periodStart.getTime())
    const ends = v.regels.map((r) => r.invoice.periodEnd.getTime())
    const soort = v.soort === 'nabetaling' ? 'nabetaling' : 'creditnota'
    const invoice = await prisma.invoice.create({
      data: {
        contractId: v.contractId,
        type: 'correctie',
        correctie: f.correctie,
        contractNumber: v.contractNumber,
        debiteurnummer: c?.debiteurnummer ?? eerste.debiteurnummer,
        customerName: customer?.name ?? eerste.customerName,
        customerReference: eerste.customerReference,
        frequency: eerste.frequency,
        periodLabel: `${f.correctie.reden === 'indexcorrectie' ? 'Indexcorrectie' : 'Correctie'} ${v.jaar} (${soort})`,
        periodStart: new Date(Math.min(...starts)),
        periodEnd: new Date(Math.max(...ends)),
        lines: f.lines,
        subtotal: f.subtotal,
        vatAmount: f.vatAmount,
        total: f.total,
        createdBy: user,
      },
    })
    await prisma.contractNote.create({
      data: {
        contractId: v.contractId,
        author: user,
        text: `${soort === 'nabetaling' ? 'Nabetaling' : 'Creditnota'} ${v.jaar} aangemaakt (concept): gefactureerd € ${v.gefactureerd.toFixed(2)}, opnieuw berekend € ${v.nieuw.toFixed(2)}, verschil € ${v.verschil.toFixed(2)} excl. BTW.`,
      },
    })
    gemaakt.push(invoice.id)
  }
  return { status: 201, body: { gemaakt: gemaakt.length, ids: gemaakt } }
}

// Concepten die nog niet bij Unit4 zijn: opnieuw opbouwen met de huidige cijfers
export async function conceptenBijwerken() {
  const { invoices, herbereken } = await context()
  const { concepten } = herberekening(invoices, herbereken)
  for (const c of concepten) {
    const n = c.nieuw
    await prisma.invoice.update({ where: { id: c.invoice.id }, data: { lines: n.lines, subtotal: n.subtotal, vatAmount: n.vatAmount, total: n.total } })
  }
  return { status: 200, body: { bijgewerkt: concepten.length } }
}
