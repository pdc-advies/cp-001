import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { author } from '@/lib/authUser'
import { ProcesFout, voerUit, verstuurMeldingen } from '@/lib/server/proces'
import { naarSharePoint, sharepointIngesteld } from '@/lib/server/sharepoint'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// Getekende akte vastleggen (PROC-11): multipart met datum, nummer en het bestand (PDF). Met SharePoint gaat
// het bestand naar de contractmap; zonder SharePoint kan een link naar het archief worden meegegeven.
export async function POST(request, { params }) {
  const id = parseInt((await params).id)
  const f = await request.formData()
  const bestand = f.get('bestand')
  const door = author(request)
  try {
    let link = String(f.get('link') ?? '').trim() || null
    let sharepoint = false
    if (bestand && typeof bestand === 'object' && bestand.size > 0) {
      if (!sharepointIngesteld()) return NextResponse.json({ error: 'SharePoint is niet ingesteld; geef een link naar de akte op' }, { status: 400 })
      if (bestand.type && bestand.type !== 'application/pdf') return NextResponse.json({ error: 'Upload de akte als PDF' }, { status: 400 })
      const p = await prisma.contractProces.findUnique({ where: { id }, include: { contract: true, deal: true } })
      if (!p || p.stap !== 'notaris') return NextResponse.json({ error: 'Het proces staat niet bij het notaristraject' }, { status: 400 })
      const nummer = String(f.get('nummer') ?? '').trim()
      if (!nummer || !f.get('datum')) return NextResponse.json({ error: 'Vul de datum en het aktenummer in' }, { status: 400 })
      try {
        link = (await naarSharePoint({ contractNummer: p.contract?.contractNumber ?? p.deal?.dealNummer, bestandsnaam: `Akte ${nummer}.pdf`, inhoud: Buffer.from(await bestand.arrayBuffer()) })).webUrl
      } catch (e) {
        return NextResponse.json({ error: e.message }, { status: 502 })
      }
      sharepoint = true
    }
    const r = await voerUit(id, 'akte', { datum: f.get('datum'), nummer: f.get('nummer'), link, sharepoint }, door)
    await verstuurMeldingen(id, basisUrl(request))
    return NextResponse.json(r)
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
