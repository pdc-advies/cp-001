import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { isDemo } from '@/lib/demo'
import { createManualCredit } from '@/lib/server/invoices'

// Handmatige creditnota (concept) op een geboekte contractfactuur
export async function POST(request, { params }) {
  if (!isDemo()) return new Response(null, { status: 404 })
  try {
    const id = parseInt((await params).id)
    const result = await createManualCredit(id, await request.json(), author(request))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
