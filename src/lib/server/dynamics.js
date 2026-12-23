import { prisma } from '@/lib/prisma'
import { ENDPOINTS, RICHTING } from '@/lib/server/messages'
import { ProcesFout, startAanvraag } from '@/lib/server/proces'
import { verschillen } from '@/lib/server/contractHistory'
import { STAPPEN } from '@/lib/proces/definitie'

// Koppeling met Microsoft Dynamics 365 Sales (Dataverse Web API), als app-registratie in Entra ID
// (client credentials). Instellen met omgevingsvariabelen; zonder die variabelen staat de koppeling uit.
//   DYNAMICS_URL            https://<organisatie>.crm4.dynamics.com
//   DYNAMICS_TENANT_ID      Entra ID tenant
//   DYNAMICS_CLIENT_ID      app-registratie
//   DYNAMICS_CLIENT_SECRET  geheim van de app-registratie (zelf invullen in Railway)
//   DYNAMICS_VELDEN         JSON: contractveld → attribuut van de opportunity, bv. {"startDate":"pdc_startdatum"}
//                           Velden van de klant met "customerid_account.<attribuut>"
//   DYNAMICS_LAND_STANDAARD NL of BE, als de opportunity geen land heeft
//   DYNAMICS_VELD_CONTRACTNUMMER / DYNAMICS_VELD_CONTRACTLINK  optioneel: velden op de opportunity om terug te schrijven
//   DYNAMICS_WEBHOOK_SECRET optioneel: extra geheim in de header x-cp-webhook-secret
//   DYNAMICS_TOKEN_URL      optioneel, alleen voor tests (anders login.microsoftonline.com)

const STANDAARD_VELDEN = {
  customerName: 'customerid_account.name',
  debiteurnummer: 'customerid_account.accountnumber',
  description: 'name',
  contractValue: 'estimatedvalue',
}
const DATUM = new Set(['startDate', 'endDate'])
const GETAL = new Set(['m2', 'pricePerM2', 'contractValue'])
const fout = (m) => { throw new ProcesFout(m) }

export const dynamicsIngesteld = () => ['DYNAMICS_URL', 'DYNAMICS_TENANT_ID', 'DYNAMICS_CLIENT_ID', 'DYNAMICS_CLIENT_SECRET'].every((k) => process.env[k])
export const geldigeGuid = (v) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(v ?? ''))

export function veldkoppeling() {
  let eigen = {}
  try { eigen = JSON.parse(process.env.DYNAMICS_VELDEN || '{}') } catch { fout('DYNAMICS_VELDEN is geen geldige JSON') }
  return { ...STANDAARD_VELDEN, ...eigen }
}

function basis() {
  const url = new URL(process.env.DYNAMICS_URL)
  const lokaal = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !lokaal) fout('DYNAMICS_URL moet met https:// beginnen')
  return url.origin
}

let token = null
async function haalToken() {
  if (token && token.verloopt > Date.now() + 60_000) return token.waarde
  const url = process.env.DYNAMICS_TOKEN_URL || `https://login.microsoftonline.com/${encodeURIComponent(process.env.DYNAMICS_TENANT_ID)}/oauth2/v2.0/token`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.DYNAMICS_CLIENT_ID, client_secret: process.env.DYNAMICS_CLIENT_SECRET, scope: `${basis()}/.default` }),
    signal: AbortSignal.timeout(15000),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) fout(`Aanmelden bij Dynamics mislukt (${res.status}${j.error ? `: ${j.error}` : ''})`)
  token = { waarde: j.access_token, verloopt: Date.now() + (Number(j.expires_in) || 3600) * 1000 }
  return token.waarde
}

// Eén aanroep naar de Dataverse Web API; elke aanroep komt in het berichtenlog van Koppelingen
async function api(method, pad, body, operatie) {
  if (!dynamicsIngesteld()) fout('De koppeling met Dynamics 365 is niet ingesteld')
  const endpoint = `/api/data/v9.2/${pad}`
  let status = 0, antwoord = null
  try {
    const res = await fetch(`${basis()}${endpoint}`, {
      method,
      headers: { Authorization: `Bearer ${await haalToken()}`, Accept: 'application/json', 'OData-Version': '4.0', 'OData-MaxVersion': '4.0', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    })
    status = res.status
    antwoord = res.status === 204 ? null : await res.json().catch(() => null)
    if (!res.ok) fout(`Dynamics antwoordde ${res.status}${antwoord?.error?.message ? `: ${antwoord.error.message}` : ''}`.slice(0, 300))
    return antwoord
  } catch (e) {
    if (!(e instanceof ProcesFout)) { antwoord = { fout: e.message }; fout(`Dynamics niet bereikbaar: ${e.message}`.slice(0, 300)) }
    throw e
  } finally {
    await prisma.interfaceMessage.create({ data: { direction: RICHTING.naarCrm, operation: operatie, method, endpoint: endpoint.split('?')[0], payload: body ?? { pad }, response: antwoord ?? undefined, httpStatus: status } }).catch(() => {})
  }
}

const waarde = (o, pad) => pad.split('.').reduce((x, k) => (x == null ? x : x[k]), o)

// Opportunity ophalen en omzetten naar de velden van een conceptcontract
export async function haalOpportunity(id) {
  if (!geldigeGuid(id)) fout('Ongeldig opportunity-ID (verwacht een GUID)')
  const v = veldkoppeling()
  const klant = [...new Set(Object.values(v).filter((p) => p.startsWith('customerid_account.')).map((p) => p.split('.')[1]))]
  const eigen = [...new Set(Object.values(v).filter((p) => !p.includes('.')))]
  const o = await api('GET', `opportunities(${id})?$select=${['opportunityid', 'statecode', ...eigen].join(',')}${klant.length ? `&$expand=customerid_account($select=${klant.join(',')})` : ''}`, null, 'opportunity-ophalen')
  const velden = {}
  for (const [veld, pad] of Object.entries(v)) {
    if (veld === 'land') continue
    let x = waarde(o, pad)
    if (x == null || x === '') continue
    if (DATUM.has(veld)) x = new Date(x)
    else if (GETAL.has(veld)) x = Number(x)
    else x = String(x).trim()
    velden[veld] = x
  }
  // Prijs: per m² als die gekoppeld is, anders een vaste jaarprijs
  velden.fixedPrice = velden.pricePerM2 == null && velden.contractValue != null
  if (!velden.fixedPrice) delete velden.contractValue
  const ruwLand = String((v.land && waarde(o, v.land)) ?? process.env.DYNAMICS_LAND_STANDAARD ?? '').trim().toUpperCase()
  const land = { NL: 'NL', NEDERLAND: 'NL', BE: 'BE', BELGIË: 'BE', BELGIE: 'BE' }[ruwLand] ?? null
  return { opportunity: o, velden, land }
}

const geldigeVelden = (velden) => {
  if (!velden.startDate || isNaN(velden.startDate)) fout('De startdatum ontbreekt in de opportunity (koppel het veld via DYNAMICS_VELDEN → startDate)')
  if (!velden.customerName) fout('De opportunity heeft geen klant (account)')
}

// Webhook vanuit Dynamics/Power Automate: opportunity klaar voor contract → contractaanvraag. Idempotent.
export async function aanvraagUitCrm(opportunityId, door) {
  const id = String(opportunityId ?? '').toLowerCase()
  const bestaand = await prisma.contractProces.findUnique({ where: { crmOpportunityId: id } })
  if (bestaand) return { proces: bestaand, bestaand: true }
  const { velden, land } = await haalOpportunity(id)
  geldigeVelden(velden)
  if (!land) fout('Het land ontbreekt (koppel DYNAMICS_VELDEN → land of stel DYNAMICS_LAND_STANDAARD in)')
  const proces = await startAanvraag({ customerName: '', ...velden }, land, door, { crmOpportunityId: id })
  return { proces, bestaand: false }
}

// Gegevens opnieuw ophalen uit CRM zolang de aanvraag nog bij Commercie ligt
export async function verversUitCrm(procesId, door) {
  const p = await prisma.contractProces.findUnique({ where: { id: procesId }, include: { contract: true } })
  if (!p?.crmOpportunityId || !p.contract) fout('Dit proces is niet vanuit CRM gestart')
  if (!['aanvraag', 'ontbrekend'].includes(p.stap)) fout('Gegevens ophalen kan alleen zolang de aanvraag bij Commercie ligt')
  const { velden } = await haalOpportunity(p.crmOpportunityId)
  geldigeVelden(velden)
  return prisma.$transaction(async (tx) => {
    const voor = await tx.contract.findUnique({ where: { id: p.contractId } })
    const na = await tx.contract.update({ where: { id: p.contractId }, data: velden })
    const rijen = verschillen(voor, na, { bron: 'crm', user: door })
    if (rijen.length) await tx.contractChange.createMany({ data: rijen })
    await tx.procesGebeurtenis.create({ data: { procesId: p.id, stap: p.stap, soort: 'crm', rol: 'commercie', tekst: rijen.length ? `Gegevens opnieuw opgehaald uit CRM: ${rijen.length} veld(en) bijgewerkt` : 'Gegevens opnieuw opgehaald uit CRM: geen wijzigingen', door } })
    return { gewijzigd: rijen.length }
  })
}

// Na activatie: contractnummer en link terug naar de opportunity (notitie, en velden als die zijn ingesteld)
export async function terugmeldenAanCrm(procesId, baseUrl) {
  const p = await prisma.contractProces.findUnique({ where: { id: procesId }, include: { contract: true } })
  if (!p?.crmOpportunityId || !p.contract || p.contract.status !== 'active') return null
  const nummer = p.contract.contractNumber
  const link = `${baseUrl}/contracts/${p.contract.id}`
  let resultaat
  try {
    await api('POST', 'annotations', {
      subject: `Contract ${nummer} actief in het Contractenportaal`,
      notetext: `Contract ${nummer} is actief (facturatie per ${String(p.contract.invoiceFrequency ?? '').toLowerCase()}).\n${link}`,
      'objectid_opportunity@odata.bind': `/opportunities(${p.crmOpportunityId})`,
    }, 'contract-terugmelden')
    const velden = {
      ...(process.env.DYNAMICS_VELD_CONTRACTNUMMER ? { [process.env.DYNAMICS_VELD_CONTRACTNUMMER]: nummer } : {}),
      ...(process.env.DYNAMICS_VELD_CONTRACTLINK ? { [process.env.DYNAMICS_VELD_CONTRACTLINK]: link } : {}),
    }
    if (Object.keys(velden).length) await api('PATCH', `opportunities(${p.crmOpportunityId})`, velden, 'contract-terugmelden')
    resultaat = { ok: true, op: new Date().toISOString() }
  } catch (e) {
    if (!(e instanceof ProcesFout)) throw e
    resultaat = { ok: false, op: new Date().toISOString(), fout: e.message }
  }
  await prisma.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, crmTerugmelding: resultaat } } })
  await prisma.procesGebeurtenis.create({
    data: { procesId: p.id, stap: 'crmlink', soort: 'crm', rol: 'portaal', door: 'systeem', tekst: resultaat.ok ? `${STAPPEN.crmlink.label}: contractnummer ${nummer} met link teruggezet in Dynamics 365` : `Terugmelden aan Dynamics 365 mislukt: ${resultaat.fout}` },
  })
  return resultaat
}

export const webhookEndpoint = ENDPOINTS.dynamicsWebhook
