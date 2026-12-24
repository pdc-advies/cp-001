import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { samenvatting } from '@/lib/server/procesWeergave'
import ProcesDetail from '@/components/ProcesDetail'
import { termijnen, termijnVan } from '@/lib/server/termijnen'
import { docusignIngesteld, nspStandaard } from '@/lib/server/docusign'
import { sharepointIngesteld } from '@/lib/server/sharepoint'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Contractproces · Contractenportaal' }

export default async function ProcesPage({ params }) {
  const id = parseInt((await params).id)
  const p = await prisma.contractProces.findUnique({ where: { id }, include: { deal: true, contract: true, gebeurtenissen: { orderBy: { id: 'asc' } } } })
  if (!p) notFound()
  const [klanten, btwCodes, t] = await Promise.all([
    prisma.customer.findMany({ select: { debiteurnummer: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.btwCode.findMany({ orderBy: { code: 'asc' } }),
    termijnen(),
  ])
  const proces = {
    id: p.id, soort: p.soort, stap: p.stap, gegevens: p.gegevens, stapSinds: p.stapSinds.toISOString(),
    eindDatum: p.contract?.endDate?.toISOString().slice(0, 10) ?? null, prijsPerM2: p.contract?.pricePerM2 ?? null,
    aanvraag: samenvatting(p), termijn: termijnVan(p, t),
    gebeurtenissen: p.gebeurtenissen.map((g) => ({ ...g, at: g.at.toISOString(), verzondenOp: g.verzondenOp?.toISOString() ?? null, teamsOp: g.teamsOp?.toISOString() ?? null })),
  }
  return <ProcesDetail proces={proces} klanten={klanten} btwCodes={btwCodes.map((b) => ({ code: b.code, description: b.description, percentage: b.percentage }))} demo={isDemo()} koppelingen={{ docusign: docusignIngesteld(), sharepoint: sharepointIngesteld(), nsp: nspStandaard() }} />
}
