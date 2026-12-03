import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { cbsOphalen } from '@/lib/server/indexatie'

export const dynamic = 'force-dynamic'

// Haalt de CPI-jaarcijfers op bij het CBS (open data) en werkt de tabel bij
export async function POST(request) {
  try {
    const result = await cbsOphalen(author(request))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: `Ophalen bij het CBS mislukt: ${err.message}` }, { status: 502 })
  }
}
