import { prisma } from '@/lib/prisma'
import { EINDSTAPPEN } from '@/lib/proces/definitie'
import { notFound } from 'next/navigation'
import ContractEditForm from '@/components/ContractEditForm'
import { isDemo } from '@/lib/demo'

export const dynamic = 'force-dynamic'

function serializeDate(d) {
  return d ? (d instanceof Date ? d.toISOString().split('T')[0] : String(d).split('T')[0]) : null
}

export default async function ContractEditPage({ params, searchParams }) {
  // Alleen vaste terugroutes toestaan (geen vrije URL's)
  const terug = (await searchParams)?.terug
  const returnTo = terug === 'kaart' ? `/kaart?contract=${parseInt(params.id)}` : '/'
  let contract, customers = [], btwCodes = [], indexCijfers = []
  try {
    ;[contract, customers, btwCodes, indexCijfers] = await Promise.all([
      prisma.contract.findFirst({ where: { id: parseInt(params.id) } }),
      prisma.customer.findMany({ orderBy: { debiteurnummer: 'asc' } }),
      prisma.btwCode.findMany({ orderBy: { code: 'asc' } }),
      prisma.indexCijfer.findMany({ select: { reeks: true, jaar: true, waarde: true, status: true, bron: true } }),
    ])
  } catch {}

  if (!contract) notFound()
  // Processen bij dit contract: de aanvraag (portaal of CRM-deal) en eventuele vervolgprocessen; het lopende gaat voor
  const alle = await prisma.contractProces.findMany({ where: { OR: [{ contractId: contract.id }, { deal: { contractId: contract.id } }] }, select: { id: true, stap: true, soort: true }, orderBy: { id: 'desc' } }).catch(() => [])
  const proces = alle.find((p) => !EINDSTAPPEN.includes(p.stap)) ?? alle.find((p) => p.soort === 'nieuw') ?? null

  const serialized = {
    ...contract,
    startDate: serializeDate(contract.startDate),
    endDate: serializeDate(contract.endDate),
    invoiceStartDate: serializeDate(contract.invoiceStartDate),
    invoiceEndDate: serializeDate(contract.invoiceEndDate),
    createdAt: contract.createdAt.toISOString(),
    updatedAt: contract.updatedAt.toISOString(),
  }

  return <ContractEditForm contract={serialized} customers={customers} btwCodes={btwCodes} indexCijfers={indexCijfers} returnTo={returnTo} demo={isDemo()} proces={proces} />
}
