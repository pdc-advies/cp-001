import { NextResponse } from 'next/server'
import { connectBerichtGeldig, verwerkConnect } from '@/lib/server/docusign'
import { verstuurMeldingen, ProcesFout } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'
import { logMessage, ENDPOINTS, RICHTING } from '@/lib/server/messages'

export const dynamic = 'force-dynamic'

// DocuSign Connect (JSON): uitkomst van een envelop. Aanroep met de inlog van het portaal (basic auth in de
// Connect-configuratie) en, als DOCUSIGN_CONNECT_KEY is ingesteld, een HMAC-handtekening.
export async function POST(request) {
  const ruw = await request.text()
  if (!connectBerichtGeldig(ruw, request.headers.get('x-docusign-signature-1'))) return NextResponse.json({ error: 'Handtekening ontbreekt of klopt niet' }, { status: 401 })
  let b = {}
  try { b = JSON.parse(ruw) } catch { return NextResponse.json({ error: 'Geen geldige JSON' }, { status: 400 }) }
  const envelopeId = b.data?.envelopeId ?? b.envelopeId ?? null
  const status = String(b.data?.envelopeSummary?.status ?? b.status ?? String(b.event ?? '').replace(/^envelope-/, '')).toLowerCase()
  const log = (response, httpStatus) => logMessage({ direction: RICHTING.vanDocusign, operation: 'envelop-status', method: 'POST', endpoint: ENDPOINTS.docusignConnect, payload: { event: b.event ?? null, envelopeId, status }, response, httpStatus })
  if (!envelopeId) { await log({ error: 'geen envelopeId' }, 400); return NextResponse.json({ error: 'envelopeId ontbreekt' }, { status: 400 }) }
  try {
    const r = await verwerkConnect({ envelopeId, status })
    if (r.procesId) await verstuurMeldingen(r.procesId, basisUrl(request))
    await log(r, 200)
    return NextResponse.json(r)
  } catch (e) {
    if (!(e instanceof ProcesFout)) throw e
    await log({ error: e.message }, 200)
    return NextResponse.json({ genegeerd: true, reden: e.message }) // 200: DocuSign hoeft niet opnieuw te proberen
  }
}
