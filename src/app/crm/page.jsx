import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import CrmClient from '@/components/CrmClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'CRM (simulatie) · Contractenportaal' }

export default async function CrmPage() {
  if (!isDemo()) notFound()
  const [deals, klanten] = await Promise.all([
    prisma.crmDeal.findMany({ orderBy: { id: 'desc' }, include: { proces: { select: { id: true, stap: true } } } }),
    prisma.customer.findMany({ select: { debiteurnummer: true, name: true }, orderBy: { name: 'asc' } }),
  ])
  const ser = deals.map((d) => ({ ...d, startDatum: d.startDatum?.toISOString().slice(0, 10) ?? null, createdAt: d.createdAt.toISOString(), updatedAt: d.updatedAt.toISOString() }))
  return <CrmClient deals={ser} klanten={klanten} />
}
