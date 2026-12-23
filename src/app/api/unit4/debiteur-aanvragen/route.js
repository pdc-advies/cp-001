import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'

export const dynamic = 'force-dynamic'

// Unit4-simulatie: binnengekomen aanvragen voor nieuwe debiteuren
export async function GET() {
  if (!isDemo()) return NextResponse.json({ error: 'Niet beschikbaar' }, { status: 404 })
  return NextResponse.json(await prisma.unit4DebiteurAanvraag.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }))
}
