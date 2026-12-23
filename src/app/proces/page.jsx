import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { requirements } from '@/lib/requirements'
import { samenvatting } from '@/lib/server/procesWeergave'
import ProcesOverzicht from '@/components/ProcesOverzicht'
import { termijnen, termijnVan } from '@/lib/server/termijnen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Contractproces · Contractenportaal' }

export default async function ProcesOverzichtPage() {
  const demo = isDemo()
  // Buiten de demo alleen contractaanvragen uit het portaal; de CRM-simulatie hoort bij de demo
  const waar = demo ? {} : { contractId: { not: null } }
  const [processen, meldingen, t] = await Promise.all([
    prisma.contractProces.findMany({
      where: waar,
      orderBy: { updatedAt: 'desc' },
      include: { deal: true, contract: true, gebeurtenissen: { where: { soort: { in: ['herinnering', 'escalatie'] } }, select: { soort: true, stap: true, at: true } } },
    }),
    prisma.procesGebeurtenis.findMany({
      where: { soort: { in: ['melding', 'herinnering', 'escalatie'] }, proces: waar },
      orderBy: { id: 'desc' },
      take: 200,
      include: { proces: { include: { deal: { select: { dealNummer: true } }, contract: { select: { contractNumber: true } } } } },
    }),
    termijnen(),
  ])
  const ser = processen.map((p) => {
    const a = samenvatting(p)
    return {
      id: p.id, stap: p.stap, stapSinds: p.stapSinds.toISOString(), createdAt: p.createdAt.toISOString(),
      kop: { nummer: a.nummer, klant: a.klant, onderwerp: a.onderwerp, contractId: a.contractId, contractNummer: a.contractNummer, bron: a.bron, dyn: Boolean(p.crmOpportunityId) },
      termijn: termijnVan(p, t), wachtOpUnit4: p.gegevens?.debiteurAanvraag?.status === 'ontvangen',
      signalen: p.gebeurtenissen.filter((e) => e.stap === p.stap && e.at >= p.stapSinds).map((e) => e.soort),
    }
  })
  const reqs = requirements().map(({ id, titel, status, thema }) => ({ id, titel, status, thema }))
  return (
    <ProcesOverzicht
      processen={ser}
      meldingen={meldingen.map((m) => ({
        id: m.id, soort: m.soort, rol: m.rol, tekst: m.tekst, at: m.at.toISOString(), procesId: m.proces.id,
        nummer: m.proces.deal?.dealNummer ?? m.proces.contract?.contractNumber ?? '',
        aan: m.aan, verzondenOp: m.verzondenOp?.toISOString() ?? null, mailFout: m.mailFout, teamsOp: Boolean(m.teamsOp), teamsFout: m.teamsFout,
      }))}
      requirements={reqs}
      demo={demo}
    />
  )
}
