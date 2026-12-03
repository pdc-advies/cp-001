import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { contractOverzicht, indexatieAanzetten } from '@/lib/server/indexatie'

export const dynamic = 'force-dynamic'

const jaar = (v) => Number(v) || new Date().getFullYear()

// Per contract: sluit de indexeringsformule aan op de huidige prijs? ?prijsjaar=2026
export async function GET(request) {
  try {
    const result = await contractOverzicht(jaar(new URL(request.url).searchParams.get('prijsjaar')))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// Indexatie aan- of uitzetten: { ids: [..], aan: true, prijsjaar }
export async function POST(request) {
  try {
    const body = await request.json()
    const result = await indexatieAanzetten(body, author(request), jaar(body.prijsjaar))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
