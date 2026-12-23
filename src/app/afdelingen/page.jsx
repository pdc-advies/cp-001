import { afdelingen } from '@/lib/server/afdelingen'
import { mailModus } from '@/lib/server/mail'
import AfdelingenClient from '@/components/AfdelingenClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Afdelingen en e-mail · Contractenportaal' }

export default async function AfdelingenPage() {
  const lijst = (await afdelingen()).map(({ code, naam, email, emailLeidinggevende }) => ({ code, naam, email, emailLeidinggevende }))
  return <AfdelingenClient afdelingen={lijst} mail={mailModus()} />
}
