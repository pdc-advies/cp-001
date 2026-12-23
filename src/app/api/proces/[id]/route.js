import { NextResponse } from 'next/server'
import { isDemo } from '@/lib/demo'
import { author } from '@/lib/authUser'
import { ProcesFout, voerUit } from '@/lib/server/proces'

export const dynamic = 'force-dynamic'

// { actie, ...invoer }: taak afronden of beslissing nemen in de huidige stap; 'termijn' laat de termijn verstrijken
export async function POST(request, { params }) {
  if (!isDemo()) return new Response(null, { status: 404 })
  const id = parseInt((await params).id)
  const { actie, ...invoer } = await request.json()
  try {
    return NextResponse.json(await voerUit(id, actie, invoer, author(request)))
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
