import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { author } from '@/lib/authUser'
import { ProcesFout, voerUit, verstuurMeldingen } from '@/lib/server/proces'
import { verversUitCrm, terugmeldenAanCrm } from '@/lib/server/dynamics'
import { verstuurEnvelop } from '@/lib/server/docusign'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// { actie, ...invoer }: taak afronden of beslissing nemen in de huidige stap; daarna meldingen versturen.
// CRM-acties: crm_verversen (gegevens opnieuw ophalen) en crm_terugmelden (opnieuw proberen na een fout);
// docusign_versturen: envelop naar klant en NSP.
export async function POST(request, { params }) {
  const id = parseInt((await params).id)
  const { actie, ...invoer } = await request.json()
  const url = basisUrl(request)
  try {
    if (actie === 'crm_verversen') return NextResponse.json(await verversUitCrm(id, author(request)))
    if (actie === 'docusign_versturen') return NextResponse.json(await verstuurEnvelop(id, invoer, author(request)))
    if (actie === 'crm_terugmelden') {
      const r = await terugmeldenAanCrm(id, url)
      if (!r) return NextResponse.json({ error: 'Dit proces heeft geen actief contract uit CRM' }, { status: 400 })
      return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.fout }, { status: 400 })
    }
    const p = await voerUit(id, actie, invoer, author(request))
    await verstuurMeldingen(id, url)
    const na = await prisma.contractProces.findUnique({ where: { id }, select: { stap: true, crmOpportunityId: true, gegevens: true } })
    if (na?.stap === 'afgerond' && na.crmOpportunityId && !na.gegevens?.crmTerugmelding) await terugmeldenAanCrm(id, url)
    return NextResponse.json(p)
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
