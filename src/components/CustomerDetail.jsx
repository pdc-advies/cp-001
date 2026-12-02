'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Pencil, Link2, Building2, Mail, Phone, MapPin, Merge, Download, RefreshCw, ArrowRightLeft, X, History } from 'lucide-react'
import CustomerModal from './CustomerModal'
import { annualPrice } from '@/lib/invoicing'
import { searchRecords } from '@/lib/search'
import { contractSchema } from '@/lib/searchSchemas'

const STATUS = {
  active: { label: 'Actief', className: 'bg-green-50 text-green-700 ring-green-600/20' },
  expired: { label: 'Verlopen', className: 'bg-gray-50 text-gray-600 ring-gray-500/20' },
  draft: { label: 'Concept', className: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
}
const eur = (v) => (v == null ? '—' : new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v))
const num = (v) => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(v)
const date = (s) => (s ? new Date(s).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

function FutureAction({ icon: Icon, label, uitleg }) {
  return (
    <button type="button" disabled title={`${uitleg} (komt later)`} className="w-full flex items-start gap-2 px-3 py-2 text-left text-sm text-gray-400 border border-dashed border-gray-200 rounded-lg bg-gray-50 cursor-not-allowed">
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <span>
        <span className="flex items-center gap-1.5">{label}<span className="text-[10px] uppercase tracking-wide">binnenkort</span></span>
        <span className="block text-xs">{uitleg}</span>
      </span>
    </button>
  )
}

// Contract zonder klant aan deze klant koppelen (wordt als notitie bij het contract vastgelegd)
function LinkDialog({ customer, unlinked, onClose, onDone }) {
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const list = useMemo(() => searchRecords(unlinked, query, contractSchema).map((r) => r.item), [unlinked, query])

  const link = async (c) => {
    setBusy(c.id)
    setError(null)
    const res = await fetch(`/api/contracts/${c.id}/customer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ debiteurnummer: customer.debiteurnummer, reden: 'koppeling' }),
    })
    const json = await res.json()
    if (!res.ok) {
      setError(json.error || 'Koppelen mislukt')
      setBusy(null)
      return
    }
    onDone()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-gray-200 p-6 space-y-3">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Contract koppelen aan {customer.name}</h2>
            <p className="text-sm text-gray-500">Contracten zonder klant ({unlinked.length}). Een contract van een andere klant overnemen gaat via “Klant wijzigen” op het contract.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>
        {error && <div className="px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
        <input value={query} onChange={(e) => setQuery(e.target.value)} autoFocus placeholder="Zoek contract…" className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <ul className="max-h-80 overflow-auto divide-y divide-gray-100 border border-gray-200 rounded-lg">
          {list.length === 0 && <li className="px-3 py-3 text-sm text-gray-400">Geen contracten zonder klant gevonden</li>}
          {list.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="font-medium text-gray-800 w-24">{c.contractNumber}</span>
              <span className="flex-1 truncate text-xs text-gray-500">{[c.contractType, c.kadastrale].filter(Boolean).join(' · ') || '—'}</span>
              <button type="button" onClick={() => link(c)} disabled={busy != null} className="px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 disabled:opacity-50">
                {busy === c.id ? 'Bezig…' : 'Koppelen'}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default function CustomerDetail({ customer, contracts, unlinked, history }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [linking, setLinking] = useState(false)

  const active = contracts.filter((c) => c.status === 'active')
  const totaalJaar = active.reduce((s, c) => s + (annualPrice(c) || 0), 0)
  const totaalM2 = active.reduce((s, c) => s + (c.m2 || 0), 0)
  const fictief = /fictieve klant/i.test(customer.notes ?? '')

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/customers" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Terug naar klanten">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center"><Building2 className="w-5 h-5" /></div>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-gray-900 truncate">{customer.name}</h1>
          <p className="text-sm text-gray-500">
            Debiteur {customer.debiteurnummer}{customer.debiteurnummerOud && ` · oud ${customer.debiteurnummerOud}`}
            {fictief && <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-medium uppercase tracking-wide bg-purple-50 text-purple-700">fictief (demo)</span>}
          </p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="ml-auto inline-flex items-center gap-2 px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
          <Pencil className="w-4 h-4" />
          Bewerken
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <div className="lg:col-span-2 space-y-5">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-gray-200 px-4 py-3"><p className="text-xs text-gray-500">Actieve contracten</p><p className="text-2xl font-bold text-gray-900">{active.length}<span className="text-sm font-normal text-gray-400"> / {contracts.length}</span></p></div>
            <div className="bg-white rounded-xl border border-gray-200 px-4 py-3"><p className="text-xs text-gray-500">Jaarprijs (actief)</p><p className="text-2xl font-bold text-gray-900">{eur(totaalJaar)}</p></div>
            <div className="bg-white rounded-xl border border-gray-200 px-4 py-3"><p className="text-xs text-gray-500">Oppervlakte (actief)</p><p className="text-2xl font-bold text-gray-900">{num(totaalM2)} m²</p></div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-800">Contracten</h2>
              <button type="button" onClick={() => setLinking(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-50">
                <Link2 className="w-3.5 h-3.5" />
                Contract koppelen
              </button>
            </div>
            {contracts.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400">Nog geen contracten gekoppeld.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-500 border-b border-gray-200 bg-gray-50">
                    <th className="px-4 py-2 text-left font-medium">Contract</th>
                    <th className="px-4 py-2 text-left font-medium">Type</th>
                    <th className="px-4 py-2 text-left font-medium">Status</th>
                    <th className="px-4 py-2 text-left font-medium">Looptijd</th>
                    <th className="px-4 py-2 text-right font-medium">m²</th>
                    <th className="px-4 py-2 text-right font-medium">Jaarprijs</th>
                  </tr>
                </thead>
                <tbody>
                  {contracts.map((c) => (
                    <tr key={c.id} onClick={() => router.push(`/contracts/${c.id}`)} className="border-b border-gray-100 cursor-pointer hover:bg-blue-50/50">
                      <td className="px-4 py-2 font-medium text-blue-700">{c.contractNumber}</td>
                      <td className="px-4 py-2 text-xs text-gray-500">{c.contractType || '—'}</td>
                      <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ${STATUS[c.status]?.className ?? STATUS.draft.className}`}>{STATUS[c.status]?.label ?? c.status}</span></td>
                      <td className="px-4 py-2 text-xs text-gray-500 whitespace-nowrap">{date(c.startDate)} – {c.endDate ? date(c.endDate) : 'onbepaald'}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-gray-600">{c.m2 != null ? num(c.m2) : '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{eur(annualPrice(c))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-2"><History className="w-4 h-4 text-gray-400" />Klantwijzigingen</h2>
            {history.length === 0 ? (
              <p className="text-sm text-gray-400">Nog geen overdrachten of correcties. Wijzig de klant via het contract (“Klant wijzigen”).</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {history.map((h) => (
                  <li key={h.id} className="py-2 text-sm">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <Link href={`/contracts/${h.contract.id}`} className="font-medium text-blue-700 hover:underline">{h.contract.contractNumber}</Link>
                      <span>{new Date(h.createdAt).toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' })} · {h.author}</span>
                    </div>
                    <p className="text-gray-700 whitespace-pre-line">{h.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2 text-sm">
            <h2 className="text-sm font-semibold text-gray-800">Gegevens</h2>
            <p className="flex gap-2 text-gray-700"><MapPin className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />{[customer.address, customer.city].filter(Boolean).join(', ') || '—'}</p>
            <p className="flex gap-2 text-gray-700"><Mail className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />{customer.email ? <a href={`mailto:${customer.email}`} className="text-blue-600 hover:underline break-all">{customer.email}</a> : '—'}</p>
            <p className="flex gap-2 text-gray-700"><Phone className="w-4 h-4 mt-0.5 text-gray-400 shrink-0" />{customer.phone || '—'}</p>
            {customer.notes && <p className="pt-2 border-t border-gray-100 text-xs text-gray-500 whitespace-pre-line">{customer.notes}</p>}
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-2">
            <h2 className="text-sm font-semibold text-gray-800">Meer mogelijkheden</h2>
            <FutureAction icon={ArrowRightLeft} label="Alle contracten overdragen" uitleg="Bij fusie of overname alle contracten in één keer naar een andere klant." />
            <FutureAction icon={Merge} label="Klanten samenvoegen" uitleg="Dubbele klanten samenvoegen tot één debiteur." />
            <FutureAction icon={Download} label="Gegevens ophalen uit KvK / KBO" uitleg="Naam en adres automatisch aanvullen uit het handelsregister." />
            <FutureAction icon={RefreshCw} label="Synchroniseren met Unit4" uitleg="Debiteurgegevens gelijk houden met Unit4." />
          </div>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setEditing(false)} />
          <div className="relative w-full max-w-lg">
            <CustomerModal customer={customer} onClose={() => setEditing(false)} onSave={() => { setEditing(false); router.refresh() }} />
          </div>
        </div>
      )}
      {linking && <LinkDialog customer={customer} unlinked={unlinked} onClose={() => setLinking(false)} onDone={() => { setLinking(false); router.refresh() }} />}
    </div>
  )
}
