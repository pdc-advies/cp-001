'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Send } from 'lucide-react'
import { eur, fmtDateTime } from '@/components/InvoiceStatus'

// Facturen waarvan de verzending naar Unit4 mislukte; opnieuw versturen kan hier direct
export default function FailedTransfers({ invoices }) {
  const router = useRouter()
  const [busy, setBusy] = useState(null)
  const [fout, setFout] = useState(null)
  if (!invoices.length) return null

  const opnieuw = async (id) => {
    setBusy(id)
    setFout(null)
    try {
      const res = await fetch(`/api/invoices/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'send' }) })
      if (!res.ok) setFout((await res.json()).error || 'Opnieuw versturen mislukte')
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="bg-white rounded-xl border border-red-200 p-5 space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-red-800">
        <AlertTriangle className="w-4 h-4" />
        Niet verstuurd naar Unit4 ({invoices.length})
      </h2>
      <p className="text-xs text-gray-500">Deze facturen zijn afgewezen of Unit4 was niet bereikbaar. Ze staan nog als concept; los de oorzaak op en verstuur ze opnieuw.</p>
      {fout && <p className="text-sm text-red-700">{fout}</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-gray-500 border-b border-gray-200">
            <th className="py-1.5 text-left font-medium">Factuur</th>
            <th className="py-1.5 text-left font-medium">Contract</th>
            <th className="py-1.5 text-left font-medium">Mislukt op</th>
            <th className="py-1.5 text-left font-medium">Reden</th>
            <th className="py-1.5 text-right font-medium">Totaal</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {invoices.map((i) => (
            <tr key={i.id} className="border-b border-gray-100 align-top">
              <td className="py-2 pr-3"><Link href={`/facturen/${i.id}`} className="text-blue-700 hover:underline">CP001-{i.id}</Link> <span className="text-xs text-gray-500">{i.periodLabel}</span></td>
              <td className="py-2 pr-3"><Link href={`/contracts/${i.contractId}#facturatie`} className="text-blue-700 hover:underline">{i.contractNumber}</Link></td>
              <td className="py-2 pr-3 text-xs text-gray-500 whitespace-nowrap">{fmtDateTime(i.sendFailedAt)}</td>
              <td className="py-2 pr-3 text-red-700">{i.sendError}</td>
              <td className="py-2 text-right tabular-nums">{eur(i.total)}</td>
              <td className="py-2 pl-2 text-right">
                <button onClick={() => opnieuw(i.id)} disabled={busy != null} title="Opnieuw versturen" className="inline-flex items-center gap-1 px-2 py-1 text-xs text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 disabled:opacity-50">
                  <Send className="w-3.5 h-3.5" /> {busy === i.id ? 'Bezig…' : 'Opnieuw'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
