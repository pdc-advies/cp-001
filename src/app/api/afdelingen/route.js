import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { AFDELING_CODES, afdelingen, geldigEmail } from '@/lib/server/afdelingen'
import { mailModus } from '@/lib/server/mail'
import { ROLLEN } from '@/lib/proces/definitie'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ afdelingen: await afdelingen(), mail: mailModus() })
}

// { code, email, emailLeidinggevende }: gedeelde mailbox van een afdeling (nooit een persoon als eigenaar van taken)
export async function PUT(request) {
  const b = await request.json()
  if (!AFDELING_CODES.includes(b.code)) return NextResponse.json({ error: 'Onbekende afdeling' }, { status: 400 })
  const email = String(b.email ?? '').trim() || null
  const emailLeidinggevende = String(b.emailLeidinggevende ?? '').trim() || null
  if (!geldigEmail(email) || !geldigEmail(emailLeidinggevende)) return NextResponse.json({ error: 'Vul een geldig e-mailadres in (één adres per veld)' }, { status: 400 })
  const a = await prisma.afdeling.upsert({
    where: { code: b.code },
    create: { code: b.code, naam: ROLLEN[b.code].label, email, emailLeidinggevende },
    update: { email, emailLeidinggevende },
  })
  return NextResponse.json(a)
}
