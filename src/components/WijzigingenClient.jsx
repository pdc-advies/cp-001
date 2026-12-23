'use client'

import { useMemo, useState } from 'react'
import { HistoryTable } from '@/components/ContractHistory'
import { VELD_LABELS } from '@/lib/contractVelden'

const PERIODES = { 7: 'Laatste 7 dagen', 30: 'Laatste 30 dagen', 90: 'Laatste 90 dagen', all: 'Alles' }
const selectClass = 'px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700'

export default function WijzigingenClient({ changes }) {
  const [periode, setPeriode] = useState('30')
  const [soort, setSoort] = useState('all')
  const [veld, setVeld] = useState('all')
  const [q, setQ] = useState('')

  const velden = useMemo(() => [...new Set(changes.map((c) => c.field).filter((f) => !f.startsWith('_')))].sort(), [changes])
  const vanaf = periode === 'all' ? 0 : Date.now() - Number(periode) * 864e5
  const lijst = changes.filter((c) => {
    if (new Date(c.changedAt).getTime() < vanaf) return false
    if (soort === 'nieuw' && c.field !== '_aangemaakt') return false
    if (soort === 'verwijderd' && c.field !== '_verwijderd') return false
    if (soort === 'gewijzigd' && c.field.startsWith('_')) return false
    if (veld !== 'all' && c.field !== veld) return false
    if (q && !`${c.contractNumber} ${c.changedBy}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })
  const telling = {
    nieuw: lijst.filter((c) => c.field === '_aangemaakt').length,
    gewijzigd: new Set(lijst.filter((c) => !c.field.startsWith('_')).map((c) => c.contractId)).size,
    verwijderd: lijst.filter((c) => c.field === '_verwijderd').length,
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        {[['nieuw', 'Nieuwe contracten'], ['gewijzigd', 'Gewijzigde contracten'], ['verwijderd', 'Verwijderde contracten']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setSoort(soort === k ? 'all' : k)}
            className={`text-left bg-white rounded-xl border px-5 py-4 hover:border-blue-300 ${soort === k ? 'border-blue-400 ring-1 ring-blue-300' : 'border-gray-200'}`}>
            <p className="text-sm text-gray-500">{label}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{telling[k]}</p>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contractnummer of gebruiker" className={`${selectClass} min-w-56`} />
        <select value={periode} onChange={(e) => setPeriode(e.target.value)} className={selectClass}>
          {Object.entries(PERIODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={veld} onChange={(e) => setVeld(e.target.value)} className={selectClass}>
          <option value="all">Alle velden</option>
          {velden.map((f) => <option key={f} value={f}>{VELD_LABELS[f] ?? f}</option>)}
        </select>
        <span className="text-xs text-gray-400">{lijst.length} wijzigingen</span>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        {lijst.length ? <HistoryTable changes={lijst} showContract /> : <p className="text-sm text-gray-400">Geen wijzigingen in deze selectie.</p>}
      </div>
    </div>
  )
}
