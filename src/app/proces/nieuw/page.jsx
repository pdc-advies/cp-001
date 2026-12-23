import { prisma } from '@/lib/prisma'
import ContractAanvraagForm from '@/components/ContractAanvraagForm'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Nieuwe contractaanvraag · Contractenportaal' }

export default async function NieuweAanvraagPage() {
  const klanten = await prisma.customer.findMany({ select: { debiteurnummer: true, name: true }, orderBy: { name: 'asc' } })
  return <ContractAanvraagForm klanten={klanten} />
}
