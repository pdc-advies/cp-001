'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileMinus } from 'lucide-react'
import { CREDIT_REDENEN } from '@/lib/invoiceRelations'
import { eur } from '@/components/InvoiceStatus'

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const r2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100

// Handmatig crediteren van een geboekte contractfactuur: volledig of een deel, altijd met reden en toelichting.
// Maakt een concept-creditnota; die gaat pas naar Unit4 als iemand hem verstuurt.
export default function CreditForm({ invoiceId, subtotal, open, btwPct }) {
  const router = useRouter()
  const deelsGecrediteerd = open < subtotal
  const [volledig, setVolledig] = useState(!deelsGecrediteerd)
  const [bedrag, setBedrag] = useState('')
  const [categorie, setCategorie] = useState('')
  const [toelichting, setToelichting] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const netto = Math.max(0, volledig ? subtotal : r2(Number(bedrag.replace(',', '.')) || 0))
  const btw = r2((netto * btwPct) / 100)
  const teVeel = netto > open
  const klaar = netto > 0 && !teVeel && categorie && toelichting.trim()

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/credit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ volledig, bedrag, categorie, toelichting }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Er ging iets mis')
      router.push(`/facturen/${json.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <section id="crediteren" className="bg-white rounded-xl border border-gray-200 p-5 space-y-4 print:hidden">
      <div>
        <h2 className="text-sm font-semibold text-gray-800">Crediteren</h2>
        <p className="text-xs text-gray-500">
          Maakt een concept-creditnota op deze factuur. Die gaat pas naar Unit4 als u hem verstuurt.
          {deelsGecrediteerd && ` Er is al ${eur(subtotal - open)} excl. BTW gecrediteerd of gecorrigeerd; nog open: ${eur(open)}.`}
        </p>
      </div>

      <div className="flex gap-4 text-sm">
        <label className={`flex items-center gap-2 ${deelsGecrediteerd ? 'text-gray-400' : ''}`}>
          <input type="radio" checked={volledig} disabled={deelsGecrediteerd} onChange={() => setVolledig(true)} />
          Volledig ({eur(subtotal)} excl. BTW)
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={!volledig} onChange={() => setVolledig(false)} />
          Een deel
        </label>
      </div>
      {volledig && <p className="text-xs text-gray-500">Na een volledige creditnota kan deze periode opnieuw gefactureerd worden, bijvoorbeeld met de juiste gegevens.</p>}

      <div className="grid sm:grid-cols-2 gap-3">
        {!volledig && (
          <label className="block text-xs text-gray-600">
            Bedrag excl. BTW (max. {eur(open)})
            <input value={bedrag} onChange={(e) => setBedrag(e.target.value)} inputMode="decimal" placeholder="0,00" className={`${inputClass} mt-1 ${teVeel ? 'border-red-400' : ''}`} />
          </label>
        )}
        <label className="block text-xs text-gray-600">
          Reden
          <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={`${inputClass} mt-1`}>
            <option value="">Kies een reden…</option>
            {Object.entries(CREDIT_REDENEN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="block text-xs text-gray-600 sm:col-span-2">
          Toelichting (komt in de contractnotities en in het bericht naar Unit4)
          <textarea value={toelichting} onChange={(e) => setToelichting(e.target.value)} rows={2} className={`${inputClass} mt-1`} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-lg bg-gray-50 px-3 py-2 text-sm">
        <span className="text-gray-500">Creditnota</span>
        <span className="tabular-nums">{eur(netto ? -netto : 0)} excl.</span>
        <span className="tabular-nums text-gray-500">BTW {eur(btw ? -btw : 0)}</span>
        <span className="tabular-nums font-semibold text-red-700">{eur(netto ? -(netto + btw) : 0)} incl. BTW</span>
      </div>
      {teVeel && <p className="text-sm text-red-700">Dat is meer dan er nog open staat ({eur(open)}).</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}

      <button onClick={submit} disabled={!klaar || busy} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
        <FileMinus className="w-4 h-4" />
        Concept-creditnota maken
      </button>
    </section>
  )
}
