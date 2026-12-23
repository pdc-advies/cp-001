import { NextResponse } from 'next/server'
import { afdelingen } from '@/lib/server/afdelingen'
import { stuurMail, basisUrl } from '@/lib/server/mail'
import { stuurTeams } from '@/lib/server/teams'

export const dynamic = 'force-dynamic'

// { code, kanaal: 'mail' | 'teams' }: testbericht naar de mailbox of het Teams-kanaal van de afdeling
export async function POST(request) {
  const { code, kanaal = 'mail' } = await request.json()
  const a = (await afdelingen()).find((x) => x.code === code)
  const link = `${basisUrl(request)}/proces`
  if (kanaal === 'teams') {
    if (!a?.teamsWebhook) return NextResponse.json({ error: 'Stel eerst een Teams-webhook in voor deze afdeling' }, { status: 400 })
    const r = await stuurTeams(a.teamsWebhook, { titel: 'Testbericht contractproces', tekst: `Meldingen over nieuwe taken voor ${a.naam} komen in dit kanaal binnen.`, link })
    return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.fout }, { status: 400 })
  }
  if (!a?.email) return NextResponse.json({ error: 'Stel eerst een e-mailadres in voor deze afdeling' }, { status: 400 })
  const r = await stuurMail({
    aan: a.email,
    onderwerp: '[Contractenportaal] Testmail meldingen contractproces',
    tekst: `Dit is een testmail voor de afdeling ${a.naam}. Meldingen over nieuwe taken in het contractproces komen op dit adres binnen.\n\n${link}`,
  })
  return r.ok ? NextResponse.json({ ok: true, aan: a.email }) : NextResponse.json({ error: r.fout }, { status: 400 })
}
