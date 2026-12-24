import { prisma } from '@/lib/prisma'
import { RICHTING, ENDPOINTS } from '@/lib/server/messages'

// Archief in SharePoint via Microsoft Graph (app-registratie in Entra ID, client credentials, recht
// Sites.Selected of Files.ReadWrite.All op de bibliotheek). Zonder deze variabelen staat het uit:
//   SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET (zelf invullen in Railway)
//   SHAREPOINT_DRIVE_ID   documentbibliotheek (drive) waarin het archief staat
//   SHAREPOINT_MAP        map in die bibliotheek, standaard "Contracten"
//   GRAPH_URL / SHAREPOINT_TOKEN_URL  alleen voor tests
const MAX = 25 * 1024 * 1024

export const sharepointIngesteld = () => ['SHAREPOINT_TENANT_ID', 'SHAREPOINT_CLIENT_ID', 'SHAREPOINT_CLIENT_SECRET', 'SHAREPOINT_DRIVE_ID'].every((k) => process.env[k])

const graph = () => process.env.GRAPH_URL || 'https://graph.microsoft.com'
let token = null
async function haalToken() {
  if (token && token.verloopt > Date.now() + 60_000) return token.waarde
  const url = process.env.SHAREPOINT_TOKEN_URL || `https://login.microsoftonline.com/${encodeURIComponent(process.env.SHAREPOINT_TENANT_ID)}/oauth2/v2.0/token`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.SHAREPOINT_CLIENT_ID, client_secret: process.env.SHAREPOINT_CLIENT_SECRET, scope: 'https://graph.microsoft.com/.default' }),
    signal: AbortSignal.timeout(15000),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) throw new Error(`Aanmelden bij Microsoft mislukt (${res.status}${j.error ? `: ${j.error}` : ''})`)
  token = { waarde: j.access_token, verloopt: Date.now() + (Number(j.expires_in) || 3600) * 1000 }
  return token.waarde
}

// Onderdelen van een pad veilig maken: geen mapscheiding of tekens die SharePoint weigert
const deel = (x) => String(x).replace(/[\\/:*?"<>|#%]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'onbekend'

// Bestand in de contractmap zetten; geeft { webUrl } of gooit een Error met uitleg
export async function naarSharePoint({ contractNummer, bestandsnaam, inhoud, type = 'application/pdf' }) {
  if (!sharepointIngesteld()) throw new Error('SharePoint is niet ingesteld')
  if (!inhoud?.length) throw new Error('Het bestand is leeg')
  if (inhoud.length > MAX) throw new Error('Het bestand is groter dan 25 MB')
  const pad = [process.env.SHAREPOINT_MAP || 'Contracten', deel(contractNummer), deel(bestandsnaam)].map(encodeURIComponent).join('/')
  let status = 0, antwoord = null
  try {
    const res = await fetch(`${graph()}/v1.0/drives/${encodeURIComponent(process.env.SHAREPOINT_DRIVE_ID)}/root:/${pad}:/content?@microsoft.graph.conflictBehavior=rename`, {
      method: 'PUT', headers: { Authorization: `Bearer ${await haalToken()}`, 'Content-Type': type }, body: inhoud, signal: AbortSignal.timeout(60000),
    })
    status = res.status
    antwoord = await res.json().catch(() => null)
    if (!res.ok || !antwoord?.webUrl) throw new Error(`SharePoint antwoordde ${res.status}${antwoord?.error?.message ? `: ${antwoord.error.message}` : ''}`.slice(0, 300))
    return { webUrl: antwoord.webUrl }
  } catch (e) {
    antwoord = antwoord ?? { fout: e.message }
    throw new Error(e.message.startsWith('SharePoint') ? e.message : `SharePoint niet bereikbaar: ${e.message}`.slice(0, 300))
  } finally {
    await prisma.interfaceMessage.create({ data: { direction: RICHTING.naarSharepoint, operation: 'document-archiveren', method: 'PUT', endpoint: ENDPOINTS.sharepointUpload, payload: { contractNummer, bestandsnaam, bytes: inhoud?.length ?? 0 }, response: antwoord ? { webUrl: antwoord.webUrl ?? null, fout: antwoord.fout ?? antwoord.error?.message ?? null } : undefined, httpStatus: status } }).catch(() => {})
  }
}
