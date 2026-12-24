'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Mail, MessageSquare } from 'lucide-react'

const input = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const MODUS = {
  uit: { cls: 'border-amber-200 bg-amber-50 text-amber-900', tekst: 'Er is nog geen mailserver ingesteld. Meldingen worden vastgelegd maar niet gemaild; bij elke melding staat waarom. Stel SMTP_URL en MAIL_FROM in op de server om e-mail aan te zetten.' },
  log: { cls: 'border-blue-200 bg-blue-50 text-blue-900', tekst: 'Testmodus: berichten worden opgebouwd maar niet echt verstuurd (SMTP_URL=log).' },
  smtp: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', tekst: 'E-mail staat aan. Meldingen gaan naar de mailbox van de afdeling die aan zet is.' },
}

// Gedeelde mailbox per afdeling voor meldingen uit het contractproces (taken op afdeling, nooit op persoon)
export default function AfdelingenClient({ afdelingen, mail, termijnen = [], termijnControle = false, dynamics = { ingesteld: false }, docusign = false, sharepoint = false }) {
  const [tt, setTt] = useState(termijnen)
  const [tStatus, setTStatus] = useState({})
  const zetT = (stap, k) => (e) => setTt(tt.map((t) => (t.stap === stap ? { ...t, [k]: e.target.value } : t)))
  const bewaarT = async (t) => {
    const res = await fetch('/api/proces/termijnen', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) })
    const d = await res.json().catch(() => ({}))
    setTStatus({ ...tStatus, [t.stap]: res.ok ? { ok: 'Opgeslagen' } : { fout: d.error } })
    if (res.ok) setTt(tt.map((x) => (x.stap === t.stap ? { ...x, vastgesteld: true } : x)))
  }
  const [rijen, setRijen] = useState(afdelingen)
  const [status, setStatus] = useState({})
  const zet = (code, k) => (e) => setRijen(rijen.map((r) => (r.code === code ? { ...r, [k]: e.target.value } : r)))

  const bewaar = async (r) => {
    setStatus({ ...status, [r.code]: { bezig: true } })
    const res = await fetch('/api/afdelingen', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) })
    const d = await res.json().catch(() => ({}))
    setStatus({ ...status, [r.code]: res.ok ? { ok: 'Opgeslagen' } : { fout: d.error } })
  }
  const test = async (r, kanaal = 'mail') => {
    setStatus({ ...status, [r.code]: { bezig: true } })
    const res = await fetch('/api/afdelingen/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: r.code, kanaal }) })
    const d = await res.json().catch(() => ({}))
    setStatus({ ...status, [r.code]: res.ok ? { ok: kanaal === 'teams' ? 'Testbericht in Teams geplaatst' : `Testmail verstuurd aan ${d.aan}` } : { fout: d.error } })
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/proces" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Terug naar het contractproces"><ArrowLeft className="w-5 h-5" /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Afdelingen, meldingen en termijnen</h1>
          <p className="text-sm text-gray-500">Waar meldingen uit het contractproces naartoe gaan (e-mail en Teams) en hoeveel werkdagen een afdeling per stap heeft. Gebruik gedeelde mailboxen en kanalen, geen persoonlijke adressen.</p>
        </div>
      </div>
      <div className={`rounded-lg border px-4 py-3 text-sm ${MODUS[mail].cls}`}>{MODUS[mail].tekst}</div>
      <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
        {rijen.map((r) => (
          <div key={r.code} className="grid grid-cols-[150px_1fr_1fr_1fr_auto] items-end gap-3 p-4">
            <p className="pb-2 text-sm font-medium text-gray-800">{r.naam}</p>
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Mailbox afdeling</span><input id={`email-${r.code}`} type="email" value={r.email ?? ''} onChange={zet(r.code, 'email')} className={input} placeholder="afdeling@organisatie.nl" /></label>
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Leidinggevende (escalatie)</span><input id={`lg-${r.code}`} type="email" value={r.emailLeidinggevende ?? ''} onChange={zet(r.code, 'emailLeidinggevende')} className={input} /></label>
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Teams-webhook kanaal (optioneel)</span><input id={`teams-${r.code}`} value={r.teamsWebhook ?? ''} onChange={zet(r.code, 'teamsWebhook')} className={input} placeholder="https://…webhook.office.com/…" /></label>
            <div className="flex gap-2">
              <button onClick={() => bewaar(r)} disabled={status[r.code]?.bezig} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-60">Opslaan</button>
              <button onClick={() => test(r)} disabled={status[r.code]?.bezig || mail === 'uit'} title={mail === 'uit' ? 'Eerst een mailserver instellen' : 'Testmail sturen naar de opgeslagen mailbox'} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"><Mail className="w-4 h-4" /> Test</button>
              <button onClick={() => test(r, 'teams')} disabled={status[r.code]?.bezig || !r.teamsWebhook} title="Testbericht naar het opgeslagen Teams-kanaal" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"><MessageSquare className="w-4 h-4" /> Teams</button>
            </div>
            {status[r.code]?.ok && <p className="col-span-5 -mt-2 inline-flex items-center gap-1 text-xs text-emerald-700"><Check className="w-3.5 h-3.5" /> {status[r.code].ok}</p>}
            {status[r.code]?.fout && <p className="col-span-5 -mt-2 text-xs text-red-600">{status[r.code].fout}</p>}
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-800">Termijnen per stap (T1–T7)</h2>
          <p className="text-xs text-gray-500">In werkdagen (maandag–vrijdag, zonder Nederlandse feestdagen). Na de termijn krijgt de afdeling een herinnering; na de escalatietermijn krijgt de leidinggevende een e-mail. Waarden met &ldquo;aanname&rdquo; zijn nog niet vastgesteld.</p>
          <p className={`mt-1 text-xs ${termijnControle ? 'text-emerald-700' : 'text-amber-700'}`}>{termijnControle ? 'De automatische controle staat aan (elke 30 minuten).' : 'De automatische controle staat uit; controleer handmatig met "Termijnen nu controleren" in de werkvoorraad, of zet TERMIJN_CONTROLE=1 op één omgeving.'}</p>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-2">Termijn</th><th className="px-4 py-2">Stap</th><th className="px-4 py-2">Werkdagen</th><th className="px-4 py-2">Escalatie na (werkdagen)</th><th className="px-4 py-2"></th></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {tt.map((t) => (
              <tr key={t.stap}>
                <td className="px-4 py-2 font-mono text-xs">{t.code}</td>
                <td className="px-4 py-2">{t.label}{!t.vastgesteld && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-800">aanname</span>}</td>
                <td className="px-4 py-2"><input type="number" min="1" value={t.werkdagen} onChange={zetT(t.stap, 'werkdagen')} className={`${input} w-24`} /></td>
                <td className="px-4 py-2"><input type="number" min="1" value={t.escalatieNa} onChange={zetT(t.stap, 'escalatieNa')} className={`${input} w-24`} /></td>
                <td className="px-4 py-2 text-xs">
                  <button onClick={() => bewaarT(t)} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">Vaststellen</button>
                  {tStatus[t.stap]?.ok && <span className="ml-2 text-emerald-700">{tStatus[t.stap].ok}</span>}
                  {tStatus[t.stap]?.fout && <span className="ml-2 text-red-600">{tStatus[t.stap].fout}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm">
        <h2 className="text-sm font-semibold text-gray-800">Koppeling Dynamics 365 (CRM)</h2>
        {dynamics.ingesteld ? (
          <p className="mt-1 text-emerald-700">Ingesteld. Een opportunity die klaar is voor contract komt binnen via <code className="text-xs">/api/crm/dynamics/webhook</code>; na activatie gaan contractnummer en link terug naar de opportunity.</p>
        ) : (
          <p className="mt-1 text-amber-800">Nog niet ingesteld. Nodig op de server: DYNAMICS_URL, DYNAMICS_TENANT_ID, DYNAMICS_CLIENT_ID en DYNAMICS_CLIENT_SECRET (app-registratie in Entra ID met toegang tot Dataverse), plus de veldkoppeling DYNAMICS_VELDEN.</p>
        )}
        {dynamics.velden && <p className="mt-2 text-xs text-gray-500">Veldkoppeling: {Object.entries(dynamics.velden).map(([k, v]) => `${k} ← ${v}`).join(' · ')}</p>}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-800">Koppeling DocuSign (ondertekenen)</h2>
          {docusign
            ? <p className="mt-1 text-emerald-700">Ingesteld. In de stap &ldquo;Ondertekenen via DocuSign&rdquo; verstuurt het portaal de envelop; DocuSign Connect meldt de ondertekening terug via <code className="text-xs">/api/docusign/connect</code>.</p>
            : <p className="mt-1 text-amber-800">Nog niet ingesteld; de ondertekening wordt met de hand geregistreerd. Nodig: DOCUSIGN_BASE_URL, DOCUSIGN_AUTH_HOST, DOCUSIGN_ACCOUNT_ID, DOCUSIGN_INTEGRATION_KEY, DOCUSIGN_USER_ID, DOCUSIGN_PRIVATE_KEY en DOCUSIGN_TEMPLATE_ID, plus DocuSign Connect naar het portaal.</p>}
        </div>
        <div>
          <h2 className="text-sm font-semibold text-gray-800">Archief SharePoint</h2>
          {sharepoint
            ? <p className="mt-1 text-emerald-700">Ingesteld. Getekende aktes en via DocuSign getekende contracten gaan naar de contractmap in de documentbibliotheek.</p>
            : <p className="mt-1 text-amber-800">Nog niet ingesteld; bij de akte kan een link naar het archief worden opgegeven. Nodig: SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID, SHAREPOINT_CLIENT_SECRET en SHAREPOINT_DRIVE_ID (app-registratie met schrijfrecht op de bibliotheek).</p>}
        </div>
      </div>
    </div>
  )
}
