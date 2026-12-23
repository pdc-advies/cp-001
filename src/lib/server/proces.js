import { prisma } from '@/lib/prisma'
import { STAPPEN, ROLLEN, FACTUURPERIODES, ontbrekendeAanvraagVelden, ontbrekendeContractVelden } from '@/lib/proces/definitie'
import { stamVoor, volgendNummer } from '@/lib/contractNumbering'
import { aangemaakt, verwijderd, verschillen } from '@/lib/server/contractHistory'
import { isDemo } from '@/lib/demo'
import { afdelingen } from '@/lib/server/afdelingen'
import { stuurMail } from '@/lib/server/mail'

// Fout die als 400 met uitleg naar de gebruiker gaat
export class ProcesFout extends Error {}
const fout = (m) => { throw new ProcesFout(m) }

// Bij de start van deze stappen krijgt de ontvangende afdeling een melding (Teams + e-mail)
const MELDING_BIJ_START = { juridisch: ['legal'], ontbrekend: ['commercie'], beoordelen: ['commercie'], notaris: ['notaris'], debiteur: ['finance'] }

const rolLabel = (r) => ROLLEN[r]?.label ?? r
// CRM-simulatie: Teams + e-mail zoals in het schema; contractaanvraag in het portaal (MVP): alleen e-mail
const melding = (p, stap, rol, tekst, door) => ({ stap, soort: 'melding', rol, tekst: `${p.dealId ? 'Teams + e-mail' : 'E-mail'} aan ${rolLabel(rol)}: ${tekst}`, door })

// Bron van het proces: een CRM-deal (simulatie) of een conceptcontract (contractaanvraag in het portaal)
const kop = (p) => (p.deal ? `${p.deal.dealNummer} (${p.deal.klantNaam ?? 'klant'})` : `${p.contract.contractNumber} (${p.contract.customerName})`)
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
      const akte = { datum: tekst(i.datum, 'de datum van de akte'), nummer: tekst(i.nummer, 'het aktenummer') }
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, akte } } })
      return naarStap(tx, p, 'debiteur', door, [{ stap: 'notaris', soort: 'stap', rol: 'notaris', tekst: `Getekende akte ${akte.nummer} van ${akte.datum} ontvangen en vastgelegd${p.dealId ? ' (SharePoint, simulatie)' : ''}`, door }])
    },
  },
  debiteur: {
    bestaand: async (tx, p, i, door) => {
      const klant = await tx.customer.findUnique({ where: { debiteurnummer: tekst(i.debiteurnummer, 'het debiteurnummer') } })
      if (!klant) fout(`Debiteur ${i.debiteurnummer} bestaat niet in Unit4 (klantenlijst)`)
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteur: { soort: 'bestaand', debiteurnummer: klant.debiteurnummer, naam: klant.name } } } })
      return naarStap(tx, p, 'financieel', door, [{ stap: 'debiteur', soort: 'stap', rol: 'finance', tekst: `Debiteur gecontroleerd: ${klant.debiteurnummer} ${klant.name}`, door }])
    },
    aanvragen: async (tx, p, i, door) => {
      const naam = tekst(i.naam, 'de naam van de nieuwe debiteur')
      await tx.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, debiteur: { soort: 'nieuw', naam } } } })
      return naarStap(tx, p, 'financieel', door, [{ stap: 'debiteur', soort: 'systeem', rol: 'finance', tekst: p.dealId ? `Nieuwe debiteur "${naam}" aangevraagd vanuit CRM in Unit4 (simulatie; nog geen debiteurnummer)` : `Nieuwe debiteur "${naam}" aangevraagd in Unit4 (nog geen debiteurnummer)`, door }])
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
    // Termijnen met herinnering en escalatie horen bij iteratie 2 (PROC-07); tot dan alleen in de simulatie
    if (actie === 'termijn') return isDemo() ? termijn(tx, p, door) : fout('Termijnen zijn nog niet ingericht')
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
export async function startAanvraag(velden, land, door) {
  if (!['NL', 'BE'].includes(land)) fout('Kies Nederland of België (bepaalt het contractnummer)')
  if (!String(velden.customerName ?? '').trim()) fout('Vul de klant in')
  return prisma.$transaction(async (tx) => {
    const jaar = new Date().getFullYear()
    const vorige = await tx.contract.findMany({ where: { contractNumber: { startsWith: `CA-${jaar}-` } }, select: { contractNumber: true } })
    const tijdelijk = volgendNummer(`CA-${jaar}-`, 4, vorige.map((c) => c.contractNumber)).voorstel
    const contract = await tx.contract.create({ data: { ...velden, contractNumber: tijdelijk, status: 'draft' } })
    await tx.contractChange.create({ data: aangemaakt(contract, 'proces', door) })
    const proces = await tx.contractProces.create({ data: { contractId: contract.id, stap: 'aanvraag', gegevens: { land } }, include: { deal: true, contract: true } })
    await tx.procesGebeurtenis.create({ data: { procesId: proces.id, stap: 'aanvraag', soort: 'stap', rol: 'commercie', tekst: `Contractaanvraag ${tijdelijk} aangemaakt in het portaal`, door } })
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
  const adres = Object.fromEntries((await afdelingen()).map((a) => [a.code, a.email]))
  for (const m of open) {
    const aan = adres[m.rol]
    const r = aan
      ? await stuurMail({
          aan,
          onderwerp: `[Contractenportaal] ${STAPPEN[m.stap]?.label ?? 'Contractproces'} — ${kop(p)}`,
          tekst: `${m.tekst.replace(/^[^:]+: /, '')}\n\nAfdeling: ${rolLabel(m.rol)}\nOpenen: ${baseUrl}/proces/${procesId}\n\nDeze melding is verstuurd door het Contractenportaal. Taken staan op naam van de afdeling; pak hem op als afdeling.`,
        })
      : { fout: `Geen e-mailadres ingesteld voor ${rolLabel(m.rol)}` }
    await prisma.procesGebeurtenis.update({ where: { id: m.id }, data: r.ok ? { aan, verzondenOp: new Date() } : { aan: aan ?? null, mailFout: r.fout } })
  }
}
