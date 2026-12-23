import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

// Wijzigingshistorie van één contract, nieuwste eerst
export async function GET(request, { params }) {
  const id = parseInt((await params).id)
  const changes = await prisma.contractChange.findMany({ where: { contractId: id }, orderBy: [{ changedAt: 'desc' }, { id: 'desc' }] })
  return NextResponse.json(changes)
}
