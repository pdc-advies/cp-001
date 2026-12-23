'use client'

import { useEffect, useMemo, useState } from 'react'
import { useUrlQuery } from './SmartSearch'
import Link from 'next/link'
import { ExternalLink } from 'lucide-react'
import { STATUS_LABELS } from '@/lib/requirements'

const selectClass = 'px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500'

function Status({ status }) {
  const s = STATUS_LABELS[status] ?? STATUS_LABELS.onduidelijk
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset whitespace-nowrap ${s.className}`}>{s.label}</span>
}

function Scherm({ s }) {
  if (!s.href) return <span className="text-xs text-gray-500">{s.label}</span>
  return (
    <Link href={s.href} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-xs text-blue-700 hover:bg-blue-100">
      {s.label}<ExternalLink className="w-3 h-3" />
    </Link>
  )
}

// Overzicht voor demo's: per story waar het in het portaal zit en hoe je het laat zien, of per scherm welke stories erbij horen
export default function RequirementsClient({ stories }) {
  const [view, setView] = useState('story')
  const [status, setStatus] = useState('gebouwd')
  const [thema, setThema] = useState('all')
  const [q, setQ] = useUrlQuery()
  // Link met ?q=CP-264 (bv. vanuit het contractproces): toon de story ook als die nog niet gebouwd is
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('q')) setStatus('all')
  }, [])

  const themas = useMemo(() => [...new Set(stories.map((s) => s.thema))], [stories])
  const telling = useMemo(() => {
    const t = { gerealiseerd: 0, deels: 0, niet: 0 }
    for (const s of stories) if (s.status in t) t[s.status]++
    return t
  }, [stories])

  const zichtbaar = stories.filter((s) => {
    if (status === 'gebouwd' && !['gerealiseerd', 'deels'].includes(s.status)) return false
    if (!['all', 'gebouwd'].includes(status) && s.status !== status) return false
    if (thema !== 'all' && s.thema !== thema) return false
    if (q && !`${s.id} ${s.titel} ${s.demo ?? ''} ${s.mist ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })

  const perThema = themas.map((t) => [t, zichtbaar.filter((s) => s.thema === t)]).filter(([, l]) => l.length)
  const perScherm = useMemo(() => {
    const m = new Map()
    for (const s of zichtbaar) for (const sc of s.schermen) {
      if (!m.has(sc.label)) m.set(sc.label, { scherm: sc, stories: [] })
      m.get(sc.label).stories.push(s)
    }
    return [...m.values()].sort((a, b) => a.scherm.label.localeCompare(b.scherm.label, 'nl'))
  }, [zichtbaar])

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Requirements</h1>
        <p className="text-sm text-gray-500">
          Stories uit het Figma-ontwerp "Contractenportaal-features" en waar je ze in het portaal ziet werken. Klik op een scherm om het te openen; contractschermen openen een voorbeeldcontract.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {[['gerealiseerd', 'Gerealiseerd'], ['deels', 'Deels'], ['niet', 'Nog niet gebouwd']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setStatus(status === k ? 'gebouwd' : k)}
            className={`text-left bg-white rounded-xl border px-5 py-4 hover:border-blue-300 ${status === k ? 'border-blue-400 ring-1 ring-blue-300' : 'border-gray-200'}`}>
            <p className="text-sm text-gray-500">{label}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{telling[k]}</p>
          </button>
        ))}
        <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-500">Stories totaal</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{stories.length}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5 text-sm">
          {[['story', 'Per story'], ['scherm', 'Per scherm']].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={`px-3 py-1.5 rounded-md ${view === k ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{label}</button>
          ))}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Zoek op story, bv. CP-138 of on hold" className={`${selectClass} flex-1 min-w-56 max-w-sm`} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
          <option value="gebouwd">Gerealiseerd en deels</option>
          <option value="all">Alle stories</option>
          <option value="gerealiseerd">Gerealiseerd</option>
          <option value="deels">Deels</option>
          <option value="niet">Nog niet gebouwd</option>
        </select>
        <select value={thema} onChange={(e) => setThema(e.target.value)} className={selectClass}>
          <option value="all">Alle thema's</option>
          {themas.map((t) => <option key={t}>{t}</option>)}
        </select>
        <span className="text-xs text-gray-400">{zichtbaar.length} stories</span>
      </div>

      {view === 'story' ? perThema.map(([t, lijst]) => (
        <section key={t} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <h2 className="px-5 py-3 text-sm font-semibold text-gray-800 bg-gray-50 border-b border-gray-200">{t} <span className="font-normal text-gray-400">· {lijst.length}</span></h2>
          <ul className="divide-y divide-gray-100">
            {lijst.map((s) => (
              <li key={s.id} className="px-5 py-3 grid grid-cols-1 md:grid-cols-[9rem_1fr] gap-x-4 gap-y-1">
                <div>
                  <p className="font-mono text-xs font-semibold text-gray-700">{s.id}</p>
                  <div className="mt-1"><Status status={s.status} /></div>
                  {s.prio && <p className="mt-1 text-xs text-gray-400">{s.prio}</p>}
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-medium text-gray-900">{s.titel}</p>
                  {s.schermen.length > 0 && <div className="flex flex-wrap gap-1.5">{s.schermen.map((sc) => <Scherm key={sc.key} s={sc} />)}</div>}
                  {s.demo && <p className="text-sm text-gray-600"><span className="text-gray-400">Laten zien: </span>{s.demo}</p>}
                  {s.mist && <p className="text-xs text-amber-800"><span className="text-amber-600">Nog niet: </span>{s.mist}</p>}
                  {!s.demo && s.status === 'niet' && <p className="text-xs text-gray-400">Nog geen onderdeel van het portaal.</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )) : (
        <div className="space-y-4">
          {perScherm.length === 0 && <p className="text-sm text-gray-400">Geen schermen bij deze selectie.</p>}
          {perScherm.map(({ scherm, stories: lijst }) => (
            <section key={scherm.label} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-3 bg-gray-50 border-b border-gray-200">
                <h2 className="text-sm font-semibold text-gray-800">{scherm.label}</h2>
                {scherm.href && <Link href={scherm.href} className="ml-auto inline-flex items-center gap-1 text-xs text-blue-700 hover:underline">Openen<ExternalLink className="w-3 h-3" /></Link>}
              </div>
              <ul className="divide-y divide-gray-100">
                {lijst.map((s) => (
                  <li key={s.id} className="px-5 py-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-xs font-semibold text-gray-700 w-28">{s.id}</span>
                    <Status status={s.status} />
                    <span className="text-sm text-gray-900">{s.titel}</span>
                    {s.demo && <p className="basis-full pl-[7.75rem] text-xs text-gray-500">{s.demo}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
