import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { ProcesFout, startVervolg, verstuurMeldingen } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// { contractId }: vervolgproces verlengen of beëindigen starten (PROC-12)
export async function POST(request) {
  const { contractId } = await request.json()
  try {
    const p = await startVervolg(parseInt(contractId), author(request))
    await verstuurMeldingen(p.id, basisUrl(request))
    return NextResponse.json({ id: p.id }, { status: 201 })
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
