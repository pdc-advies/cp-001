'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

const tijd = (s) => new Date(s).toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const STATUS = { ontvangen: 'bg-amber-100 text-amber-800', aangemaakt: 'bg-emerald-100 text-emerald-800', afgewezen: 'bg-red-100 text-red-800' }

// Unit4-simulatie: aanvragen voor nieuwe debiteuren uit het contractproces (PROC-09). Aanmaken kent een
// debiteurnummer toe en meldt dat terug; afwijzen meldt de reden terug aan Finance.
export default function Unit4DebiteurAanvragen() {
  const [lijst, setLijst] = useState(null)
  const [invoer, setInvoer] = useState({})
  const [fout, setFout] = useState(null)
  const laad = useCallback(() => fetch('/api/unit4/debiteur-aanvragen').then((r) => r.json()).then(setLijst), [])
  useEffect(() => { laad() }, [laad])

  const behandel = async (a, actie) => {
    setFout(null)
    const res = await fetch(`/api/unit4/debiteur-aanvragen/${a.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actie, ...(invoer[a.id] ?? {}) }) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) setFout(d.error || 'Er ging iets mis')
    laad()
  }
  const zet = (id, k) => (e) => setInvoer({ ...invoer, [id]: { ...invoer[id], [k]: e.target.value } })

  return (
    <div id="debiteuren" className="rounded-xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-800">Debiteuraanvragen <span className="font-normal text-gray-500">· vanuit het contractproces</span></h2>
        <p className="text-xs text-gray-500">Aanmaken kent een debiteurnummer toe (leeg = volgend vrij nummer) en zet het contractproces door naar Finance. Afwijzen stuurt de reden terug.</p>
      </div>
      {fout && <p className="mx-4 mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{fout}</p>}
      <ul className="divide-y divide-gray-100">
        {lijst?.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-400">Geen aanvragen</li>}
        {lijst?.map((a) => (
          <li key={a.id} className="grid grid-cols-[1fr_auto] gap-4 px-4 py-3 text-sm">
            <div>
              <p className="font-medium text-gray-800">{a.payload.naam} <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${STATUS[a.status]}`}>{a.status}</span></p>
              <p className="text-xs text-gray-500">
                Aanvraag {a.id} · {tijd(a.createdAt)} · {[a.payload.adres, a.payload.plaats, a.payload.land].filter(Boolean).join(', ') || 'geen adres'}
                {a.payload.kvkKbo && ` · ${a.payload.land === 'BE' ? 'KBO' : 'KvK'} ${a.payload.kvkKbo}`} · {a.payload.referentie}
              </p>
              {a.status === 'aangemaakt' && <p className="text-xs text-emerald-700">Debiteur {a.debiteurnummer} aangemaakt door {a.behandeldDoor}</p>}
              {a.status === 'afgewezen' && <p className="text-xs text-red-700">Afgewezen: {a.reden}</p>}
              <Link href={`/proces/${a.procesId}`} className="text-xs text-blue-700 hover:underline">Contractproces openen</Link>
            </div>
            {a.status === 'ontvangen' && (
              <div className="flex flex-wrap items-center gap-2">
                <input placeholder="Debiteurnummer (optioneel)" value={invoer[a.id]?.debiteurnummer ?? ''} onChange={zet(a.id, 'debiteurnummer')} className="w-44 rounded border border-gray-300 px-2 py-1 text-sm" />
                <button onClick={() => behandel(a, 'aanmaken')} className="rounded bg-slate-800 px-3 py-1 text-sm text-white hover:bg-slate-700">Aanmaken</button>
                <input placeholder="Reden afwijzing" value={invoer[a.id]?.reden ?? ''} onChange={zet(a.id, 'reden')} className="w-44 rounded border border-gray-300 px-2 py-1 text-sm" />
                <button onClick={() => behandel(a, 'afwijzen')} className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-50">Afwijzen</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
