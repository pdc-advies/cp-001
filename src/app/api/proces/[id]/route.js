import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { ProcesFout, voerUit, verstuurMeldingen } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// { actie, ...invoer }: taak afronden of beslissing nemen in de huidige stap; daarna e-mail voor nieuwe meldingen
export async function POST(request, { params }) {
  const id = parseInt((await params).id)
  const { actie, ...invoer } = await request.json()
  try {
    const p = await voerUit(id, actie, invoer, author(request))
    await verstuurMeldingen(id, basisUrl(request))
    return NextResponse.json(p)
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
