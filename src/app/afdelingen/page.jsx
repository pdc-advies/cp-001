import { afdelingen } from '@/lib/server/afdelingen'
import { mailModus } from '@/lib/server/mail'
import { termijnen } from '@/lib/server/termijnen'
import { dynamicsIngesteld, veldkoppeling } from '@/lib/server/dynamics'
import AfdelingenClient from '@/components/AfdelingenClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Afdelingen, meldingen en termijnen · Contractenportaal' }

export default async function AfdelingenPage() {
  const lijst = (await afdelingen()).map(({ code, naam, email, emailLeidinggevende, teamsWebhook }) => ({ code, naam, email, emailLeidinggevende, teamsWebhook }))
  let velden = null
  try { velden = veldkoppeling() } catch { velden = null }
  return (
    <AfdelingenClient
      afdelingen={lijst}
      mail={mailModus()}
      termijnen={Object.values(await termijnen())}
      termijnControle={process.env.TERMIJN_CONTROLE === '1'}
      dynamics={{ ingesteld: dynamicsIngesteld(), velden }}
    />
  )
}
