import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { isDemo } from '@/lib/demo'
import { conceptenBijwerken, correctiesMaken, herberekeningOverzicht } from '@/lib/server/indexatie'

export const dynamic = 'force-dynamic'

// Wat is er gefactureerd en wat zou het nu moeten zijn, met de huidige indexcijfers en contractgegevens
export async function GET() {
  if (!isDemo()) return new Response(null, { status: 404 })
  try {
    const result = await herberekeningOverzicht()
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// { action: 'correcties', keys?: [...] } maakt correctiefacturen; { action: 'concepten' } werkt concepten bij
export async function POST(request) {
  if (!isDemo()) return new Response(null, { status: 404 })
  try {
    const body = await request.json()
    const result = body.action === 'concepten' ? await conceptenBijwerken() : await correctiesMaken(body, author(request))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
