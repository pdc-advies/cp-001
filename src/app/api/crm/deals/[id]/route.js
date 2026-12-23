import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { author } from '@/lib/authUser'
import { dealVelden } from '@/lib/server/crm'
import { ProcesFout, startProces, verwijderSimulatie, verstuurMeldingen } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

const antwoord = async (fn) => {
  try {
    return NextResponse.json((await fn()) ?? { ok: true })
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}

// Deal bijwerken in CRM; kan zolang het contractproces nog niet voorbij de aanvraag is (CRM is de bron)
export async function PUT(request, { params }) {
  if (!isDemo()) return new Response(null, { status: 404 })
  const id = parseInt((await params).id)
  const deal = await prisma.crmDeal.findUnique({ where: { id }, include: { proces: true } })
  if (!deal) return NextResponse.json({ error: 'Deal niet gevonden' }, { status: 404 })
  if (deal.proces && !['aanvraag', 'ontbrekend'].includes(deal.proces.stap))
    return NextResponse.json({ error: 'De contractaanvraag is al bij Legal of verder; wijzigingen lopen nu via het contractproces' }, { status: 400 })
  const { data, error } = dealVelden(await request.json())
  if (error) return NextResponse.json({ error }, { status: 400 })
  return NextResponse.json(await prisma.crmDeal.update({ where: { id }, data }))
}

// { actie: 'winnen' } start het contractproces; { actie: 'verliezen' } sluit de deal af
export async function POST(request, { params }) {
  if (!isDemo()) return new Response(null, { status: 404 })
  const id = parseInt((await params).id)
  const { actie } = await request.json()
  return antwoord(async () => {
    if (actie === 'winnen') {
      const p = await startProces(id, author(request))
      await verstuurMeldingen(p.id, basisUrl(request))
      return p
    }
    if (actie === 'verliezen') {
      const deal = await prisma.crmDeal.findUnique({ where: { id } })
      if (deal?.fase !== 'onderhandeling') throw new ProcesFout('Alleen een deal in onderhandeling kan verloren worden')
      return prisma.crmDeal.update({ where: { id }, data: { fase: 'verloren' } })
    }
    throw new ProcesFout('Onbekende actie')
  })
}

// Simulatie opruimen (deal, proces en het aangemaakte contract)
export async function DELETE(request, { params }) {
  if (!isDemo()) return new Response(null, { status: 404 })
  const id = parseInt((await params).id)
  return antwoord(() => verwijderSimulatie(id, author(request)))
}
