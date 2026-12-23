import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import ProcesDetail from '@/components/ProcesDetail'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Contractproces · Contractenportaal' }

export default async function ProcesPage({ params }) {
  if (!isDemo()) notFound()
  const id = parseInt((await params).id)
  const p = await prisma.contractProces.findUnique({ where: { id }, include: { deal: true, gebeurtenissen: { orderBy: { id: 'asc' } } } })
  if (!p) notFound()
  const [klanten, btwCodes] = await Promise.all([
    prisma.customer.findMany({ select: { debiteurnummer: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.btwCode.findMany({ orderBy: { code: 'asc' } }),
  ])
  const proces = {
    ...p,
    stapSinds: p.stapSinds.toISOString(), createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
    deal: { ...p.deal, startDatum: p.deal.startDatum?.toISOString().slice(0, 10) ?? null, createdAt: undefined, updatedAt: undefined },
    gebeurtenissen: p.gebeurtenissen.map((g) => ({ ...g, at: g.at.toISOString() })),
  }
  return <ProcesDetail proces={proces} klanten={klanten} btwCodes={btwCodes.map((b) => ({ code: b.code, description: b.description, percentage: b.percentage }))} />
}
