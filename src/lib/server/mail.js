import nodemailer from 'nodemailer'

// E-mail via SMTP. Instellen met SMTP_URL (bv. smtps://gebruiker:wachtwoord@smtp.voorbeeld.nl:465) en MAIL_FROM.
// Zonder SMTP_URL wordt niets verstuurd en krijgt de melding de reden mee. SMTP_URL=log verstuurt niet maar
// bouwt het bericht wel op (om te testen).
let transport = null
const maak = () => {
  const url = process.env.SMTP_URL
  if (!url) return null
  if (url === 'log') return nodemailer.createTransport({ jsonTransport: true })
  return nodemailer.createTransport(url)
}

export const mailIngesteld = () => Boolean(process.env.SMTP_URL)
export const mailModus = () => (!process.env.SMTP_URL ? 'uit' : process.env.SMTP_URL === 'log' ? 'log' : 'smtp')

// → { ok: true } of { fout }
export async function stuurMail({ aan, onderwerp, tekst }) {
  if (!process.env.SMTP_URL) return { fout: 'Geen mailserver ingesteld (SMTP_URL)' }
  try {
    transport ??= maak()
    await transport.sendMail({ from: process.env.MAIL_FROM || 'Contractenportaal <no-reply@localhost>', to: aan, subject: onderwerp, text: tekst })
    return { ok: true }
  } catch (e) {
    return { fout: `Versturen mislukt: ${e.message}`.slice(0, 300) }
  }
}

// Basis-URL voor links in e-mails: APP_URL, anders het adres waarop het verzoek binnenkwam
export function basisUrl(request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '')
  const h = request.headers
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') || host?.startsWith('127.') ? 'http' : 'https')
  return host ? `${proto}://${host}` : ''
}
