import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { author } from '@/lib/authUser'
import { saveIndexCijfer } from '@/lib/server/indexatie'

export const dynamic = 'force-dynamic'

// Alle indexcijfers (per reeks en jaar)
export async function GET() {
  const rows = await prisma.indexCijfer.findMany({ orderBy: [{ reeks: 'asc' }, { jaar: 'desc' }] })
  return NextResponse.json(rows)
}

// Handmatig vastleggen: { reeks, jaar, waarde, status }
export async function POST(request) {
  try {
    const result = await saveIndexCijfer(await request.json(), author(request))
    return NextResponse.json(result.body, { status: result.status })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
