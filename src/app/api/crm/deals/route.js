import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { author } from '@/lib/authUser'
import { dealVelden } from '@/lib/server/crm'
import { volgendDealNummer } from '@/lib/server/proces'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!isDemo()) return new Response(null, { status: 404 })
  const deals = await prisma.crmDeal.findMany({ orderBy: { id: 'desc' }, include: { proces: { select: { id: true, stap: true } } } })
  return NextResponse.json(deals)
}

// Nieuwe deal in CRM (simulatie)
export async function POST(request) {
  if (!isDemo()) return new Response(null, { status: 404 })
  const { data, error } = dealVelden(await request.json())
  if (error) return NextResponse.json({ error }, { status: 400 })
  const deal = await prisma.$transaction(async (tx) =>
    tx.crmDeal.create({ data: { ...data, dealNummer: await volgendDealNummer(tx), createdBy: author(request) } }))
  return NextResponse.json(deal, { status: 201 })
}
