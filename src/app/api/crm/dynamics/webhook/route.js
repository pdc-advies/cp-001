import { NextResponse } from 'next/server'
import { timingSafeEqual } from 'node:crypto'
import { author } from '@/lib/authUser'
import { ProcesFout, verstuurMeldingen } from '@/lib/server/proces'
import { aanvraagUitCrm, dynamicsIngesteld, geldigeGuid } from '@/lib/server/dynamics'
import { basisUrl } from '@/lib/server/mail'
import { logMessage, ENDPOINTS, RICHTING } from '@/lib/server/messages'

export const dynamic = 'force-dynamic'

const gelijk = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

// Dynamics 365 / Power Automate: opportunity klaar voor contract → contractaanvraag in het portaal.
// Aanroep met de inlog van het portaal (basic auth) en, als ingesteld, het geheim in x-cp-webhook-secret.
// Body: { opportunityId } of de context van een Dataverse-webhook ({ PrimaryEntityId, PrimaryEntityName }).
export async function POST(request) {
  const geheim = process.env.DYNAMICS_WEBHOOK_SECRET
  if (geheim && !gelijk(request.headers.get('x-cp-webhook-secret') ?? '', geheim)) return NextResponse.json({ error: 'Geheim ontbreekt of klopt niet' }, { status: 401 })
  const b = await request.json().catch(() => ({}))
  const id = b.opportunityId ?? (b.PrimaryEntityName === 'opportunity' ? b.PrimaryEntityId : null)
  const log = (response, httpStatus) => logMessage({ direction: RICHTING.vanCrm, operation: 'opportunity-klaar', method: 'POST', endpoint: ENDPOINTS.dynamicsWebhook, payload: { opportunityId: id ?? null }, response, httpStatus })
  if (!dynamicsIngesteld()) { await log({ error: 'niet ingesteld' }, 503); return NextResponse.json({ error: 'De koppeling met Dynamics 365 is niet ingesteld' }, { status: 503 }) }
  if (!geldigeGuid(id)) { await log({ error: 'ongeldig ID' }, 400); return NextResponse.json({ error: 'opportunityId ontbreekt of is geen GUID' }, { status: 400 }) }
  try {
    const { proces, bestaand } = await aanvraagUitCrm(id, `${author(request)} (Dynamics 365)`)
    if (!bestaand) await verstuurMeldingen(proces.id, basisUrl(request))
    const antwoord = { procesId: proces.id, contractId: proces.contractId, bestaand, link: `${basisUrl(request)}/proces/${proces.id}` }
    await log(antwoord, bestaand ? 200 : 201)
    return NextResponse.json(antwoord, { status: bestaand ? 200 : 201 })
  } catch (e) {
    if (!(e instanceof ProcesFout)) throw e
    await log({ error: e.message }, 400)
    return NextResponse.json({ error: e.message }, { status: 400 })
  }
}
