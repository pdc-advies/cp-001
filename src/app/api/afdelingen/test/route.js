import { NextResponse } from 'next/server'
import { afdelingen } from '@/lib/server/afdelingen'
import { stuurMail, basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

// { code }: testmail naar de mailbox van de afdeling
export async function POST(request) {
  const { code } = await request.json()
  const a = (await afdelingen()).find((x) => x.code === code)
  if (!a?.email) return NextResponse.json({ error: 'Stel eerst een e-mailadres in voor deze afdeling' }, { status: 400 })
  const r = await stuurMail({
    aan: a.email,
    onderwerp: '[Contractenportaal] Testmail meldingen contractproces',
    tekst: `Dit is een testmail voor de afdeling ${a.naam}. Meldingen over nieuwe taken in het contractproces komen op dit adres binnen.\n\n${basisUrl(request)}/proces`,
  })
  return r.ok ? NextResponse.json({ ok: true, aan: a.email }) : NextResponse.json({ error: r.fout }, { status: 400 })
}
