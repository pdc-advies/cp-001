'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Mail } from 'lucide-react'

const input = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const MODUS = {
  uit: { cls: 'border-amber-200 bg-amber-50 text-amber-900', tekst: 'Er is nog geen mailserver ingesteld. Meldingen worden vastgelegd maar niet gemaild; bij elke melding staat waarom. Stel SMTP_URL en MAIL_FROM in op de server om e-mail aan te zetten.' },
  log: { cls: 'border-blue-200 bg-blue-50 text-blue-900', tekst: 'Testmodus: berichten worden opgebouwd maar niet echt verstuurd (SMTP_URL=log).' },
  smtp: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', tekst: 'E-mail staat aan. Meldingen gaan naar de mailbox van de afdeling die aan zet is.' },
}

// Gedeelde mailbox per afdeling voor meldingen uit het contractproces (taken op afdeling, nooit op persoon)
export default function AfdelingenClient({ afdelingen, mail }) {
  const [rijen, setRijen] = useState(afdelingen)
  const [status, setStatus] = useState({})
  const zet = (code, k) => (e) => setRijen(rijen.map((r) => (r.code === code ? { ...r, [k]: e.target.value } : r)))

  const bewaar = async (r) => {
    setStatus({ ...status, [r.code]: { bezig: true } })
    const res = await fetch('/api/afdelingen', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) })
    const d = await res.json().catch(() => ({}))
    setStatus({ ...status, [r.code]: res.ok ? { ok: 'Opgeslagen' } : { fout: d.error } })
  }
  const test = async (r) => {
    setStatus({ ...status, [r.code]: { bezig: true } })
    const res = await fetch('/api/afdelingen/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: r.code }) })
    const d = await res.json().catch(() => ({}))
    setStatus({ ...status, [r.code]: res.ok ? { ok: `Testmail verstuurd aan ${d.aan}` } : { fout: d.error } })
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/proces" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Terug naar het contractproces"><ArrowLeft className="w-5 h-5" /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Afdelingen en e-mail</h1>
          <p className="text-sm text-gray-500">Waar meldingen uit het contractproces naartoe gaan. Gebruik een gedeelde mailbox per afdeling, geen persoonlijk adres.</p>
        </div>
      </div>
      <div className={`rounded-lg border px-4 py-3 text-sm ${MODUS[mail].cls}`}>{MODUS[mail].tekst}</div>
      <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100">
        {rijen.map((r) => (
          <div key={r.code} className="grid grid-cols-[180px_1fr_1fr_auto] items-end gap-4 p-4">
            <p className="pb-2 text-sm font-medium text-gray-800">{r.naam}</p>
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Mailbox afdeling</span><input id={`email-${r.code}`} type="email" value={r.email ?? ''} onChange={zet(r.code, 'email')} className={input} placeholder="afdeling@organisatie.nl" /></label>
            <label className="block"><span className="mb-1 block text-xs text-gray-500">Leidinggevende (escalatie, iteratie 2)</span><input id={`lg-${r.code}`} type="email" value={r.emailLeidinggevende ?? ''} onChange={zet(r.code, 'emailLeidinggevende')} className={input} /></label>
            <div className="flex gap-2">
              <button onClick={() => bewaar(r)} disabled={status[r.code]?.bezig} className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-60">Opslaan</button>
              <button onClick={() => test(r)} disabled={status[r.code]?.bezig || mail === 'uit'} title={mail === 'uit' ? 'Eerst een mailserver instellen' : 'Testmail sturen naar de opgeslagen mailbox'} className="inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"><Mail className="w-4 h-4" /> Test</button>
            </div>
            {status[r.code]?.ok && <p className="col-span-4 -mt-2 inline-flex items-center gap-1 text-xs text-emerald-700"><Check className="w-3.5 h-3.5" /> {status[r.code].ok}</p>}
            {status[r.code]?.fout && <p className="col-span-4 -mt-2 text-xs text-red-600">{status[r.code].fout}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}
