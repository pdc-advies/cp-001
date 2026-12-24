import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { AFDELING_CODES, afdelingen, geldigEmail } from '@/lib/server/afdelingen'
import { mailModus } from '@/lib/server/mail'
import { ROLLEN } from '@/lib/proces/definitie'
import { geldigeTeamsUrl } from '@/lib/server/teams'
import { termijnen } from '@/lib/server/termijnen'
import { dynamicsIngesteld } from '@/lib/server/dynamics'
import { docusignIngesteld } from '@/lib/server/docusign'
import { sharepointIngesteld } from '@/lib/server/sharepoint'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    afdelingen: await afdelingen(), mail: mailModus(), termijnen: Object.values(await termijnen()),
    termijnControle: process.env.TERMIJN_CONTROLE === '1', dynamics: dynamicsIngesteld(), docusign: docusignIngesteld(), sharepoint: sharepointIngesteld(),
  })
}

// { code, email, emailLeidinggevende, teamsWebhook }: gedeelde mailbox van een afdeling (nooit een persoon als eigenaar van taken)
export async function PUT(request) {
  const b = await request.json()
  if (!AFDELING_CODES.includes(b.code)) return NextResponse.json({ error: 'Onbekende afdeling' }, { status: 400 })
  const email = String(b.email ?? '').trim() || null
  const emailLeidinggevende = String(b.emailLeidinggevende ?? '').trim() || null
  const teamsWebhook = String(b.teamsWebhook ?? '').trim() || null
  if (!geldigEmail(email) || !geldigEmail(emailLeidinggevende)) return NextResponse.json({ error: 'Vul een geldig e-mailadres in (één adres per veld)' }, { status: 400 })
  if (!geldigeTeamsUrl(teamsWebhook)) return NextResponse.json({ error: 'Het Teams-webhookadres moet een https-adres van Microsoft zijn (Teams Workflows of een inkomende webhook)' }, { status: 400 })
  const a = await prisma.afdeling.upsert({
    where: { code: b.code },
    create: { code: b.code, naam: ROLLEN[b.code].label, email, emailLeidinggevende, teamsWebhook },
    update: { email, emailLeidinggevende, teamsWebhook },
  })
  return NextResponse.json(a)
}
