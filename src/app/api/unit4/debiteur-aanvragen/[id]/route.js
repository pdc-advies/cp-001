import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { isDemo } from '@/lib/demo'
import { ProcesFout, unit4DebiteurBehandelen, verstuurMeldingen } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// Unit4-simulatie: { actie: 'aanmaken', debiteurnummer? } of { actie: 'afwijzen', reden }; de uitkomst gaat terug naar het proces
export async function POST(request, { params }) {
  if (!isDemo()) return NextResponse.json({ error: 'Niet beschikbaar' }, { status: 404 })
  const id = parseInt((await params).id)
  try {
    const p = await unit4DebiteurBehandelen(id, await request.json(), `${author(request)} (Unit4)`)
    await verstuurMeldingen(p.id, basisUrl(request))
    return NextResponse.json({ ok: true, procesId: p.id })
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
