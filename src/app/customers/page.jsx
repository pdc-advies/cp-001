import { prisma } from '@/lib/prisma'
import CustomersClient from '@/components/CustomersClient'

export const dynamic = 'force-dynamic'

export default async function CustomersPage() {
  let customers = []
  let contractCounts = {}
  try {
    const [rows, perDebiteur] = await Promise.all([
      prisma.customer.findMany({ orderBy: { debiteurnummer: 'asc' } }),
      prisma.contract.groupBy({ by: ['debiteurnummer'], _count: { _all: true } }),
    ])
    customers = rows
    contractCounts = Object.fromEntries(perDebiteur.filter(r => r.debiteurnummer).map(r => [r.debiteurnummer, r._count._all]))
  } catch {}
  return <CustomersClient initialCustomers={customers} contractCounts={contractCounts} />
}
