'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Download, MapPin, CircleAlert, CircleDashed, X, Loader2, Pencil, Save, ListTodo, FileText } from 'lucide-react'
import SmartSearch, { useUrlQuery } from './SmartSearch'
import { searchRecords } from '@/lib/search'
import { contractSchema } from '@/lib/searchSchemas'
import { KAART_STATUS, VERVOLG_OPTIES, isVerlopen, kaartStatus } from '@/lib/gebiedStatus'
import { TEAMS } from '@/lib/teams'
import ContractNotes from './ContractNotes'

// ArcGIS draait alleen in de browser
const ArcgisContractMap = dynamic(() => import('./ArcgisContractMap'), {
  ssr: false,
  loading: () => <div className="h-full w-full grid place-items-center text-sm text-gray-400">Kaart laden…</div>,
})

const MATCH_CONFIG = {
  volledig: { label: 'Gevonden', icon: MapPin, className: 'text-blue-500' },
  deels: { label: 'Deels gevonden', icon: MapPin, className: 'text-amber-500' },
  geen: { label: 'Niet in kadaster', icon: CircleAlert, className: 'text-red-500' },
  onleesbaar: { label: 'Onleesbaar', icon: CircleDashed, className: 'text-gray-400' },
}

const nf0 = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 })
const eur = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const fmtNum = (v) => (v == null ? '—' : nf0.format(v))
const fmtEur = (v) => (v == null ? '—' : eur.format(v))
const fmtDate = (s) => (s ? new Date(s).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

// Status zoals op de kaart: verlopen contracten als beschikbaar (oranje) of gereserveerd (rood)
function StatusBadge({ p }) {
  const config = KAART_STATUS[kaartStatus(p)]
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${config.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  )
}

function MatchIcon({ match }) {
  const { icon: Icon, className, label } = MATCH_CONFIG[match]
  return <Icon className={`w-3.5 h-3.5 shrink-0 ${className}`} aria-label={label} />
}

const inputClass = 'w-full px-2 py-1.5 text-xs border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'

function Field({ label, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[11px] font-medium text-gray-500 mb-0.5">{label}</span>
      {children}
    </label>
  )
}

// Snel bewerken van de velden die op de kaart relevant zijn; financiële velden via het volledige formulier
function EditForm({ p, onCancel, onSaved, onFullForm }) {
  const [form, setForm] = useState({
    status: p.status ?? 'draft',
    contractType: p.contractType ?? '',
    startDate: p.startDate ?? '',
    endDate: p.endDate ?? '',
    m2: p.m2 ?? '',
    kadastrale: p.kadastrale ?? '',
    description: p.description ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const set = (f) => (e) => setForm((prev) => ({ ...prev, [f]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/contracts/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      if (!res.ok) throw new Error((await res.json()).error || 'Fout bij opslaan')
      await onSaved()
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Status">
          <select value={form.status} onChange={set('status')} className={inputClass}>
            <option value="draft">Concept</option>
            <option value="active">Actief</option>
            <option value="expired">Verlopen</option>
          </select>
        </Field>
        <Field label="Type contract">
          <input type="text" value={form.contractType} onChange={set('contractType')} placeholder="Erfpacht, Huur…" className={inputClass} />
        </Field>
        <Field label="Startdatum">
          <input type="date" required value={form.startDate} onChange={set('startDate')} className={inputClass} />
        </Field>
        <Field label="Einddatum">
          <input type="date" value={form.endDate} onChange={set('endDate')} className={inputClass} />
        </Field>
        <Field label="Kadastrale aanduiding" className="col-span-2">
          <input type="text" value={form.kadastrale} onChange={set('kadastrale')} className={inputClass} />
        </Field>
        <Field label="Oppervlakte contract (m²)">
          <input type="number" step="0.01" min="0" value={form.m2} onChange={set('m2')} className={inputClass} />
        </Field>
        <div className="flex items-end">
          {p.kadasterM2 != null && (
            <button
              type="button"
              onClick={() => setForm((prev) => ({ ...prev, m2: p.kadasterM2 }))}
              title="Zet de contract-m² gelijk aan de kadastrale grootte"
              className="px-2 py-1.5 text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100"
            >
              Kadaster overnemen ({fmtNum(p.kadasterM2)} m²)
            </button>
          )}
        </div>
        <Field label="Omschrijving" className="col-span-2">
          <textarea rows={2} value={form.description} onChange={set('description')} className={`${inputClass} resize-none`} />
        </Field>
      </div>
      {error && <p className="px-2 py-1.5 text-xs rounded-md bg-red-50 border border-red-200 text-red-700">{error}</p>}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Opslaan…' : 'Opslaan'}
        </button>
        <button type="button" onClick={onCancel} className="px-2.5 py-1.5 text-xs text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
          Annuleren
        </button>
        <button type="button" onClick={() => onFullForm(p.id)} className="ml-auto text-xs text-blue-600 hover:underline">
          Volledig formulier
        </button>
      </div>
    </form>
  )
}

// Wat er met het gebied kan na afloop van het contract: direct opslaan vanuit de kaart
function GebiedOptie({ p, onSaved }) {
  const [voor, setVoor] = useState(p.gereserveerdVoor ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const huidig = p.vervolgStatus === 'gereserveerd' ? 'gereserveerd' : 'beschikbaar'

  const save = async (data) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/contracts/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) throw new Error((await res.json()).error || 'Opslaan mislukt')
      await onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-2 p-2 rounded-lg border border-gray-200 bg-gray-50 space-y-1.5">
      <p className="text-[11px] font-medium text-gray-500">
        Gebied na afloop{p.status === 'active' && ' (einddatum is voorbij, status staat nog op actief)'}
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {Object.entries(VERVOLG_OPTIES).map(([key, o]) => {
          const cfg = KAART_STATUS[key]
          const actief = huidig === key
          return (
            <button
              key={key}
              type="button"
              disabled={busy || actief}
              onClick={() => save({ vervolgStatus: key, ...(key === 'beschikbaar' && { gereserveerdVoor: null }) })}
              title={o.uitleg}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium ring-1 ring-inset ${actief ? cfg.badge : 'bg-white text-gray-600 ring-gray-200 hover:bg-gray-100'}`}
            >
              <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: cfg.color }} />
              {o.label}
            </button>
          )
        })}
      </div>
      {huidig === 'gereserveerd' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save({ gereserveerdVoor: voor })
          }}
          className="flex gap-1.5"
        >
          <input value={voor} onChange={(e) => setVoor(e.target.value)} placeholder="Gereserveerd voor (partij, kenmerk…)" className={inputClass} />
          <button type="submit" disabled={busy || voor === (p.gereserveerdVoor ?? '')} className="px-2 py-1 text-xs font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">
            Opslaan
          </button>
        </form>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  )
}

function Detail({ p, demo, editing, onClose, onEdit, onCancelEdit, onSaved, onFullForm, onNotesChange }) {
  const diff = p.kadasterM2 && p.m2 ? Math.round((p.m2 / p.kadasterM2) * 1000) / 10 : null
  return (
    <div className={`border-t border-gray-200 bg-white px-4 py-3 text-sm overflow-auto ${editing ? 'max-h-[60%]' : 'max-h-[50%]'}`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">{p.contractNumber}</span>
            <StatusBadge p={p} />
          </div>
          <p className="text-gray-500 text-xs mt-0.5">{p.customerName} · {p.contractType || '—'}</p>
        </div>
        <div className="flex items-center gap-1">
          {!editing && (
            <button
              onClick={() => onEdit(p.id)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <Pencil className="w-3.5 h-3.5" />
              Bewerken
            </button>
          )}
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700 rounded" title="Sluiten">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      {editing ? (
        <EditForm key={p.id} p={p} onCancel={onCancelEdit} onSaved={onSaved} onFullForm={onFullForm} />
      ) : (
      <>
        {isVerlopen(p) && <GebiedOptie key={p.id} p={p} onSaved={onNotesChange} />}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
          <dt className="text-gray-500">Looptijd</dt><dd className="text-right">{fmtDate(p.startDate)} – {fmtDate(p.endDate)}</dd>
          <dt className="text-gray-500">Jaarprijs</dt><dd className="text-right">{fmtEur(p.jaarprijs)}</dd>
          {p.ovJaar != null && (
            <>
              <dt className="text-gray-500">Onroerende voorheffing (indicatief)</dt><dd className="text-right">{fmtEur(p.ovJaar)}</dd>
            </>
          )}
          <dt className="text-gray-500">m² contract / kadaster</dt>
          <dd className="text-right">{fmtNum(p.m2)} / {fmtNum(p.kadasterM2)}{diff != null && <span className="text-gray-400"> ({diff}%)</span>}</dd>
          <dt className="text-gray-500">Kadastrale aanduiding</dt><dd className="text-right">{p.kadastrale || '—'}</dd>
        </dl>
        {p.percelen.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-xs">
            {p.percelen.map((perceel) => (
              <li key={perceel.label} className="flex items-center gap-2">
                {perceel.gevonden ? <MapPin className="w-3 h-3 text-blue-500" /> : <CircleAlert className="w-3 h-3 text-red-500" />}
                <span className="text-gray-700">{perceel.label}</span>
                <span className="text-gray-400">
                  {perceel.gevonden ? `${perceel.land === 'BE' ? 'kadaster BE' : perceel.brk} · ${fmtNum(perceel.grootte)} m²` : 'niet (meer) in kadaster'}
                </span>
              </li>
            ))}
          </ul>
        )}
        {p.heeftGedeeltelijk && (
          <p className="mt-2 text-xs text-amber-700">Bevat gedeeltelijke percelen: de kaart toont het hele perceel.</p>
        )}
        {p.description && <p className="mt-2 text-xs text-gray-600">{p.description}</p>}
        {demo && (
          <Link href={`/contracts/${p.id}#facturatie`} className="mt-2 inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline">
            <FileText className="w-3.5 h-3.5" />
            Factureren
          </Link>
        )}
        <h3 className="mt-3 mb-1.5 text-xs font-semibold text-gray-800">Notities en acties</h3>
        <ContractNotes key={p.id} contractId={p.id} legacy={p.notes} compact onChange={onNotesChange} />
      </>
      )}
    </div>
  )
}

export default function ContractMapClient({ demo = false }) {
  const router = useRouter()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [search, setSearch] = useUrlQuery()
  const [statusFilter, setStatusFilter] = useState('all')
  const [matchFilter, setMatchFilter] = useState('all')
  const [landFilter, setLandFilter] = useState('all')
  const [actieFilter, setActieFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [editingId, setEditingId] = useState(null)

  const loadData = useCallback(async () => {
    const res = await fetch('/api/contracts/geo')
    const json = await res.json()
    if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
    setData(json)
  }, [])

  useEffect(() => {
    loadData()
      .then(() => {
        // Vanaf het contract of terug van de bewerkpagina: dit contract selecteren
        const fromContract = Number(new URLSearchParams(window.location.search).get('contract'))
        if (fromContract) setSelectedId(fromContract)
      })
      .catch((err) => setError(err.message))
  }, [loadData])

  const features = useMemo(() => data?.features ?? [], [data])

  // Slim zoeken over de contractgegevens; gevonden waarden (bv. "OV 2024: € …") per contract
  const { searchHits, hitNotes } = useMemo(() => {
    const notes = {}
    const ids = new Set()
    for (const { item, notes: n } of searchRecords(features.map((f) => f.properties), search, contractSchema)) {
      ids.add(item.id)
      if (n.length) notes[item.id] = n
    }
    return { searchHits: ids, hitNotes: notes }
  }, [features, search])

  // Alle filters behalve de status: daarop telt de legenda
  const zonderStatus = useMemo(() => {
    return features.filter(({ properties: p }) => {
      if (landFilter !== 'all' && !(p.land || '').includes(landFilter)) return false
      if (matchFilter === 'kaart' && !['volledig', 'deels'].includes(p.match)) return false
      if (matchFilter === 'niet' && ['volledig', 'deels'].includes(p.match)) return false
      if (actieFilter === 'open' && !p.openActies.length) return false
      if (actieFilter !== 'all' && actieFilter !== 'open' && !p.openActies.includes(actieFilter)) return false
      return searchHits.has(p.id)
    })
  }, [features, searchHits, matchFilter, landFilter, actieFilter])

  const filtered = useMemo(
    () => zonderStatus.filter(({ properties: p }) => {
      if (statusFilter === 'verlopen') return isVerlopen(p)
      return statusFilter === 'all' || kaartStatus(p) === statusFilter
    }),
    [zonderStatus, statusFilter]
  )

  // Legenda: aantal gebieden op de kaart per kleur; klikken filtert lijst en kaart en zoomt naar die gebieden
  const legendCounts = useMemo(() => {
    const n = {}
    for (const { properties: p, geometry } of zonderStatus) if (geometry) n[kaartStatus(p)] = (n[kaartStatus(p)] || 0) + 1
    return n
  }, [zonderStatus])
  const [zoomRequest, setZoomRequest] = useState(0)
  const pickLegend = useCallback((key) => {
    setStatusFilter((prev) => (prev === key ? 'all' : key))
    setZoomRequest((n) => n + 1)
  }, [])

  const visibleIds = useMemo(() => new Set(filtered.map((f) => f.properties.id)), [filtered])
  const activeSelectedId = visibleIds.has(selectedId) ? selectedId : null
  const selected = features.find((f) => f.properties.id === activeSelectedId)?.properties

  const counts = useMemo(() => {
    const c = { volledig: 0, deels: 0, geen: 0, onleesbaar: 0, acties: 0, perTeam: {} }
    for (const f of features) {
      c[f.properties.match]++
      c.acties += f.properties.openActies.length
      for (const team of f.properties.openActies) c.perTeam[team] = (c.perTeam[team] || 0) + 1
    }
    return c
  }, [features])

  const editContract = useCallback((id) => {
    setSelectedId(id)
    setEditingId(id)
  }, [])
  const openFullForm = useCallback((id) => router.push(`/contracts/${id}?terug=kaart`), [router])
  // Na opslaan opnieuw ophalen: een gewijzigde kadastrale aanduiding geeft andere percelen
  const afterSave = useCallback(async () => {
    await loadData()
    setEditingId(null)
  }, [loadData])
  // Na een nieuwe of afgeronde actie de markeringen in de lijst bijwerken
  const reloadData = useCallback(() => loadData().catch((err) => setError(err.message)), [loadData])
  const selectContract = useCallback((id) => {
    setSelectedId(id)
    setEditingId((current) => (current === id ? current : null))
  }, [])

  const exportGeoJSON = () => {
    const collection = { type: 'FeatureCollection', features: features.filter((f) => f.geometry) }
    const blob = new Blob([JSON.stringify(collection)], { type: 'application/geo+json' })
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'contracten.geojson' })
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-30 flex bg-white">
      <section className="w-[480px] shrink-0 flex flex-col min-h-0 border-r border-gray-200">
        <div className="p-4 space-y-3 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold text-gray-900">Contracten op de kaart</h1>
            <button
              onClick={exportGeoJSON}
              disabled={!data}
              title="Download als GeoJSON voor ArcGIS Online / ArcGIS Pro"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              GeoJSON
            </button>
          </div>
          {data && (
            <p className="text-xs text-gray-500">
              {counts.volledig + counts.deels} van {features.length} contracten op de kaart
              {' · '}{counts.deels} deels · {counts.geen} niet in kadaster · {counts.onleesbaar} onleesbaar
            </p>
          )}
          <SmartSearch
            value={search}
            onChange={setSearch}
            schema={contractSchema}
            placeholder="Zoek: nummer, klant, kadaster, ov 2024, > 10k…"
            resultCount={search ? filtered.length : null}
          />
          <div className="flex gap-2">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="flex-1 px-2 py-1.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-700">
              <option value="all">Alle statussen</option>
              <option value="active">Actief</option>
              <option value="verlopen">Verlopen (alle)</option>
              <option value="beschikbaar">Verlopen · beschikbaar</option>
              <option value="gereserveerd">Verlopen · gereserveerd</option>
              <option value="draft">Concept</option>
            </select>
            <select value={landFilter} onChange={(e) => setLandFilter(e.target.value)} className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-700">
              <option value="all">NL + BE</option>
              <option value="NL">Nederland</option>
              <option value="BE">België</option>
            </select>
            <select value={matchFilter} onChange={(e) => setMatchFilter(e.target.value)} className="flex-1 px-2 py-1.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-700">
              <option value="all">Alle koppelingen</option>
              <option value="kaart">Op de kaart</option>
              <option value="niet">Niet op de kaart</option>
            </select>
          </div>
          <select
            value={actieFilter}
            onChange={(e) => setActieFilter(e.target.value)}
            className={`w-full px-2 py-1.5 text-sm border rounded-lg bg-white ${actieFilter === 'all' ? 'border-gray-300 text-gray-700' : 'border-amber-400 text-amber-800'}`}
          >
            <option value="all">Alle contracten (acties: {counts.acties} open)</option>
            <option value="open">Met open acties ({counts.acties})</option>
            {Object.entries(TEAMS).map(([key, t]) => (
              <option key={key} value={key}>Open acties {t.label} ({counts.perTeam[key] || 0})</option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {!data && !error && (
            <div className="p-8 text-center text-sm text-gray-400">
              <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin" />
              Percelen ophalen bij het Kadaster (PDOK)… de eerste keer kan dit ~15 seconden duren.
            </div>
          )}
          {error && <div className="m-4 px-3 py-2 text-sm rounded-lg bg-red-50 border border-red-200 text-red-700">Fout: {error}</div>}
          <ul className="divide-y divide-gray-100">
            {filtered.map(({ properties: p }) => (
              <li
                key={p.id}
                onClick={() => selectContract(p.id)}
                className={`px-4 py-2 cursor-pointer text-sm ${activeSelectedId === p.id ? 'bg-blue-100/70' : 'hover:bg-gray-50'}`}
              >
                <div className="flex items-center gap-2">
                  <MatchIcon match={p.match} />
                  <span className="font-medium text-gray-800">{p.contractNumber}</span>
                  {p.land && <span className="text-[10px] font-semibold text-gray-400">{p.land}</span>}
                  {p.openActies.length > 0 && (
                    <span
                      title={`Open acties: ${p.openActies.map((t) => TEAMS[t]?.label ?? t).join(', ')}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20"
                    >
                      <ListTodo className="w-3 h-3" />
                      {p.openActies.length}
                    </span>
                  )}
                  <span className="ml-auto"><StatusBadge p={p} /></span>
                </div>
                <div className="pl-5.5 flex justify-between gap-2 text-xs text-gray-500">
                  <span className="truncate">{p.customerName}</span>
                  <span className="truncate text-right">{p.kadastrale || '—'}</span>
                </div>
                {hitNotes[p.id] && <p className="pl-5.5 text-xs text-emerald-700">{hitNotes[p.id].join(' · ')}</p>}
              </li>
            ))}
          </ul>
        </div>

        {selected && (
          <Detail
            p={selected}
            demo={demo}
            editing={editingId === selected.id}
            onClose={() => selectContract(null)}
            onEdit={editContract}
            onCancelEdit={() => setEditingId(null)}
            onSaved={afterSave}
            onFullForm={openFullForm}
            onNotesChange={reloadData}
          />
        )}
      </section>

      <section className="flex-1 min-w-0">
        <ArcgisContractMap
          features={features}
          visibleIds={visibleIds}
          selectedId={activeSelectedId}
          onSelect={selectContract}
          onEdit={editContract}
          legend={{ counts: legendCounts, active: statusFilter, onPick: pickLegend }}
          zoomRequest={zoomRequest}
        />
      </section>
    </div>
  )
}
