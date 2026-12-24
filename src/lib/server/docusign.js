import { createSign, createHmac, timingSafeEqual } from 'node:crypto'
import { prisma } from '@/lib/prisma'
import { RICHTING, ENDPOINTS } from '@/lib/server/messages'
import { ProcesFout, docusignUitkomst } from '@/lib/server/proces'
import { naarSharePoint, sharepointIngesteld } from '@/lib/server/sharepoint'

// DocuSign eSignature (PROC-10): envelop uit een sjabloon versturen naar klant en NSP; DocuSign Connect meldt
// de uitkomst terug. Aanmelden met JWT Grant (integratiesleutel + RSA-sleutel). Zonder deze variabelen staat het uit:
//   DOCUSIGN_BASE_URL         bv. https://eu.docusign.net/restapi (demo: https://demo.docusign.net/restapi)
//   DOCUSIGN_AUTH_HOST        account.docusign.com (demo: account-d.docusign.com)
//   DOCUSIGN_ACCOUNT_ID, DOCUSIGN_INTEGRATION_KEY, DOCUSIGN_USER_ID
//   DOCUSIGN_PRIVATE_KEY      RSA-sleutel (PEM; regels mogen met \n), zelf invullen in Railway
//   DOCUSIGN_TEMPLATE_ID      sjabloon met de rollen Klant en NSP (namen via DOCUSIGN_ROL_KLANT / DOCUSIGN_ROL_NSP)
//   DOCUSIGN_NSP_NAAM, DOCUSIGN_NSP_EMAIL  standaard ondertekenaar namens NSP
//   DOCUSIGN_CONNECT_KEY      HMAC-sleutel van DocuSign Connect (controle van binnenkomende berichten)
//   DOCUSIGN_AUTH_URL         alleen voor tests
const fout = (m) => { throw new ProcesFout(m) }

export const docusignIngesteld = () => ['DOCUSIGN_BASE_URL', 'DOCUSIGN_AUTH_HOST', 'DOCUSIGN_ACCOUNT_ID', 'DOCUSIGN_INTEGRATION_KEY', 'DOCUSIGN_USER_ID', 'DOCUSIGN_PRIVATE_KEY', 'DOCUSIGN_TEMPLATE_ID'].every((k) => process.env[k])
export const nspStandaard = () => ({ naam: process.env.DOCUSIGN_NSP_NAAM ?? '', email: process.env.DOCUSIGN_NSP_EMAIL ?? '' })
const geldigEmail = (v) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v ?? '')
const b64url = (x) => Buffer.from(x).toString('base64url')

let token = null
async function haalToken() {
  if (token && token.verloopt > Date.now() + 60_000) return token.waarde
  const nu = Math.floor(Date.now() / 1000)
  const kop = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const inhoud = b64url(JSON.stringify({ iss: process.env.DOCUSIGN_INTEGRATION_KEY, sub: process.env.DOCUSIGN_USER_ID, aud: process.env.DOCUSIGN_AUTH_HOST, iat: nu, exp: nu + 3600, scope: 'signature impersonation' }))
  const sleutel = process.env.DOCUSIGN_PRIVATE_KEY.replace(/\\n/g, '\n')
  let handtekening
  try { handtekening = createSign('RSA-SHA256').update(`${kop}.${inhoud}`).sign(sleutel, 'base64url') } catch { fout('DOCUSIGN_PRIVATE_KEY is geen geldige RSA-sleutel') }
  const res = await fetch(process.env.DOCUSIGN_AUTH_URL || `https://${process.env.DOCUSIGN_AUTH_HOST}/oauth/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kop}.${inhoud}.${handtekening}` }),
    signal: AbortSignal.timeout(15000),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) fout(`Aanmelden bij DocuSign mislukt (${res.status}${j.error ? `: ${j.error}` : ''})`)
  token = { waarde: j.access_token, verloopt: Date.now() + (Number(j.expires_in) || 3600) * 1000 }
  return token.waarde
}

async function api(method, pad, body, operatie, { binair = false } = {}) {
  const url = `${process.env.DOCUSIGN_BASE_URL.replace(/\/$/, '')}/v2.1/accounts/${encodeURIComponent(process.env.DOCUSIGN_ACCOUNT_ID)}${pad}`
  let status = 0, antwoord = null
  try {
    const res = await fetch(url, {
      method, headers: { Authorization: `Bearer ${await haalToken()}`, Accept: binair ? 'application/pdf' : 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000),
    })
    status = res.status
    if (binair && res.ok) { const b = Buffer.from(await res.arrayBuffer()); antwoord = { bytes: b.length }; return b }
    antwoord = await res.json().catch(() => null)
    if (!res.ok) fout(`DocuSign antwoordde ${res.status}${antwoord?.message ? `: ${antwoord.message}` : ''}`.slice(0, 300))
    return antwoord
  } catch (e) {
    if (!(e instanceof ProcesFout)) { antwoord = { fout: e.message }; fout(`DocuSign niet bereikbaar: ${e.message}`.slice(0, 300)) }
    throw e
  } finally {
    await prisma.interfaceMessage.create({ data: { direction: RICHTING.naarDocusign, operation: operatie, method, endpoint: ENDPOINTS.docusignEnvelop + pad.replace(/^\/envelopes/, ''), payload: body ?? { pad }, response: antwoord ?? undefined, httpStatus: status } }).catch(() => {})
  }
}

// Envelop versturen vanuit de stap "Ondertekenen via DocuSign"
export async function verstuurEnvelop(procesId, { klantNaam, klantEmail, nspNaam, nspEmail }, door) {
  if (!docusignIngesteld()) fout('DocuSign is niet ingesteld; registreer de ondertekening met de hand')
  const p = await prisma.contractProces.findUnique({ where: { id: procesId }, include: { contract: true, deal: true } })
  if (!p || p.stap !== 'docusign') fout('Het proces staat niet bij ondertekenen via DocuSign')
  if (p.gegevens?.docusign?.status === 'sent') fout('Er staat al een envelop uit; wacht op DocuSign of registreer met de hand')
  const klant = { naam: String(klantNaam ?? '').trim(), email: String(klantEmail ?? '').trim() }
  const nsp = { naam: String(nspNaam ?? '').trim() || nspStandaard().naam, email: String(nspEmail ?? '').trim() || nspStandaard().email }
  if (!klant.naam || !geldigEmail(klant.email)) fout('Vul naam en e-mailadres van de ondertekenaar bij de klant in')
  if (!nsp.naam || !geldigEmail(nsp.email)) fout('Vul naam en e-mailadres van de ondertekenaar namens NSP in')
  const nummer = p.contract?.contractNumber ?? p.deal?.dealNummer
  const env = await api('POST', '/envelopes', {
    templateId: process.env.DOCUSIGN_TEMPLATE_ID,
    emailSubject: `Ter ondertekening: contract ${nummer}`,
    templateRoles: [
      { roleName: process.env.DOCUSIGN_ROL_KLANT || 'Klant', name: klant.naam, email: klant.email },
      { roleName: process.env.DOCUSIGN_ROL_NSP || 'NSP', name: nsp.naam, email: nsp.email },
    ],
    customFields: { textCustomFields: [{ name: 'cp001_proces', value: String(p.id), show: 'false' }] },
    status: 'sent',
  }, 'envelop-versturen')
  if (!env?.envelopeId) fout('DocuSign gaf geen envelop-ID terug')
  const docusign = { envelopeId: env.envelopeId, status: 'sent', klant, nsp, verstuurd: new Date().toISOString() }
  await prisma.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...p.gegevens, docusign } } })
  await prisma.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'docusign', soort: 'systeem', rol: 'commercie', tekst: `Envelop via DocuSign verstuurd aan ${klant.naam} (klant) en ${nsp.naam} (NSP)`, door } })
  return docusign
}

// DocuSign Connect: HMAC controleren (als DOCUSIGN_CONNECT_KEY is ingesteld)
export function connectBerichtGeldig(ruw, kop) {
  const sleutel = process.env.DOCUSIGN_CONNECT_KEY
  if (!sleutel) return true
  if (!kop) return false
  const verwacht = createHmac('sha256', sleutel).update(ruw).digest('base64')
  return verwacht.length === kop.length && timingSafeEqual(Buffer.from(verwacht), Buffer.from(kop))
}

// Uitkomst van een envelop verwerken; bij "completed" de getekende PDF in SharePoint archiveren (als ingesteld)
export async function verwerkConnect({ envelopeId, status }, door = 'DocuSign') {
  const p = await prisma.contractProces.findFirst({ where: { gegevens: { path: ['docusign', 'envelopeId'], equals: envelopeId } }, include: { contract: true, deal: true } })
  if (!p) return { genegeerd: true }
  const na = await docusignUitkomst(p.id, { status, envelopeId }, door)
  if (status === 'completed' && sharepointIngesteld() && !p.gegevens.docusign?.archief) {
    let archief
    try {
      const pdf = await api('GET', `/envelopes/${encodeURIComponent(envelopeId)}/documents/combined`, null, 'getekend-document-ophalen', { binair: true })
      const nummer = p.contract?.contractNumber ?? p.deal?.dealNummer
      archief = { link: (await naarSharePoint({ contractNummer: nummer, bestandsnaam: `Getekend contract ${nummer}.pdf`, inhoud: pdf })).webUrl }
    } catch (e) {
      archief = { fout: e.message }
    }
    const nu = await prisma.contractProces.findUnique({ where: { id: p.id } })
    await prisma.contractProces.update({ where: { id: p.id }, data: { gegevens: { ...nu.gegevens, docusign: { ...nu.gegevens.docusign, archief } } } })
    await prisma.procesGebeurtenis.create({ data: { procesId: p.id, stap: 'docusign', soort: 'systeem', rol: 'portaal', door: 'systeem', tekst: archief.link ? 'Getekend contract gearchiveerd in SharePoint' : `Archiveren in SharePoint mislukt: ${archief.fout}` } })
  }
  return { procesId: p.id, stap: na.stap }
}
