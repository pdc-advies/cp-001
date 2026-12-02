import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import CustomerDetail from '@/components/CustomerDetail'
import { KLANTWIJZIGING_PREFIX } from '@/lib/klantwijziging'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Klant · Contractenportaal' }

const plain = (o) => JSON.parse(JSON.stringify(o))

export default async function CustomerPage({ params }) {
  const id = parseInt((await params).id)
  if (!id) notFound()
  const customer = await prisma.customer.findUnique({ where: { id } })
  if (!customer) notFound()

  const nummers = [customer.debiteurnummer, customer.debiteurnummerOud].filter(Boolean)
  const [contracts, unlinked, history] = await Promise.all([
    prisma.contract.findMany({ where: { debiteurnummer: { in: nummers } }, orderBy: { contractNumber: 'asc' } }),
    prisma.contract.findMany({ where: { OR: [{ debiteurnummer: null }, { debiteurnummer: '' }] }, orderBy: { contractNumber: 'asc' } }),
    // Klantwijzigingen waarbij deze klant de oude of de nieuwe klant was
    prisma.contractNote.findMany({
      where: { text: { startsWith: KLANTWIJZIGING_PREFIX }, OR: nummers.map((n) => ({ text: { contains: n } })) },
      include: { contract: { select: { id: true, contractNumber: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  return <CustomerDetail customer={plain(customer)} contracts={plain(contracts)} unlinked={plain(unlinked)} history={plain(history)} />
}
