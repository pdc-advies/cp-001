'use client'

import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { Plus, Download, Pencil, Trash2, FileText, Upload, AlertTriangle, ChevronDown, ChevronRight, MapPin, History } from 'lucide-react'
import ContractModal from './ContractModal'
import SmartSearch, { useUrlQuery } from './SmartSearch'
import { searchRecords } from '@/lib/search'
import { contractSchema, landVan } from '@/lib/searchSchemas'
import { annualPrice } from '@/lib/invoicing'
import { AFLOPEND_MAANDEN, loptAf, resterend } from '@/lib/looptijd'
import { WEERGAVE_KEY, LAATSTE_KEY } from '@/lib/weergave'
import { ROLLEN, STAPPEN } from '@/lib/proces/definitie'

const STATUS_CONFIG = {
  active: {
    label: 'Actief',
    dot: 'bg-green-500',
    badge: 'bg-green-50 text-green-700 ring-green-600/20'
  },
  expired: {
    label: 'Verlopen',
    dot: 'bg-gray-400',
    badge: 'bg-gray-50 text-gray-600 ring-gray-500/20'
  },
  draft: {
    label: 'Concept',
    dot: 'bg-amber-400',
    badge: 'bg-amber-50 text-amber-700 ring-amber-600/20'
  }
}

function StatusBadge({ status }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.draft
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${config.badge}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  )
}

function formatDate(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

function formatCurrency(value) {
  if (value == null) return '—'
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value)
}

export default function ContractsClient({ initialContracts, initialCustomers = [] }) {
  const [contracts, setContracts] = useState(initialContracts)
  const [customers, setCustomers] = useState(initialCustomers)
  const [search, setSearch] = useUrlQuery()
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [landFilter, setLandFilter] = useState('all')
  const [modal, setModal] = useState({ open: false, contract: null }) // new contract only
  const [deleting, setDeleting] = useState(null)
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleting_all, setDeletingAll] = useState(false)
  const [collapsed, setCollapsed] = useState(new Set())
  const [laatsteId, setLaatsteId] = useState(null)

  // Weergave (zoekterm, filters, ingeklapte groepen) bewaren voor dit tabblad, zodat die er nog staat
  // als je terugkomt uit een contract; het laatst geopende contract wordt gemarkeerd en in beeld gebracht
  const hersteld = useRef(false)
  useEffect(() => {
    try {
      const w = JSON.parse(sessionStorage.getItem(WEERGAVE_KEY) || 'null')
      if (w) {
        if (w.status) setStatusFilter(w.status)
        if (w.type) setTypeFilter(w.type)
        if (w.land) setLandFilter(w.land)
        if (Array.isArray(w.collapsed)) setCollapsed(new Set(w.collapsed))
        if (w.q && !new URLSearchParams(window.location.search).get('q')) setSearch(w.q)
      }
      const id = parseInt(sessionStorage.getItem(LAATSTE_KEY))
      if (id) setLaatsteId(id)
    } catch {}
    hersteld.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!hersteld.current) return
    sessionStorage.setItem(WEERGAVE_KEY, JSON.stringify({ q: search, status: statusFilter, type: typeFilter, land: landFilter, collapsed: [...collapsed] }))
  }, [search, statusFilter, typeFilter, landFilter, collapsed])
  const fileInputRef = useRef(null)

  const contractTypes = useMemo(() => {
    const types = [...new Set(contracts.map(c => c.contractType).filter(Boolean))].sort()
    return types
  }, [contracts])

  const customerMap = useMemo(() => {
    const m = {}
    for (const c of customers) {
      m[c.debiteurnummer] = c
      if (c.debiteurnummerOud) m[c.debiteurnummerOud] = c
    }
    return m
  }, [customers])

  // Klantnaam via het debiteurnummer meezoeken
  const searchable = useMemo(
    () => contracts.map(c => ({ ...c, klantNaam: customerMap[c.debiteurnummer]?.name ?? null, _contract: c })),
    [contracts, customerMap]
  )

  // Gevonden waarden per contract (bv. "OV 2024: € 1.234"), getoond onder het contractnummer
  const { filtered, hitNotes } = useMemo(() => {
    const notes = {}
    const list = []
    for (const { item, notes: n } of searchRecords(searchable, search, contractSchema)) {
      const c = item._contract
      if (statusFilter === 'aflopend' ? !loptAf(c) : statusFilter === 'onhold' ? !c.onHold : statusFilter === 'proces' ? !c.proces : statusFilter !== 'all' && c.status !== statusFilter) continue
      if (typeFilter !== 'all' && c.contractType !== typeFilter) continue
      if (landFilter !== 'all' && !landVan(c).split('+').includes(landFilter)) continue
      if (n.length) notes[c.id] = n
      list.push(c)
    }
    return { filtered: list, hitNotes: notes }
  }, [searchable, search, statusFilter, typeFilter, landFilter])

  // Aantal contracten per land (zelfde indeling als op de kaart, op basis van de kadastrale aanduiding)
  const landCounts = useMemo(() => {
    const n = { NL: 0, BE: 0 }
    for (const c of contracts) for (const l of landVan(c).split('+')) if (l in n) n[l]++
    return n
  }, [contracts])

  const grouped = useMemo(() => {
    const map = {}
    for (const c of filtered) {
      const key = c.debiteurnummer || '—'
      if (!map[key]) map[key] = []
      map[key].push(c)
    }
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b, 'nl'))
      .map(([debiteur, items]) => ({
        debiteur,
        contracts: [...items].sort((a, b) => a.contractNumber.localeCompare(b.contractNumber, 'nl')),
        totalM2: items.reduce((s, c) => s + (c.m2 || 0), 0),
        totalJaarprijs: items.reduce((s, c) =>
          s + (c.fixedPrice ? (c.contractValue || 0) : (c.m2 != null && c.pricePerM2 != null ? c.m2 * c.pricePerM2 : c.contractValue || 0)), 0)
      }))
  }, [filtered])

  // Groep van het laatst geopende contract openklappen en het contract eenmalig in beeld scrollen
  const gescrold = useRef(false)
  useEffect(() => {
    if (!laatsteId || gescrold.current) return
    const groep = grouped.find(g => g.contracts.some(c => c.id === laatsteId))
    if (!groep) return
    if (collapsed.has(groep.debiteur)) {
      setCollapsed(prev => { const n = new Set(prev); n.delete(groep.debiteur); return n })
      return
    }
    const rij = document.getElementById(`contract-${laatsteId}`)
    if (rij) {
      gescrold.current = true
      rij.scrollIntoView({ block: 'center' })
    }
  }, [laatsteId, grouped, collapsed])

  const toggleGroup = (key) => setCollapsed(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })
  const collapseAll = () => setCollapsed(new Set(grouped.map(g => g.debiteur)))
  const expandAll = () => setCollapsed(new Set())

  const refresh = useCallback(async () => {
    const [cRes, kRes] = await Promise.all([
      fetch('/api/contracts'),
      fetch('/api/customers'),
    ])
    if (cRes.ok) {
      // De API kent de processtap niet; die blijft staan uit de pagina
      const nieuw = await cRes.json()
      setContracts(prev => {
        const proces = Object.fromEntries(prev.filter(c => c.proces).map(c => [c.id, c.proces]))
        return nieuw.map(c => ({ ...c, proces: proces[c.id] ?? null }))
      })
    }
    if (kRes.ok) setCustomers(await kRes.json())
  }, [])

  const openNew = () => setModal({ open: true, contract: null })
  const closeModal = () => setModal({ open: false, contract: null })

  const handleSave = async () => {
    closeModal()
    await refresh()
  }

  const handleDelete = async (id) => {
    if (!confirm('Weet je zeker dat je dit contract wilt verwijderen?')) return
    setDeleting(id)
    try {
      await fetch(`/api/contracts/${id}`, { method: 'DELETE' })
      await refresh()
    } finally {
      setDeleting(null)
    }
  }

  const handleDeleteAll = async () => {
    setDeletingAll(true)
    try {
      await fetch('/api/contracts', { method: 'DELETE' })
      setContracts([])
    } finally {
      setDeletingAll(false)
      setDeleteConfirm(false)
    }
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setImportResult(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/contracts/import', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Import mislukt')
      setImportResult(data)
      await refresh()
    } catch (err) {
      setImportResult({ error: err.message })
    } finally {
      setImporting(false)
      e.target.value = ''
    }
  }

  // Kengetallen volgen het landfilter; waarde = jaarprijs (m² × prijs of vaste contractwaarde), net als de kolom Jaarprijs
  const inLand = c => landFilter === 'all' || landVan(c).split('+').includes(landFilter)
  const activeContracts = contracts.filter(c => c.status === 'active' && inLand(c))
  const totalValue = activeContracts.reduce((sum, c) => sum + (annualPrice(c) || 0), 0)
  const draftCount = contracts.filter(c => c.status === 'draft' && inLand(c)).length
  const aflopendCount = contracts.filter(c => loptAf(c) && inLand(c)).length
  const onHoldCount = contracts.filter(c => c.onHold).length
  const procesCount = contracts.filter(c => c.proces).length

  // Exporteert precies wat er in de lijst staat (zoekopdracht en filters)
  const [exporting, setExporting] = useState(false)
  const exportExcel = async () => {
    setExporting(true)
    try {
      const res = await fetch('/api/contracts/export/excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: filtered.map(c => c.id) }),
      })
      if (!res.ok) throw new Error('Export mislukt')
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = filtered.length === contracts.length ? 'contracten.xlsx' : `contracten-selectie-${filtered.length}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }
  const landLabel = { all: '', NL: ' · Nederland', BE: ' · België' }[landFilter]
  const split = useMemo(() => {
    const s = { NL: 0, BE: 0, geen: 0 }
    for (const c of contracts) {
      if (c.status !== 'active') continue
      const landen = landVan(c).split('+').filter(Boolean)
      if (!landen.length) s.geen += annualPrice(c) || 0
      for (const l of landen) if (l in s) s[l] += annualPrice(c) || 0
    }
    return s
  }, [contracts])
  const mln = v => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 }).format(v)

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Contracten</h1>
        <a href="/wijzigingen" className="ml-auto mr-3 inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-blue-700">
          <History className="w-4 h-4" />
          Wijzigingen
        </a>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
        >
          <Plus className="w-4 h-4" />
          Nieuw contract
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-500">Actieve contracten{landLabel}</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{activeContracts.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-500">Jaarwaarde actieve contracten{landLabel}</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{formatCurrency(totalValue)}</p>
          {landFilter === 'all' ? (
            <p className="mt-1 text-xs text-gray-500">
              <button type="button" onClick={() => setLandFilter('NL')} className="hover:text-blue-700 hover:underline">NL {mln(split.NL)}</button>
              {' · '}
              <button type="button" onClick={() => setLandFilter('BE')} className="hover:text-blue-700 hover:underline">BE {mln(split.BE)}</button>
              {split.geen > 0 && <span title="Contracten zonder herkenbare kadastrale aanduiding"> · zonder kadaster {mln(split.geen)}</span>}
            </p>
          ) : (
            <p className="mt-1 text-xs text-gray-500">
              {totalValue > 0 && `${Math.round((totalValue / (split.NL + split.BE + split.geen || 1)) * 100)}% van het totaal · `}
              <button type="button" onClick={() => setLandFilter('all')} className="text-blue-600 hover:underline">toon NL + BE</button>
            </p>
          )}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 px-5 py-4">
          <p className="text-sm text-gray-500">Concepten{landLabel}</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">{draftCount}</p>
        </div>
        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'aflopend' ? 'all' : 'aflopend')}
          className={`text-left bg-white rounded-xl border px-5 py-4 hover:border-amber-300 ${statusFilter === 'aflopend' ? 'border-amber-400 ring-1 ring-amber-300' : 'border-gray-200'}`}
        >
          <p className="text-sm text-gray-500">Lopen af binnen {AFLOPEND_MAANDEN} maanden{landLabel}</p>
          <p className="text-3xl font-bold text-amber-700 mt-1">{aflopendCount}</p>
          <p className="mt-1 text-xs text-gray-500">{statusFilter === 'aflopend' ? 'Toon alle contracten' : 'Toon deze contracten'}</p>
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-3 mb-4">
        <SmartSearch
          value={search}
          onChange={setSearch}
          schema={contractSchema}
          placeholder="Zoek: SCA0001, €1000-5000, ov 2024, actief erfpacht…"
          resultCount={search ? filtered.length : null}
          className="flex-1 min-w-64 max-w-md self-start"
        />
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">Alle statussen</option>
          <option value="active">Actief</option>
          <option value="expired">Verlopen</option>
          <option value="draft">Concept</option>
          <option value="aflopend">Loopt af binnen {AFLOPEND_MAANDEN} maanden</option>
          <option value="onhold">Facturatie on hold ({onHoldCount})</option>
          <option value="proces">In contractproces ({procesCount})</option>
        </select>
        {contractTypes.length > 0 && (
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Alle typen</option>
            {contractTypes.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        )}
        <select
          value={landFilter}
          onChange={e => setLandFilter(e.target.value)}
          title="Op basis van de kadastrale aanduiding, net als op de kaart"
          className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">NL + BE</option>
          <option value="NL">Nederland ({landCounts.NL})</option>
          <option value="BE">België ({landCounts.BE})</option>
        </select>
        <button
          type="button"
          onClick={exportExcel}
          disabled={exporting || filtered.length === 0}
          title="Exporteert de contracten die nu in de lijst staan"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
        >
          <Download className="w-4 h-4" />
          {exporting ? 'Exporteren…' : filtered.length === contracts.length ? 'Export Excel' : `Export Excel (${filtered.length})`}
        </button>
        <a
          href="/api/contracts/export/unit4"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors"
        >
          <Download className="w-4 h-4" />
          Export Unit4
        </a>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          onChange={handleImport}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-60 transition-colors"
        >
          <Upload className="w-4 h-4" />
          {importing ? 'Importeren...' : 'Import Excel'}
        </button>
        {!deleteConfirm ? (
          <button
            onClick={() => setDeleteConfirm(true)}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm text-red-600 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Verwijder alles
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-red-50 border border-red-300 rounded-lg">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span className="text-red-700 font-medium">Weet je het zeker?</span>
            <button
              onClick={handleDeleteAll}
              disabled={deleting_all}
              className="px-2 py-0.5 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:opacity-60"
            >
              {deleting_all ? 'Bezig...' : 'Ja, verwijder alles'}
            </button>
            <button onClick={() => setDeleteConfirm(false)} className="text-gray-500 hover:text-gray-700 text-xs underline">
              Annuleren
            </button>
          </div>
        )}
      </div>

      {importResult && (
        <div className={`mb-4 px-4 py-3 rounded-lg text-sm border ${importResult.error ? 'bg-red-50 border-red-200 text-red-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
          {importResult.error
            ? `Import fout: ${importResult.error}`
            : `Import klaar: ${importResult.created} ${importResult.created === 1 ? 'contract' : 'contracten'} aangemaakt${importResult.skipped ? `, ${importResult.skipped} overgeslagen omdat het contractnummer al bestaat (${importResult.skippedNumbers.join(', ')}${importResult.skipped > importResult.skippedNumbers.length ? ', …' : ''})` : ''}.`
          }
          <button onClick={() => setImportResult(null)} className="ml-3 underline opacity-70 hover:opacity-100">sluiten</button>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {grouped.length > 0 && (
          <div className="flex items-center gap-3 px-4 py-2 border-b border-gray-100 bg-gray-50/60">
            <span className="text-xs text-gray-400">{grouped.length} debiteuren · {filtered.length} contracten</span>
            <div className="flex gap-2 ml-auto">
              <button onClick={expandAll} className="text-xs text-blue-600 hover:underline">Alle uitklappen</button>
              <span className="text-gray-300">|</span>
              <button onClick={collapseAll} className="text-xs text-blue-600 hover:underline">Alle inklappen</button>
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-medium text-gray-500 whitespace-nowrap">Contract Nr</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 whitespace-nowrap">Type</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 whitespace-nowrap">Kadastrale</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 whitespace-nowrap">Startdatum</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 whitespace-nowrap">Einddatum</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500 whitespace-nowrap">m²</th>
                <th className="sticky right-0 bg-gray-50 px-4 py-3 text-right font-medium text-gray-500 whitespace-nowrap shadow-[-8px_0_8px_-4px_rgba(0,0,0,0.04)]">Jaarprijs</th>
              </tr>
            </thead>
            {grouped.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <FileText className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                    <p className="text-gray-400 text-sm">Geen contracten gevonden</p>
                  </td>
                </tr>
              </tbody>
            ) : grouped.map(({ debiteur, contracts: groupContracts, totalM2, totalJaarprijs }) => {
              const isCollapsed = collapsed.has(debiteur)
              return (
                <tbody key={debiteur}>
                  {/* Group header row */}
                  {(() => {
                    const customer = customerMap[debiteur]
                    const addressLine = [customer?.address, customer?.city].filter(Boolean).join(', ')
                    return (
                      <tr
                        onClick={() => toggleGroup(debiteur)}
                        className="cursor-pointer bg-blue-50/40 hover:bg-blue-50 border-t border-blue-100 select-none"
                      >
                        <td colSpan={8} className="px-4 py-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {isCollapsed
                              ? <ChevronRight className="w-4 h-4 text-blue-400 shrink-0" />
                              : <ChevronDown className="w-4 h-4 text-blue-400 shrink-0" />
                            }
                            <span className="font-semibold text-gray-800">{debiteur}</span>
                            {customer && (
                              <span className="font-medium text-gray-700">{customer.name}</span>
                            )}
                            {addressLine && (
                              <span className="text-gray-400 text-xs">{addressLine}</span>
                            )}
                            <span className="text-gray-400 text-xs">
                              · {groupContracts.length} {groupContracts.length === 1 ? 'contract' : 'contracten'}
                            </span>
                            {totalM2 > 0 && (
                              <span className="text-gray-400 text-xs">
                                · {new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(totalM2)} m²
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="sticky right-0 bg-blue-50/60 px-4 py-2 text-right font-semibold text-gray-700 whitespace-nowrap shadow-[-8px_0_8px_-4px_rgba(0,0,0,0.04)]">
                          {totalJaarprijs > 0 ? formatCurrency(totalJaarprijs) : '—'}
                        </td>
                      </tr>
                    )
                  })()}
                  {/* Contract rows */}
                  {!isCollapsed && groupContracts.map(contract => (
                    <tr
                      key={contract.id}
                      id={`contract-${contract.id}`}
                      className={`transition-colors border-t border-gray-100 ${contract.id === laatsteId ? 'bg-amber-50 hover:bg-amber-100 shadow-[inset_3px_0_0_0_#f59e0b]' : 'hover:bg-gray-50'}`}
                    >
                      <td className="pl-10 pr-4 py-2.5 font-medium text-gray-800 whitespace-nowrap">
                        {contract.contractNumber}
                        {contract.id === laatsteId && <span className="block text-xs font-normal text-amber-700">Laatst geopend</span>}
                        {hitNotes[contract.id]?.map(n => (
                          <span key={n} className="block text-xs font-normal text-emerald-700">{n}</span>
                        ))}
                      </td>
                      <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap text-xs">
                        {contract.contractType || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap text-xs">
                        {contract.kadastrale || '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={contract.status} />
                        {contract.onHold && (
                          <span title={contract.onHoldReason || ''} className="ml-1 inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20">On hold</span>
                        )}
                        {contract.proces && STAPPEN[contract.proces.stap] && (
                          <a href={`/proces/${contract.proces.id}`} className="mt-1 block text-xs text-blue-700 hover:underline" title={STAPPEN[contract.proces.stap].label}>
                            {contract.proces.soort === 'vervolg' ? 'Vervolg' : 'In proces'} · {ROLLEN[STAPPEN[contract.proces.stap].rol].label}
                          </a>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{formatDate(contract.startDate)}</td>
                      <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">
                        {formatDate(contract.endDate)}
                        {contract.status === 'active' && (() => {
                          const r = resterend(contract.endDate)
                          return r && !r.verlopen && <span className={`block text-xs ${r.maanden < AFLOPEND_MAANDEN ? 'text-amber-700' : 'text-gray-400'}`}>{r.tekst}</span>
                        })()}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-600 whitespace-nowrap">
                        {contract.m2 != null
                          ? new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(contract.m2)
                          : '—'}
                      </td>
                      <td className={`sticky right-0 ${contract.id === laatsteId ? 'bg-amber-50' : 'bg-white'} px-3 py-2.5 shadow-[-8px_0_8px_-4px_rgba(0,0,0,0.04)]`}>
                        <div className="flex items-center justify-end gap-1">
                          <span className="text-sm font-medium text-gray-700 whitespace-nowrap mr-1">
                            {contract.m2 != null && contract.pricePerM2 != null
                              ? formatCurrency(contract.m2 * contract.pricePerM2)
                              : formatCurrency(contract.contractValue)}
                          </span>
                          {contract.kadastrale && (
                            <a
                              href={`/kaart?contract=${contract.id}`}
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                              title="Toon op kaart"
                            >
                              <MapPin className="w-4 h-4" />
                            </a>
                          )}
                          <a
                            href={`/contracts/${contract.id}`}
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                            title="Bewerken"
                          >
                            <Pencil className="w-4 h-4" />
                          </a>
                          <button
                            onClick={() => handleDelete(contract.id)}
                            disabled={deleting === contract.id}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40"
                            title="Verwijderen"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              )
            })}
          </table>
        </div>
      </div>

      {modal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative w-full max-w-2xl">
            <ContractModal
              contract={modal.contract}
              customers={customers}
              onClose={closeModal}
              onSave={handleSave}
            />
          </div>
        </div>
      )}
    </div>
  )
}
