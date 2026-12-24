import { prisma } from '@/lib/prisma'
import ContractsClient from '@/components/ContractsClient'
import { EINDSTAPPEN } from '@/lib/proces/definitie'

export const dynamic = 'force-dynamic'

export default async function ContractsPage() {
  let serialized = []
  let customers = []
  try {
    const [contracts, rawCustomers, lopend] = await Promise.all([
      prisma.contract.findMany({ orderBy: { id: 'desc' } }),
      prisma.customer.findMany({ orderBy: { debiteurnummer: 'asc' } }),
      // Lopende processen (contractaanvraag of vervolg): welke stap en welke afdeling aan zet is
      prisma.contractProces.findMany({ where: { contractId: { not: null }, stap: { notIn: EINDSTAPPEN } }, select: { id: true, contractId: true, stap: true, soort: true } }),
    ])
    const procesVan = Object.fromEntries(lopend.map((p) => [p.contractId, { id: p.id, stap: p.stap, soort: p.soort }]))
    const d = v => v instanceof Date ? v.toISOString() : (v ?? null)
    serialized = contracts.map(c => ({
      ...c,
      startDate: d(c.startDate),
      endDate: d(c.endDate),
      invoiceStartDate: d(c.invoiceStartDate),
      invoiceEndDate: d(c.invoiceEndDate),
      createdAt: d(c.createdAt),
      updatedAt: d(c.updatedAt),
      proces: procesVan[c.id] ?? null,
    }))
    customers = rawCustomers
  } catch {
    // DATABASE_URL not set (local dev without DB)
  }

  return <ContractsClient initialContracts={serialized} initialCustomers={customers} />
}
