import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { stamVoor, volgendNummer } from '@/lib/contractNumbering'
import { nummerBezet } from '@/lib/server/contracts'

export const dynamic = 'force-dynamic'

// ?land=NL&code=OVET (&jaar=2026 voor BE) → voorstel voor het volgende nummer
// ?controleer=OVET0012 (&behalve=id) → of het nummer al bestaat
export async function GET(request) {
  const q = new URL(request.url).searchParams
  if (q.has('controleer')) {
    const bezet = await nummerBezet(q.get('controleer'), Number(q.get('behalve')) || null)
    return NextResponse.json({ bestaat: Boolean(bezet), contractId: bezet?.id ?? null })
  }
  const s = stamVoor({ land: q.get('land'), code: q.get('code'), jaar: q.get('jaar') })
  if (s.error) return NextResponse.json({ error: s.error }, { status: 400 })
  const bestaande = await prisma.contract.findMany({
    where: { contractNumber: { startsWith: s.stam, mode: 'insensitive' } },
    select: { contractNumber: true },
  })
  return NextResponse.json(volgendNummer(s.stam, s.breedte, bestaande.map((c) => c.contractNumber)))
}
