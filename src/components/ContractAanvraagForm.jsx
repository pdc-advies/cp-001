'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Send } from 'lucide-react'
import { CONTRACT_AANVRAAG_VELDEN } from '@/lib/proces/definitie'

const input = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const label = 'block text-xs font-medium text-gray-500 mb-1'

// Contractaanvraag door Commercie (MVP zonder CRM): maakt een conceptcontract en start het contractproces
export default function ContractAanvraagForm({ klanten }) {
  const router = useRouter()
  const [f, setF] = useState({ customerName: '', debiteurnummer: '', description: '', land: 'NL', kadastrale: '', contractType: '', fixedPrice: false, m2: '', pricePerM2: '', contractValue: '', startDate: '', endDate: '' })
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState(null)
  const zet = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const verstuur = async (e) => {
    e.preventDefault()
    setBezig(true)
    setFout(null)
    const res = await fetch('/api/proces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setBezig(false); return setFout(d.error || 'Er ging iets mis') }
    router.push(`/proces/${d.id}`)
  }

  return (
    <form onSubmit={verstuur} className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/proces" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Terug naar het contractproces"><ArrowLeft className="w-5 h-5" /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Nieuwe contractaanvraag</h1>
          <p className="text-sm text-gray-500">Commercie legt de afspraken vast. Het portaal maakt een conceptcontract met een tijdelijk nummer; het definitieve nummer volgt als Finance klaar is.</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <label className="col-span-2 block"><span className={label}>Klant</span>
            <input list="klanten" value={f.customerName} onChange={(e) => {
              const m = klanten.find((k) => k.name === e.target.value)
              setF({ ...f, customerName: e.target.value, debiteurnummer: m?.debiteurnummer ?? '' })
            }} className={input} required />
            <datalist id="klanten">{klanten.map((k) => <option key={k.debiteurnummer} value={k.name} />)}</datalist>
            {f.debiteurnummer && <span className="mt-1 block text-xs text-gray-500">Bekende debiteur {f.debiteurnummer}</span>}
          </label>
          <label className="block"><span className={label}>Land (bepaalt het contractnummer)</span>
            <select value={f.land} onChange={zet('land')} className={input}><option value="NL">Nederland</option><option value="BE">België</option></select>
          </label>
          <label className="col-span-2 block"><span className={label}>Omschrijving</span><input value={f.description} onChange={zet('description')} className={input} placeholder="bv. Erfpacht terrein voor opslag en overslag" /></label>
          <label className="block"><span className={label}>Type contract</span><input value={f.contractType} onChange={zet('contractType')} className={input} placeholder="Erfpacht, Huur…" /></label>
          <label className="col-span-3 block"><span className={label}>Kadastrale notatie / locatie</span><input value={f.kadastrale} onChange={zet('kadastrale')} className={input} placeholder="bv. Vlissingen K 1234" /></label>
          <label className="col-span-3 flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={f.fixedPrice} onChange={zet('fixedPrice')} /> Vaste jaarprijs (geen berekening per m²)</label>
          <label className="block"><span className={label}>Oppervlakte (m²)</span><input type="number" step="any" value={f.m2} onChange={zet('m2')} className={input} /></label>
          {f.fixedPrice
            ? <label className="block"><span className={label}>Vaste jaarprijs (€)</span><input type="number" step="any" value={f.contractValue} onChange={zet('contractValue')} className={input} /></label>
            : <label className="block"><span className={label}>Jaarprijs per m² (€)</span><input type="number" step="any" value={f.pricePerM2} onChange={zet('pricePerM2')} className={input} /></label>}
          <div />
          <label className="block"><span className={label}>Startdatum</span><input type="date" value={f.startDate} onChange={zet('startDate')} className={input} required /></label>
          <label className="block"><span className={label}>Einddatum</span><input type="date" value={f.endDate} onChange={zet('endDate')} className={input} /></label>
        </div>
        <p className="text-xs text-gray-500">Onvolledig opslaan mag. Voordat de aanvraag naar Legal gaat, moet dit compleet zijn: {Object.values(CONTRACT_AANVRAAG_VELDEN).join(', ')}.</p>
        {fout && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{fout}</div>}
        <button disabled={bezig} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">
          <Send className="w-4 h-4" /> Aanvraag aanmaken
        </button>
      </div>
    </form>
  )
}
