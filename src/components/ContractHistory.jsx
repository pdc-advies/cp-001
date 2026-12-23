'use client'

import { useEffect, useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { BRON_LABELS, VELD_LABELS, veldWaarde } from '@/lib/contractVelden'
import { fmtDateTime } from '@/components/InvoiceStatus'

const TONEN = 15

// Wie wat wanneer veranderde aan dit contract, per veld met de oude en nieuwe waarde
export function HistoryTable({ changes, showContract = false }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-gray-500 border-b border-gray-200">
            <th className="py-1.5 pr-3 text-left font-medium whitespace-nowrap">Wanneer</th>
            {showContract && <th className="py-1.5 pr-3 text-left font-medium">Contract</th>}
            <th className="py-1.5 pr-3 text-left font-medium">Veld</th>
            <th className="py-1.5 pr-3 text-left font-medium">Was</th>
            <th className="py-1.5 pr-3 text-left font-medium">Wordt</th>
            <th className="py-1.5 pr-3 text-left font-medium">Door</th>
            <th className="py-1.5 text-left font-medium">Via</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c) => {
            const gebeurtenis = c.field.startsWith('_')
            return (
              <tr key={c.id} className="border-b border-gray-100 align-top">
                <td className="py-1.5 pr-3 text-xs text-gray-500 whitespace-nowrap">{fmtDateTime(c.changedAt)}</td>
                {showContract && (
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {c.field === '_verwijderd' ? c.contractNumber : <a href={`/contracts/${c.contractId}`} className="text-blue-700 hover:underline">{c.contractNumber}</a>}
                  </td>
                )}
                <td className={`py-1.5 pr-3 ${gebeurtenis ? 'font-medium text-gray-900' : 'text-gray-800'}`}>{VELD_LABELS[c.field] ?? c.field}</td>
                <td className="py-1.5 pr-3 text-gray-500 break-words max-w-xs">{gebeurtenis ? '' : veldWaarde(c.field, c.oldValue)}</td>
                <td className="py-1.5 pr-3 text-gray-900 break-words max-w-xs">{gebeurtenis ? '' : veldWaarde(c.field, c.newValue)}</td>
                <td className="py-1.5 pr-3 text-gray-600 whitespace-nowrap">{c.changedBy}</td>
                <td className="py-1.5 text-xs text-gray-500 whitespace-nowrap">{BRON_LABELS[c.source] ?? c.source}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default function ContractHistory({ contractId }) {
  const [changes, setChanges] = useState(null)
  const [veld, setVeld] = useState('all')
  const [alles, setAlles] = useState(false)

  useEffect(() => {
    fetch(`/api/contracts/${contractId}/history`).then((r) => (r.ok ? r.json() : [])).then(setChanges).catch(() => setChanges([]))
  }, [contractId])

  const velden = useMemo(() => [...new Set((changes ?? []).map((c) => c.field))], [changes])
  const gefilterd = (changes ?? []).filter((c) => veld === 'all' || c.field === veld)
  const zichtbaar = alles ? gefilterd : gefilterd.slice(0, TONEN)

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
      <div className="flex items-center gap-3 border-b border-gray-100 pb-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800"><History className="w-4 h-4 text-gray-400" />Wijzigingshistorie</h3>
        {velden.length > 1 && (
          <select value={veld} onChange={(e) => setVeld(e.target.value)} className="ml-auto px-2 py-1 text-xs border border-gray-300 rounded-md bg-white">
            <option value="all">Alle velden</option>
            {velden.map((f) => <option key={f} value={f}>{VELD_LABELS[f] ?? f}</option>)}
          </select>
        )}
      </div>
      {changes === null && <p className="text-sm text-gray-400">Laden…</p>}
      {changes?.length === 0 && <p className="text-sm text-gray-400">Nog geen wijzigingen vastgelegd. Elke wijziging vanaf nu komt hier, per veld.</p>}
      {zichtbaar.length > 0 && <HistoryTable changes={zichtbaar} />}
      {gefilterd.length > TONEN && (
        <button type="button" onClick={() => setAlles((a) => !a)} className="text-xs text-blue-600 hover:underline">
          {alles ? 'Toon minder' : `Toon alle ${gefilterd.length} wijzigingen`}
        </button>
      )}
    </div>
  )
}
