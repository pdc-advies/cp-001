import { prisma } from '@/lib/prisma'
import { STAPPEN, ROLLEN, FACTUURPERIODES, EINDSTAPPEN, ontbrekendeAanvraagVelden, ontbrekendeContractVelden } from '@/lib/proces/definitie'
import { stamVoor, volgendNummer } from '@/lib/contractNumbering'
import { aangemaakt, verwijderd, verschillen } from '@/lib/server/contractHistory'
import { isDemo } from '@/lib/demo'
import { afdelingen } from '@/lib/server/afdelingen'
import { stuurMail } from '@/lib/server/mail'
import { stuurTeams } from '@/lib/server/teams'
import { ENDPOINTS, RICHTING } from '@/lib/server/messages'

// Fout die als 400 met uitleg naar de gebruiker gaat
export class ProcesFout extends Error {}
const fout = (m) => { throw new ProcesFout(m) }

// Bij de start van deze stappen krijgt de ontvangende afdeling een melding (Teams + e-mail)
const MELDING_BIJ_START = {
  juridisch: ['legal'], ontbrekend: ['commercie'], beoordelen: ['commercie'], notaris: ['notaris'], debiteur: ['finance'],
  vervolg_besluit: ['commercie'], vervolg_juridisch: ['legal'], vervolg_finance: ['finance'],
}

const rolLabel = (r) => ROLLEN[r]?.label ?? r
// Melding aan een afdeling: e-mail naar de mailbox en, als ingesteld, een bericht in het Teams-kanaal
const melding = (p, stap, rol, tekst, door) => ({ stap, soort: 'melding', rol, tekst: `Melding aan ${rolLabel(rol)}: ${tekst}`, door })

// Bron van het proces: een CRM-deal (simulatie) of een conceptcontract (contractaanvraag in het portaal)
export const kop = (p) => (p.deal ? `${p.deal.dealNummer} (${p.deal.klantNaam ?? 'klant'})` : `${p.contract.contractNumber} (${p.contract.customerName})`)
const ontbreekt = (p) => (p.deal ? ontbrekendeAanvraagVelden(p.deal) : ontbrekendeContractVelden(p.contract))
const waar = (p) => (p.deal ? 'in CRM' : 'in het contract')
export const jaarwaardeContract = (c) => (c.fixedPrice ? c.contractValue : c.m2 != null && c.pricePerM2 != null ? Math.round(c.m2 * c.pricePerM2 * 100) / 100 : c.contractValue) ?? 0
const basis = (p) => p.deal
  ? { land: p.deal.land, jaar: p.deal.startDatum?.getFullYear(), jaarwaarde: Math.round((p.deal.m2 ?? 0) * (p.deal.prijsPerM2 ?? 0) * 100) / 100 }
  : { land: p.gegevens.land, jaar: p.contract.startDate?.getFullYear(), jaarwaarde: jaarwaardeContract(p.contract) }

export async function volgendDealNummer(tx = prisma) {
  const jaar = new Date().getFullYear()
  const laatste = await tx.crmDeal.findFirst({ where: { dealNummer: { startsWith: `OPP-${jaar}-` } }, orderBy: { dealNummer: 'desc' } })
  const n = laatste ? Number(laatste.dealNummer.split('-')[2]) + 1 : 1
  return `OPP-${jaar}-${String(n).padStart(4, '0')}`
}

// Proces naar een volgende stap; meldingen volgens de spelregels
async function naarStap(tx, proces, stap, door, extra = []) {
  const events = [...extra, { stap, soort: 'stap', rol: STAPPEN[stap].rol, tekst: `Stap gestart: ${STAPPEN[stap].label}`, door }]
  for (const rol of MELDING_BIJ_START[stap] ?? []) events.push(melding(proces, stap, rol, `nieuwe taak "${STAPPEN[stap].label}" voor ${kop(proces)}`, 'systeem'))
  await tx.procesGebeurtenis.createMany({ data: events.map((e) => ({ ...e, procesId: proces.id })) })
  return tx.contractProces.update({ where: { id: proces.id }, data: { stap, stapSinds: new Date() } })
}

// Deal gewonnen in CRM → contractaanvraag in het contractenportaal
export async function startProces(dealId, door) {
  return prisma.$transaction(async (tx) => {
    const deal = await tx.crmDeal.findUnique({ where: { id: dealId }, include: { proces: true } })
    if (!deal) fout('Deal niet gevonden')
    if (deal.proces) fout('Voor deze deal loopt al een contractproces')
    if (deal.fase !== 'onderhandeling') fout('Alleen een deal in onderhandeling kan worden gewonnen')
    await tx.crmDeal.update({ where: { id: dealId }, data: { fase: 'gewonnen' } })
    const proces = await tx.contractProces.create({ data: { dealId, stap: 'onderhandelen' }, include: { deal: true, contract: true } })
    await tx.procesGebeurtenis.create({ data: { procesId: proces.id, stap: 'onderhandelen', soort: 'crm', rol: 'commercie', tekst: `Deal ${deal.dealNummer} gewonnen in CRM; afspraken vastgelegd`, door } })
    return naarStap(tx, proces, 'aanvraag', door)
  })
}

const openAanvraag = (p) => (p.gegevens?.debiteurAanvraag?.status === 'ontvangen' ? p.gegevens.debiteurAanvraag : null)

// Debiteur bestaat in Unit4: klant in de klantenlijst, aanvraag afgehandeld, proces naar de financiële gegevens
async function debiteurAangemaakt(tx, p, aanvraagId, debiteurnummer, door, viaUnit4) {
  const a = await tx.unit4DebiteurAanvraag.findUnique({ where: { id: aanvraagId } })
  if (!a || a.status !== 'ontvangen') fout('Deze debiteuraanvraag is al afgehandeld')
  const d = a.payload
  const bestaand = await tx.customer.findUnique({ where: { debiteurnummer } })
  if (bestaand && bestaand.name.trim().toLowerCase() !== d.naam.trim().toLowerCase()) fout(`Debiteurnummer ${debiteurnummer} is al in gebruik voor ${bestaand.name}`)
  const klant = bestaand ?? await tx.customer.create({ data: { debiteurnummer, name: d.naam, address: d.adres, city: d.plaats, kvkKbo: d.kvkKbo, email: d.email, notes: `Aangemaakt via debiteuraanvraag ${a.id} (${d.referentie})` } })
  await tx.unit4DebiteurAanvraag.update({ where: { id: a.id }, data: { status: 'aangemaakt', debiteurnummer, behandeldDoor: door, behandeldOp: new Date() } })
  await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteurAanvraag: { ...p.gegevens.debiteurAanvraag, status: 'aangemaakt', debiteurnummer }, debiteur: { soort: 'nieuw', debiteurnummer, naam: klant.name } } } })
  return naarStap(tx, p, 'financieel', door, [{ stap: 'debiteur', soort: viaUnit4 ? 'systeem' : 'stap', rol: 'finance', tekst: viaUnit4 ? `Unit4 meldt: debiteur ${debiteurnummer} ${klant.name} aangemaakt` : `Debiteur ${debiteurnummer} ${klant.name} in Unit4 aangemaakt en vastgelegd`, door }])
}

// Unit4 (simulatie) handelt een debiteuraanvraag af en meldt de uitkomst terug aan het portaal
export async function unit4DebiteurBehandelen(aanvraagId, { actie, debiteurnummer, reden }, door) {
  return prisma.$transaction(async (tx) => {
    const a = await tx.unit4DebiteurAanvraag.findUnique({ where: { id: aanvraagId } })
    if (!a) fout('Aanvraag niet gevonden')
    if (a.status !== 'ontvangen') fout('Deze aanvraag is al afgehandeld')
    const p = await tx.contractProces.findUnique({ where: { id: a.procesId }, include: { deal: true, contract: true } })
    if (!p || p.stap !== 'debiteur' || p.gegevens?.debiteurAanvraag?.id !== a.id) fout('Het contractproces wacht niet (meer) op deze aanvraag')
    if (actie === 'aanmaken') {
      const nummer = String(debiteurnummer ?? '').trim() || await volgendDebiteurnummer(tx)
      await tx.interfaceMessage.create({ data: { direction: RICHTING.naarCp001, operation: 'debiteur-status', method: 'POST', endpoint: ENDPOINTS.debiteurStatus, payload: { aanvraagId: a.id, status: 'aangemaakt', debiteurnummer: nummer }, response: { ok: true }, httpStatus: 200 } })
      return debiteurAangemaakt(tx, p, a.id, nummer, door, true)
    }
    if (actie !== 'afwijzen') fout('Onbekende actie')
    const r = tekst(reden, 'de reden van afwijzing')
    await tx.unit4DebiteurAanvraag.update({ where: { id: a.id }, data: { status: 'afgewezen', reden: r, behandeldDoor: door, behandeldOp: new Date() } })
    await tx.interfaceMessage.create({ data: { direction: RICHTING.naarCp001, operation: 'debiteur-status', method: 'POST', endpoint: ENDPOINTS.debiteurStatus, payload: { aanvraagId: a.id, status: 'afgewezen', reden: r }, response: { ok: true }, httpStatus: 200 } })
    await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteurAanvraag: { ...p.gegevens.debiteurAanvraag, status: 'afgewezen', reden: r } } } })
    await tx.procesGebeurtenis.createMany({ data: [
      { procesId: p.id, stap: 'debiteur', soort: 'systeem', rol: 'finance', tekst: `Unit4 wees de debiteuraanvraag af: ${r}`, door },
      { procesId: p.id, ...melding(p, 'debiteur', 'finance', `debiteuraanvraag voor ${kop(p)} afgewezen door Unit4 (${r}); kies een bestaande debiteur of vraag opnieuw aan`, 'systeem') },
    ] })
    return p
  })
}

// Volgend vrij numeriek debiteurnummer (simulatie van de nummering in Unit4)
async function volgendDebiteurnummer(tx) {
  const nummers = (await tx.customer.findMany({ select: { debiteurnummer: true } })).map((k) => k.debiteurnummer).filter((n) => /^\d+$/.test(n))
  const max = nummers.reduce((m, n) => Math.max(m, Number(n)), 0)
  return String(max + 1).padStart(Math.max(5, ...nummers.map((n) => n.length)), '0')
}

const tekst = (v, wat) => (String(v ?? '').trim() || fout(`Vul ${wat} in`))
const getal = (v) => (v === '' || v == null ? null : Number(v))

// Acties per stap: (tx, proces, input, door) → volgende stap of afgerond
const ACTIES = {
  aanvraag: {
    naar_legal: async (tx, p, i, door) => {
      const mist = ontbreekt(p)
      if (mist.length) fout(`De aanvraag is niet compleet. Vul eerst ${waar(p)} aan: ${mist.join(', ')}`)
      return naarStap(tx, p, 'juridisch', door, [{ stap: 'aanvraag', soort: 'stap', rol: 'commercie', tekst: 'Contractaanvraag compleet en naar Legal gestuurd', door }])
    },
  },
  juridisch: {
    compleet: (tx, p, i, door) => naarStap(tx, p, 'basiscontract', door, [{ stap: 'juridisch', soort: 'beslissing', rol: 'legal', tekst: 'Informatie compleet? Ja', door }]),
    onvolledig: (tx, p, i, door) => naarStap(tx, p, 'ontbrekend', door, [{ stap: 'juridisch', soort: 'beslissing', rol: 'legal', tekst: `Informatie compleet? Nee — ontbreekt: ${tekst(i.toelichting, 'wat er ontbreekt')}`, door }]),
  },
  ontbrekend: {
    aangeleverd: async (tx, p, i, door) => {
      const mist = ontbreekt(p)
      if (mist.length) fout(`Vul eerst ${waar(p)} aan: ${mist.join(', ')}`)
      return naarStap(tx, p, 'juridisch', door, [{ stap: 'ontbrekend', soort: 'stap', rol: 'commercie', tekst: `Ontbrekende informatie aangeleverd: ${tekst(i.toelichting, 'wat je hebt aangeleverd')}`, door }])
    },
  },
  basiscontract: {
    gereed: (tx, p, i, door) => naarStap(tx, p, 'beoordelen', door, [{ stap: 'basiscontract', soort: 'stap', rol: 'legal', tekst: 'Basiscontract gereed gemeld', door }]),
  },
  beoordelen: {
    aanpassen: (tx, p, i, door) => naarStap(tx, p, 'juridisch', door, [{ stap: 'beoordelen', soort: 'beslissing', rol: 'commercie', tekst: `Akkoord? Nee — aanpassen: ${tekst(i.toelichting, 'wat er aangepast moet worden')}`, door }]),
    akkoord: async (tx, p, i, door) => {
      if (!['docusign', 'notaris'].includes(i.handtekening)) fout('Kies hoe er ondertekend wordt: DocuSign of natte handtekening via de notaris')
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, handtekening: i.handtekening } } })
      return naarStap(tx, p, i.handtekening, door, [{ stap: 'beoordelen', soort: 'beslissing', rol: 'commercie', tekst: `Akkoord? Ja. Soort ondertekening: ${i.handtekening === 'docusign' ? 'DocuSign' : 'natte handtekening via de notaris'}`, door }])
    },
  },
  docusign: {
    getekend: async (tx, p, i, door) => {
      if (!i.klant || !i.nsp) fout('Zowel de klant als NSP moet getekend hebben')
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, docusign: { klant: true, nsp: true, op: new Date().toISOString() } } } })
      return naarStap(tx, p, 'debiteur', door, [{ stap: 'docusign', soort: 'systeem', rol: 'commercie', tekst: p.dealId ? 'DocuSign bevestigt: getekend door klant en NSP (simulatie)' : 'Ondertekening door klant en NSP geregistreerd (DocuSign nog zonder koppeling)', door }])
    },
  },
  notaris: {
    akte: async (tx, p, i, door) => {
      const link = String(i.link ?? '').trim() || null
      if (link && !/^https:\/\/\S+$/.test(link)) fout('De link naar de akte moet een https-adres zijn')
      const akte = { datum: tekst(i.datum, 'de datum van de akte'), nummer: tekst(i.nummer, 'het aktenummer'), link }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, akte } } })
      const waar = i.sharepoint ? ' en opgeslagen in SharePoint' : link ? ' met link naar het archief' : p.dealId ? ' (SharePoint, simulatie)' : ''
      return naarStap(tx, p, 'debiteur', door, [{ stap: 'notaris', soort: 'stap', rol: 'notaris', tekst: `Getekende akte ${akte.nummer} van ${akte.datum} ontvangen${waar}`, door }])
    },
  },
  debiteur: {
    bestaand: async (tx, p, i, door) => {
      const klant = await tx.customer.findUnique({ where: { debiteurnummer: tekst(i.debiteurnummer, 'het debiteurnummer') } })
      if (!klant) fout(`Debiteur ${i.debiteurnummer} bestaat niet in Unit4 (klantenlijst)`)
      const open = openAanvraag(p)
      if (open) await tx.unit4DebiteurAanvraag.update({ where: { id: open.id }, data: { status: 'afgewezen', reden: 'Ingetrokken: bestaande debiteur gekozen', behandeldDoor: door, behandeldOp: new Date() } })
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteurAanvraag: open ? { ...open, status: 'ingetrokken' } : p.gegevens.debiteurAanvraag, debiteur: { soort: 'bestaand', debiteurnummer: klant.debiteurnummer, naam: klant.name } } } })
      return naarStap(tx, p, 'financieel', door, [{ stap: 'debiteur', soort: 'stap', rol: 'finance', tekst: `Debiteur gecontroleerd: ${klant.debiteurnummer} ${klant.name}`, door }])
    },
    // PROC-09: aanvraag nieuwe debiteur naar Unit4; het proces wacht tot Unit4 de debiteur aanmaakt of afwijst
    aanvragen: async (tx, p, i, door) => {
      if (openAanvraag(p)) fout('Er loopt al een debiteuraanvraag bij Unit4')
      const payload = {
        naam: tekst(i.naam, 'de naam van de nieuwe debiteur'),
        adres: String(i.adres ?? '').trim() || null, plaats: String(i.plaats ?? '').trim() || null,
        kvkKbo: String(i.kvkKbo ?? '').trim() || null, email: String(i.email ?? '').trim() || null,
        land: basis(p).land ?? null, bron: p.dealId ? 'CRM' : 'Contractenportaal', referentie: kop(p),
      }
      if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) fout('Het e-mailadres van de debiteur is ongeldig')
      const a = await tx.unit4DebiteurAanvraag.create({ data: { procesId: p.id, payload } })
      await tx.interfaceMessage.create({ data: { direction: RICHTING.naarUnit4, operation: 'debiteur-aanvraag', method: 'POST', endpoint: ENDPOINTS.debiteurAanvraag, payload, response: { aanvraagId: a.id, status: 'ontvangen' }, httpStatus: 202 } })
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteurAanvraag: { id: a.id, naam: payload.naam, status: 'ontvangen', op: a.createdAt } } } })
      await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'debiteur', soort: 'systeem', rol: 'finance', tekst: `Aanvraag nieuwe debiteur "${payload.naam}" naar Unit4 gestuurd (aanvraag ${a.id}); wacht op het debiteurnummer`, door } })
      return p
    },
    // Zonder Unit4-koppeling: Finance maakt de debiteur in Unit4 aan en legt het nummer hier vast
    ingevoerd: async (tx, p, i, door) => {
      const open = openAanvraag(p) ?? fout('Er is geen openstaande debiteuraanvraag')
      return debiteurAangemaakt(tx, p, open.id, tekst(i.debiteurnummer, 'het debiteurnummer'), door, false)
    },
  },
  financieel: {
    vastleggen: async (tx, p, i, door) => {
      if (!FACTUURPERIODES.includes(i.factuurperiode)) fout('Kies de factuurperiode')
      const btwCode = tekst(i.btwCode, 'de BTW code')
      if (!(await tx.btwCode.findUnique({ where: { code: btwCode } }))) fout(`BTW code ${btwCode} bestaat niet onder BTW Codes`)
      const b = basis(p)
      const s = stamVoor({ land: b.land, code: i.nummerCode, jaar: b.jaar })
      if (s.error) fout(`Contractnummer: ${s.error}`)
      const financieel = {
        contractWaarde: getal(i.contractWaarde) ?? b.jaarwaarde,
        factuurperiode: i.factuurperiode, btwCode, nummerCode: String(i.nummerCode).trim().toUpperCase(),
        bankgarantie: getal(i.bankgarantie), verplichtingen: String(i.verplichtingen ?? '').trim() || null,
      }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, financieel } } })
      return naarStap(tx, p, 'factuurinfo', door, [{ stap: 'financieel', soort: 'stap', rol: 'finance', tekst: `Financiële gegevens vastgelegd: € ${financieel.contractWaarde} per jaar, factuur per ${financieel.factuurperiode.toLowerCase()}, BTW ${btwCode}${financieel.bankgarantie ? `, bankgarantie € ${financieel.bankgarantie}` : ''}`, door }])
    },
  },
  factuurinfo: {
    klaarzetten: (tx, p, i, door) => activeren(tx, p, door),
  },
  // PROC-12: vervolg op een actief contract
  vervolg_besluit: {
    verlengen: async (tx, p, i, door) => {
      const tot = datumVeld(i.einddatum, 'de nieuwe einddatum')
      if (p.contract.endDate && tot <= p.contract.endDate) fout('De nieuwe einddatum moet na de huidige einddatum liggen')
      const prijs = getal(i.prijsPerM2)
      if (prijs != null && !(prijs > 0)) fout('De nieuwe prijs per m² moet groter zijn dan 0')
      const besluit = { soort: 'verlengen', einddatum: isoDatum(tot), prijsPerM2: prijs, toelichting: String(i.toelichting ?? '').trim() || null }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, besluit } } })
      return naarStap(tx, p, 'vervolg_juridisch', door, [{ stap: 'vervolg_besluit', soort: 'beslissing', rol: 'commercie', tekst: `Besluit: verlengen tot ${besluit.einddatum}${prijs != null ? `, nieuwe prijs € ${prijs} per m²` : ''}${besluit.toelichting ? ` (${besluit.toelichting})` : ''}`, door }])
    },
    beeindigen: async (tx, p, i, door) => {
      const per = datumVeld(i.einddatum, 'de datum van beëindiging')
      if (per < p.contract.startDate) fout('De datum van beëindiging ligt voor de startdatum van het contract')
      const besluit = { soort: 'beeindigen', einddatum: isoDatum(per), reden: tekst(i.reden, 'de reden van beëindiging') }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, besluit } } })
      return naarStap(tx, p, 'vervolg_juridisch', door, [{ stap: 'vervolg_besluit', soort: 'beslissing', rol: 'commercie', tekst: `Besluit: beëindigen per ${besluit.einddatum} (${besluit.reden})`, door }])
    },
  },
  vervolg_juridisch: {
    vastgelegd: async (tx, p, i, door) => {
      const b = p.gegevens.besluit
      const link = String(i.link ?? '').trim() || null
      if (link && !/^https:\/\/\S+$/.test(link)) fout('De link naar het document moet een https-adres zijn')
      const juridisch = { datum: tekst(i.datum, b.soort === 'verlengen' ? 'de datum van ondertekening' : 'de datum van de opzegging'), kenmerk: String(i.kenmerk ?? '').trim() || null, link }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, juridisch } } })
      return naarStap(tx, p, 'vervolg_finance', door, [{ stap: 'vervolg_juridisch', soort: 'stap', rol: 'legal', tekst: `${b.soort === 'verlengen' ? 'Verlenging getekend' : 'Beëindiging bevestigd aan de klant'} op ${juridisch.datum}${juridisch.kenmerk ? `, kenmerk ${juridisch.kenmerk}` : ''}`, door }])
    },
    terug: async (tx, p, i, door) => {
      const t = tekst(i.toelichting, 'wat er moet veranderen')
      return naarStap(tx, p, 'vervolg_besluit', door, [{ stap: 'vervolg_juridisch', soort: 'beslissing', rol: 'legal', tekst: `Terug naar Commercie: ${t}`, door }])
    },
  },
  vervolg_finance: {
    verwerken: (tx, p, i, door) => vervolgVerwerken(tx, p, door),
  },
}

const datumVeld = (v, wat) => {
  const d = v ? new Date(v) : null
  if (!d || isNaN(d)) fout(`Vul ${wat} in`)
  return d
}
const isoDatum = (d) => d.toISOString().slice(0, 10)

// Finance verwerkt het besluit in het contract (einddatum, prijs, factuurperiode); alles in de wijzigingshistorie
async function vervolgVerwerken(tx, p, door) {
  const { contract: c, gegevens: g } = p
  const b = g.besluit
  const nieuw = new Date(b.einddatum)
  const factuurEindeVolgt = !c.invoiceEndDate || (c.endDate && c.invoiceEndDate.getTime() === c.endDate.getTime())
  const data = b.soort === 'verlengen'
    ? { endDate: nieuw, ...(factuurEindeVolgt && c.invoiceEndDate ? { invoiceEndDate: nieuw } : {}), ...(b.prijsPerM2 != null ? { pricePerM2: b.prijsPerM2 } : {}) }
    : { endDate: nieuw, invoiceEndDate: nieuw }
  const na = await tx.contract.update({ where: { id: c.id }, data })
  const rijen = verschillen(c, na, { bron: 'proces', user: door })
  if (rijen.length) await tx.contractChange.createMany({ data: rijen })
  const wat = b.soort === 'verlengen' ? `verlengd tot ${b.einddatum}` : `beëindigd per ${b.einddatum}; facturatie stopt op die datum`
  await naarStap(tx, p, 'vervolg_afgerond', 'systeem', [{ stap: 'vervolg_finance', soort: 'stap', rol: 'finance', tekst: `Facturatie aangepast: contract ${c.contractNumber} ${wat}`, door }])
  await tx.procesGebeurtenis.createMany({ data: [
    { procesId: p.id, ...melding(p, 'vervolg_afgerond', 'commercie', `contract ${c.contractNumber} ${wat}`, 'systeem') },
    { procesId: p.id, ...melding(p, 'vervolg_afgerond', 'legal', `contract ${c.contractNumber} ${wat}`, 'systeem') },
  ] })
  return tx.contractProces.findUnique({ where: { id: p.id } })
}

// Vervolgproces starten op een actief contract (PROC-12); er loopt per contract hooguit één proces tegelijk
export async function startVervolg(contractId, door) {
  return prisma.$transaction(async (tx) => {
    const c = await tx.contract.findUnique({ where: { id: contractId } })
    if (!c) fout('Contract niet gevonden')
    if (c.status !== 'active') fout('Alleen een actief contract kan worden verlengd of beëindigd')
    const lopend = await tx.contractProces.findFirst({ where: { contractId, stap: { notIn: EINDSTAPPEN } } })
    if (lopend) fout('Voor dit contract loopt al een proces')
    const p = await tx.contractProces.create({ data: { contractId, soort: 'vervolg', stap: 'vervolg_besluit', gegevens: {} }, include: { deal: true, contract: true } })
    await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'vervolg_besluit', soort: 'stap', rol: 'commercie', tekst: `Vervolg gestart voor contract ${c.contractNumber}${c.endDate ? ` (loopt af op ${isoDatum(c.endDate)})` : ''}`, door } })
    await naarStap(tx, p, 'vervolg_besluit', door)
    return p
  })
}

// DocuSign (PROC-10): envelop verstuurd, ondertekend of geweigerd; aangeroepen vanuit de DocuSign-koppeling
export async function docusignUitkomst(procesId, { status, envelopeId }, door) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.contractProces.findUnique({ where: { id: procesId }, include: { deal: true, contract: true } })
    if (!p || p.gegevens?.docusign?.envelopeId !== envelopeId) fout('Onbekende envelop')
    if (p.stap !== 'docusign') return p // al verwerkt of handmatig geregistreerd
    const docusign = { ...p.gegevens.docusign, status, bijgewerkt: new Date().toISOString() }
    if (status === 'completed') {
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, docusign, getekend: { klant: true, nsp: true } } } })
      return naarStap(tx, p, 'debiteur', door, [{ stap: 'docusign', soort: 'systeem', rol: 'commercie', tekst: `DocuSign bevestigt: envelop getekend door klant en NSP`, door }])
    }
    if (['declined', 'voided'].includes(status)) {
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, docusign } } })
      return naarStap(tx, p, 'beoordelen', door, [{ stap: 'docusign', soort: 'systeem', rol: 'commercie', tekst: `DocuSign meldt: envelop ${status === 'declined' ? 'geweigerd door een ondertekenaar' : 'ingetrokken'}; terug naar beoordelen met de klant`, door }])
    }
    await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, docusign } } })
    return p
  })
}

// Contractaanvraag in het portaal: het conceptcontract wordt actief met een definitief nummer en de
// gegevens van Finance; elke wijziging komt in de wijzigingshistorie
async function activerenContract(tx, p, door) {
  const { contract: c, gegevens: g } = p
  const s = stamVoor({ land: g.land, code: g.financieel.nummerCode, jaar: c.startDate.getFullYear() })
  if (s.error) fout(`Contractnummer: ${s.error}`)
  const bestaande = await tx.contract.findMany({ where: { contractNumber: { startsWith: s.stam, mode: 'insensitive' } }, select: { contractNumber: true } })
  const nummer = volgendNummer(s.stam, s.breedte, bestaande.map((x) => x.contractNumber)).voorstel
  const tijdelijk = c.contractNumber
  await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'factuurinfo', soort: 'stap', rol: 'finance', tekst: 'Factuurinformatie klaargezet voor Unit4', door } })
  const data = {
    contractNumber: nummer,
    status: 'active',
    btwCode: g.financieel.btwCode,
    invoiceFrequency: g.financieel.factuurperiode,
    customerName: g.debiteur.naam,
    ...(g.debiteur.debiteurnummer ? { debiteurnummer: g.debiteur.debiteurnummer } : {}),
    // De berekende jaarprijs blijft leidend; alleen een afwijkend bedrag of een vaste prijs wordt vastgelegd
    ...(c.fixedPrice || g.financieel.contractWaarde !== jaarwaardeContract(c) ? { contractValue: g.financieel.contractWaarde } : {}),
  }
  const na = await tx.contract.update({ where: { id: c.id }, data })
  const rijen = verschillen(c, na, { bron: 'proces', user: door })
  if (rijen.length) await tx.contractChange.createMany({ data: rijen })
  await naarStap(tx, p, 'actief', 'systeem', [])
  const periode = g.financieel.factuurperiode.toLowerCase()
  await tx.procesGebeurtenis.createMany({
    data: [
      { procesId: p.id, stap: 'actief', soort: 'systeem', rol: 'portaal', tekst: `Contract ${nummer} actief gezet en geregistreerd (was aanvraag ${tijdelijk})`, door: 'systeem' },
      { procesId: p.id, ...melding(p, 'actief', 'commercie', `contract ${nummer} actief, facturatie per ${periode}`, 'systeem') },
      { procesId: p.id, ...melding(p, 'actief', 'finance', `contract ${nummer} actief, facturatie per ${periode}`, 'systeem') },
      { procesId: p.id, stap: 'afgerond', soort: 'stap', rol: 'portaal', tekst: 'Contract actief; nummer geregistreerd', door: 'systeem' },
    ],
  })
  return tx.contractProces.update({ where: { id: p.id }, data: { stap: 'afgerond', stapSinds: new Date() } })
}

// Automatische stappen van het portaal: contract actief met nummer, daarna nummer en link terug naar CRM
async function activeren(tx, p, door) {
  const { deal, gegevens: g } = p
  if (!g.financieel || !g.debiteur) fout('Financiële gegevens of debiteur ontbreken')
  if (!deal) return activerenContract(tx, p, door)
  const s = stamVoor({ land: deal.land, code: g.financieel.nummerCode, jaar: deal.startDatum.getFullYear() })
  const bestaande = await tx.contract.findMany({ where: { contractNumber: { startsWith: s.stam, mode: 'insensitive' } }, select: { contractNumber: true } })
  const nummer = volgendNummer(s.stam, s.breedte, bestaande.map((c) => c.contractNumber)).voorstel
  const eind = new Date(deal.startDatum)
  eind.setFullYear(eind.getFullYear() + deal.looptijdJaren)
  eind.setDate(eind.getDate() - 1)

  await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'factuurinfo', soort: 'stap', rol: 'finance', tekst: 'Factuurinformatie klaargezet voor Unit4', door } })
  const contract = await tx.contract.create({
    data: {
      contractNumber: nummer,
      customerName: g.debiteur.naam,
      debiteurnummer: g.debiteur.debiteurnummer ?? null,
      description: `${deal.onderwerp} (via contractproces, CRM-deal ${deal.dealNummer})`,
      contractType: deal.contractType,
      kadastrale: deal.kadastrale,
      startDate: deal.startDatum,
      endDate: eind,
      m2: deal.m2,
      pricePerM2: deal.prijsPerM2,
      contractValue: g.financieel.contractWaarde,
      invoiceFrequency: g.financieel.factuurperiode,
      btwCode: g.financieel.btwCode,
      status: 'active',
    },
  })
  await tx.contractChange.create({ data: aangemaakt(contract, 'proces', door) })
  let stap = await naarStap(tx, p, 'actief', 'systeem', [])
  await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'actief', soort: 'systeem', rol: 'portaal', tekst: `Contract ${nummer} actief gezet en geregistreerd`, door: 'systeem' } })
  await tx.crmDeal.update({ where: { id: deal.id }, data: { fase: 'contract_actief', contractId: contract.id, contractNummer: nummer } })
  stap = await naarStap(tx, { ...p, ...stap, deal }, 'crmlink', 'systeem', [])
  await tx.procesGebeurtenis.createMany({
    data: [
      { procesId: p.id, stap: 'crmlink', soort: 'crm', rol: 'portaal', tekst: `Contractnummer ${nummer} met link naar het contract in CRM gezet (deal ${deal.dealNummer})`, door: 'systeem' },
      { procesId: p.id, ...melding(p, 'crmlink', 'commercie', `contract ${nummer} actief, facturatie per ${g.financieel.factuurperiode.toLowerCase()}`, 'systeem') },
      { procesId: p.id, ...melding(p, 'crmlink', 'finance', `contract ${nummer} actief, facturatie per ${g.financieel.factuurperiode.toLowerCase()}`, 'systeem') },
    ],
  })
  await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'afgerond', soort: 'stap', rol: 'portaal', tekst: STAPPEN.afgerond.label, door: 'systeem' } })
  return tx.contractProces.update({ where: { id: p.id }, data: { stap: 'afgerond', stapSinds: new Date() } })
}

// Termijn laten verstrijken (simulatie): eerst een herinnering aan de afdeling, daarna escalatie naar de leidinggevende
async function termijn(tx, p, door) {
  const st = STAPPEN[p.stap]
  if (!st.termijn) fout('Deze stap heeft geen termijn')
  const eerder = await tx.procesGebeurtenis.count({ where: { procesId: p.id, stap: p.stap, soort: 'herinnering', at: { gte: p.stapSinds } } })
  const rol = rolLabel(st.rol)
  const ev = eerder === 0
    ? { soort: 'herinnering', tekst: `Termijn ${st.termijn} (${st.dagen} werkdagen, aanname) verstreken: herinnering per e-mail aan ${rol}` }
    : { soort: 'escalatie', tekst: `Termijn ${st.termijn} nog steeds verstreken: escalatie per e-mail aan de leidinggevende van ${rol}` }
  await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: p.stap, rol: st.rol, door, ...ev } })
  return p
}

export async function voerUit(procesId, actie, input, door) {
  return prisma.$transaction(async (tx) => {
    const p = await tx.contractProces.findUnique({ where: { id: procesId }, include: { deal: true, contract: true } })
    if (!p) fout('Proces niet gevonden')
    // Termijn direct laten verstrijken kan alleen in de demo; echt verlopen termijnen gaan via controleerTermijnen
    if (actie === 'termijn') return isDemo() ? termijn(tx, p, door) : fout('Gebruik "Termijnen nu controleren" in de werkvoorraad')
    const doe = ACTIES[p.stap]?.[actie]
    if (!doe) fout(`Actie "${actie}" kan niet in de stap "${STAPPEN[p.stap]?.label ?? p.stap}"`)
    return doe(tx, p, input ?? {}, door)
  })
}

// Simulatie opruimen: deal, proces en logboek, en het aangemaakte contract als daar nog geen facturen bij zijn
export async function verwijderSimulatie(dealId, door) {
  return prisma.$transaction(async (tx) => {
    const deal = await tx.crmDeal.findUnique({ where: { id: dealId } })
    if (!deal) fout('Deal niet gevonden')
    if (deal.contractId) {
      const c = await tx.contract.findUnique({ where: { id: deal.contractId }, include: { _count: { select: { invoices: true } } } })
      if (c?._count.invoices) fout(`Contract ${c.contractNumber} heeft al facturen; verwijder die eerst of laat de simulatie staan`)
      if (c) {
        await tx.contractChange.create({ data: verwijderd(c, door) })
        await tx.contract.delete({ where: { id: c.id } })
      }
    }
    await tx.crmDeal.delete({ where: { id: dealId } })
  })
}

// Contractaanvraag in het portaal (MVP, zonder CRM): conceptcontract met een tijdelijk nummer, proces bij Commercie
export async function startAanvraag(velden, land, door, { crmOpportunityId = null } = {}) {
  if (!['NL', 'BE'].includes(land)) fout('Kies Nederland of België (bepaalt het contractnummer)')
  if (!String(velden.customerName ?? '').trim()) fout('Vul de klant in')
  return prisma.$transaction(async (tx) => {
    const jaar = new Date().getFullYear()
    const vorige = await tx.contract.findMany({ where: { contractNumber: { startsWith: `CA-${jaar}-` } }, select: { contractNumber: true } })
    const tijdelijk = volgendNummer(`CA-${jaar}-`, 4, vorige.map((c) => c.contractNumber)).voorstel
    const contract = await tx.contract.create({ data: { ...velden, contractNumber: tijdelijk, status: 'draft' } })
    await tx.contractChange.create({ data: aangemaakt(contract, crmOpportunityId ? 'crm' : 'proces', door) })
    const proces = await tx.contractProces.create({ data: { contractId: contract.id, crmOpportunityId, stap: 'aanvraag', gegevens: { land } }, include: { deal: true, contract: true } })
    await tx.procesGebeurtenis.create({ data: { procesId: proces.id, stap: 'aanvraag', soort: crmOpportunityId ? 'crm' : 'stap', rol: 'commercie', tekst: crmOpportunityId ? `Opportunity klaar voor contract in Dynamics 365; contractaanvraag ${tijdelijk} aangemaakt` : `Contractaanvraag ${tijdelijk} aangemaakt in het portaal`, door } })
    await naarStap(tx, proces, 'aanvraag', door)
    return proces
  })
}

// E-mail voor meldingen die nog niet verstuurd zijn, naar de mailbox van de afdeling. Na de transactie aanroepen,
// zodat een trage of falende mailserver de processtap niet tegenhoudt; de uitkomst staat bij de melding.
export async function verstuurMeldingen(procesId, baseUrl) {
  const open = await prisma.procesGebeurtenis.findMany({ where: { procesId, soort: 'melding', verzondenOp: null, mailFout: null } })
  if (!open.length) return
  const p = await prisma.contractProces.findUnique({ where: { id: procesId }, include: { deal: true, contract: true } })
  const afd = Object.fromEntries((await afdelingen()).map((a) => [a.code, a]))
  for (const m of open) {
    const aan = afd[m.rol]?.email
    const link = `${baseUrl}/proces/${procesId}`
    const webhook = afd[m.rol]?.teamsWebhook
    const t = webhook ? await stuurTeams(webhook, { titel: `${STAPPEN[m.stap]?.label ?? 'Contractproces'} — ${kop(p)}`, tekst: m.tekst.replace(/^[^:]+: /, ''), link }) : null
    const r = aan
      ? await stuurMail({
          aan,
          onderwerp: `[Contractenportaal] ${STAPPEN[m.stap]?.label ?? 'Contractproces'} — ${kop(p)}`,
          tekst: `${m.tekst.replace(/^[^:]+: /, '')}\n\nAfdeling: ${rolLabel(m.rol)}\nOpenen: ${link}\n\nDeze melding is verstuurd door het Contractenportaal. Taken staan op naam van de afdeling; pak hem op als afdeling.`,
        })
      : { fout: `Geen e-mailadres ingesteld voor ${rolLabel(m.rol)}` }
    await prisma.procesGebeurtenis.update({
      where: { id: m.id },
      data: { ...(r.ok ? { aan, verzondenOp: new Date() } : { aan: aan ?? null, mailFout: r.fout }), ...(t ? (t.ok ? { teamsOp: new Date() } : { teamsFout: t.fout }) : {}) },
    })
  }
}
