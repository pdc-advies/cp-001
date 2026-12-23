import { prisma } from '@/lib/prisma'
import { requirements } from '@/lib/requirements'
import RequirementsClient from '@/components/RequirementsClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Requirements · Contractenportaal' }

// Welke story waar in het portaal te zien is. Links gaan naar een voorbeeldcontract met een geboekte factuur.
export default async function RequirementsPage() {
  let voorbeelden = {}
  try {
    const factuur = await prisma.invoice.findFirst({ where: { type: 'contract', status: 'geboekt', credited: false }, orderBy: { id: 'desc' } })
    const contract = factuur ? { id: factuur.contractId } : await prisma.contract.findFirst({ where: { status: 'active' }, orderBy: { id: 'asc' } })
    voorbeelden = { contract: contract?.id, factuur: factuur?.id }
  } catch {}
  return <RequirementsClient stories={requirements(voorbeelden)} />
}
