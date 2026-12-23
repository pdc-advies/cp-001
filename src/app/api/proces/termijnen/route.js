import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { STAPPEN } from '@/lib/proces/definitie'
import { controleerTermijnen, termijnen } from '@/lib/server/termijnen'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(Object.values(await termijnen()))
}

// { stap, werkdagen, escalatieNa }: termijn van een stap vastleggen (T1–T7)
export async function PUT(request) {
  const b = await request.json()
  if (!STAPPEN[b.stap]?.termijn) return NextResponse.json({ error: 'Deze stap heeft geen termijn' }, { status: 400 })
  const werkdagen = Number(b.werkdagen), escalatieNa = Number(b.escalatieNa)
  if (!Number.isInteger(werkdagen) || werkdagen < 1 || werkdagen > 120 || !Number.isInteger(escalatieNa) || escalatieNa < 1 || escalatieNa > 60)
    return NextResponse.json({ error: 'Vul hele werkdagen in: termijn 1–120, escalatie 1–60' }, { status: 400 })
  const r = await prisma.stapTermijn.upsert({ where: { stap: b.stap }, create: { stap: b.stap, werkdagen, escalatieNa }, update: { werkdagen, escalatieNa } })
  return NextResponse.json(r)
}

// Termijnen nu controleren: herinneringen en escalaties voor verlopen taken
export async function POST(request) {
  return NextResponse.json(await controleerTermijnen(basisUrl(request)))
}
