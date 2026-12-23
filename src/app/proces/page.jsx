import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { requirements } from '@/lib/requirements'
import ProcesOverzicht from '@/components/ProcesOverzicht'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Contractproces · Contractenportaal' }

export default async function ProcesOverzichtPage() {
  if (!isDemo()) notFound()
  const [processen, meldingen] = await Promise.all([
    prisma.contractProces.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { deal: { select: { id: true, dealNummer: true, klantNaam: true, onderwerp: true, contractNummer: true, contractId: true } }, gebeurtenissen: { where: { soort: { in: ['herinnering', 'escalatie'] } }, select: { soort: true, stap: true, at: true } } },
    }),
    prisma.procesGebeurtenis.findMany({
      where: { soort: { in: ['melding', 'herinnering', 'escalatie'] } },
      orderBy: { id: 'desc' },
      take: 200,
      include: { proces: { select: { id: true, deal: { select: { dealNummer: true } } } } },
    }),
  ])
  const ser = processen.map((p) => ({
    id: p.id, stap: p.stap, deal: p.deal, stapSinds: p.stapSinds.toISOString(), createdAt: p.createdAt.toISOString(),
    signalen: p.gebeurtenissen.filter((e) => e.stap === p.stap && e.at >= p.stapSinds).map((e) => e.soort),
  }))
  const reqs = requirements().map(({ id, titel, status, thema }) => ({ id, titel, status, thema }))
  return (
    <ProcesOverzicht
      processen={ser}
      meldingen={meldingen.map((m) => ({ id: m.id, soort: m.soort, rol: m.rol, tekst: m.tekst, at: m.at.toISOString(), procesId: m.proces.id, deal: m.proces.deal.dealNummer }))}
      requirements={reqs}
    />
  )
}
