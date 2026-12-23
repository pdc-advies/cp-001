import { prisma } from '@/lib/prisma'
import { ROLLEN, STAPPEN, isTaak } from '@/lib/proces/definitie'
import { plusWerkdagen, werkdagenTussen } from '@/lib/werkdagen'
import { afdelingen } from '@/lib/server/afdelingen'
import { stuurMail } from '@/lib/server/mail'
import { stuurTeams } from '@/lib/server/teams'

const STANDAARD_ESCALATIE = 2

// Termijnen per stap: vastgelegde waarden, anders de aanname uit de procesdefinitie
export async function termijnen(tx = prisma) {
  const rijen = Object.fromEntries((await tx.stapTermijn.findMany()).map((r) => [r.stap, r]))
  return Object.fromEntries(
    Object.entries(STAPPEN).filter(([, s]) => s.termijn).map(([k, s]) => [k, {
      stap: k, code: s.termijn, label: s.label, rol: s.rol,
      werkdagen: rijen[k]?.werkdagen ?? s.dagen, escalatieNa: rijen[k]?.escalatieNa ?? STANDAARD_ESCALATIE, vastgesteld: Boolean(rijen[k]),
    }]),
  )
}

// Termijnstatus van een proces in zijn huidige stap
export function termijnVan(p, t, nu = new Date()) {
  const tt = t[p.stap]
  if (!tt || !isTaak(p.stap)) return null
  const deadline = plusWerkdagen(p.stapSinds, tt.werkdagen)
  const escalatie = plusWerkdagen(deadline, tt.escalatieNa)
  const rest = werkdagenTussen(nu, deadline)
  return { code: tt.code, werkdagen: tt.werkdagen, escalatieNa: tt.escalatieNa, deadline: deadline.toISOString(), escalatie: escalatie.toISOString(), teLaat: nu > deadline, rest, vastgesteld: tt.vastgesteld }
}

// Verlopen termijnen: eerst een herinnering aan de afdeling; blijft de taak liggen, dan escalatieNa werkdagen na de
// herinnering een e-mail aan de leidinggevende.
// Elke stap krijgt per keer dat hij start hooguit één herinnering en één escalatie.
export async function controleerTermijnen(baseUrl = process.env.APP_URL ?? '') {
  const t = await termijnen()
  const nu = new Date()
  const adres = Object.fromEntries((await afdelingen()).map((a) => [a.code, a]))
  const open = await prisma.contractProces.findMany({
    where: { stap: { in: Object.keys(t) } },
    include: { contract: { select: { contractNumber: true, customerName: true } }, deal: { select: { dealNummer: true, klantNaam: true } } },
  })
  const resultaat = { gecontroleerd: open.length, herinneringen: 0, escalaties: 0 }
  for (const p of open) {
    const tv = termijnVan(p, t, nu)
    if (!tv?.teLaat) continue
    const eerder = await prisma.procesGebeurtenis.findMany({ where: { procesId: p.id, stap: p.stap, soort: { in: ['herinnering', 'escalatie'] }, at: { gte: p.stapSinds } }, select: { soort: true, at: true } })
    const st = STAPPEN[p.stap]
    const rol = ROLLEN[st.rol].label
    const wie = p.contract ? `${p.contract.contractNumber} (${p.contract.customerName})` : `${p.deal?.dealNummer} (${p.deal?.klantNaam ?? 'klant'})`
    const link = `${baseUrl}/proces/${p.id}`
    let ev = null
    const herinnering = eerder.find((e) => e.soort === 'herinnering')
    if (!herinnering) {
      ev = { soort: 'herinnering', aan: adres[st.rol]?.email, tekst: `Termijn ${tv.code} (${tv.werkdagen} werkdagen) verstreken: herinnering aan ${rol}`, onderwerp: `[Contractenportaal] Herinnering: ${st.label} — ${wie}` }
    } else if (!eerder.some((e) => e.soort === 'escalatie') && nu > plusWerkdagen(herinnering.at, tv.escalatieNa)) {
      ev = { soort: 'escalatie', aan: adres[st.rol]?.emailLeidinggevende, tekst: `Termijn ${tv.code} ruim verstreken: escalatie aan de leidinggevende van ${rol}`, onderwerp: `[Contractenportaal] Escalatie: ${st.label} — ${wie}` }
    }
    if (!ev) continue
    const r = ev.aan
      ? await stuurMail({ aan: ev.aan, onderwerp: ev.onderwerp, tekst: `${ev.tekst}.\n\nTaak: ${st.label}\nIn deze stap sinds: ${p.stapSinds.toLocaleDateString('nl-NL')}\nTermijn: ${tv.werkdagen} werkdagen, verstreken op ${new Date(tv.deadline).toLocaleDateString('nl-NL')}\nOpenen: ${link}` })
      : { fout: ev.soort === 'escalatie' ? `Geen e-mailadres van de leidinggevende ingesteld voor ${rol}` : `Geen e-mailadres ingesteld voor ${rol}` }
    // Herinnering ook in het Teams-kanaal van de afdeling; de escalatie gaat alleen per e-mail naar de leidinggevende
    const webhook = ev.soort === 'herinnering' ? adres[st.rol]?.teamsWebhook : null
    const teams = webhook ? await stuurTeams(webhook, { titel: `Herinnering: ${st.label} — ${wie}`, tekst: ev.tekst, link }) : null
    await prisma.procesGebeurtenis.create({
      data: { ...(teams ? (teams.ok ? { teamsOp: new Date() } : { teamsFout: teams.fout }) : {}), procesId: p.id, stap: p.stap, rol: st.rol, soort: ev.soort, tekst: ev.tekst, door: 'systeem', aan: ev.aan ?? null, ...(r.ok ? { verzondenOp: new Date() } : { mailFout: r.fout }) },
    })
    resultaat[ev.soort === 'herinnering' ? 'herinneringen' : 'escalaties']++
  }
  return resultaat
}

// Periodieke controle in de server, alleen waar TERMIJN_CONTROLE=1 staat (één omgeving, anders dubbele mails)
let gestart = false
export function startTermijnControle() {
  if (gestart) return
  gestart = true
  const minuten = Number(process.env.TERMIJN_CONTROLE_MINUTEN) || 30
  const run = () => controleerTermijnen().catch((e) => console.error('Termijncontrole mislukt:', e.message))
  setTimeout(run, 60_000)
  setInterval(run, minuten * 60_000)
  console.log(`Termijncontrole contractproces: elke ${minuten} minuten`)
}
