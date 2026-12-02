'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRightLeft, UserPlus, Lock, X, Building2, Scissors, Users } from 'lucide-react'
import CustomerPicker from './CustomerPicker'
import { KLANTWIJZIGING_REDENEN } from '@/lib/klantwijziging'

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const today = () => new Date().toISOString().slice(0, 10)

// Uitgegrijsde knoppen: laten zien wat later mogelijk wordt
function FutureButton({ icon: Icon, label, uitleg }) {
  return (
    <button
      type="button"
      disabled
      title={`${uitleg} (komt later)`}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-400 bg-gray-50 border border-dashed border-gray-300 rounded-lg cursor-not-allowed"
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
      <span className="text-[10px] uppercase tracking-wide">binnenkort</span>
    </button>
  )
}

function ChangeDialog({ contract, current, customers, onClose, onDone }) {
  const zonderKlant = !current && !contract.debiteurnummer
  const [reden, setReden] = useState(zonderKlant ? 'koppeling' : 'overdracht')
  const [nieuw, setNieuw] = useState(null)
  const [ingangsdatum, setIngangsdatum] = useState(today())
  const [toelichting, setToelichting] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const r = KLANTWIJZIGING_REDENEN[reden]

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/contracts/${contract.id}/customer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ debiteurnummer: nieuw.debiteurnummer, reden, ingangsdatum: r.datum ? ingangsdatum : null, toelichting }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Wijzigen mislukt')
      onDone(nieuw)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-auto bg-white rounded-2xl shadow-2xl border border-gray-200 p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{zonderKlant ? 'Klant koppelen' : 'Klant van het contract wijzigen'}</h2>
            <p className="text-sm text-gray-500">
              {contract.contractNumber}
              {current && <> · nu: <span className="font-medium text-gray-700">{current.debiteurnummer} {current.name}</span></>}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        {error && <div className="px-3 py-2 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Reden</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {Object.entries(KLANTWIJZIGING_REDENEN)
              .filter(([key, v]) => (zonderKlant ? key === 'koppeling' || v.toekomst : !v.alleenZonderKlant))
              .map(([key, v]) => (
                <label
                  key={key}
                  title={v.toekomst ? 'Komt later' : undefined}
                  className={`flex gap-2 p-2.5 rounded-lg border text-sm ${
                    v.toekomst
                      ? 'border-dashed border-gray-200 bg-gray-50 text-gray-400 cursor-not-allowed'
                      : reden === key ? 'border-blue-500 bg-blue-50 cursor-pointer' : 'border-gray-200 hover:bg-gray-50 cursor-pointer'
                  }`}
                >
                  <input type="radio" name="reden" value={key} checked={reden === key} disabled={v.toekomst} onChange={() => setReden(key)} className="mt-0.5" />
                  <span>
                    <span className={`flex items-center gap-1.5 font-medium ${v.toekomst ? '' : 'text-gray-800'}`}>
                      {v.label}
                      {v.toekomst && <span className="inline-flex items-center gap-0.5 text-[10px] uppercase tracking-wide"><Lock className="w-3 h-3" />binnenkort</span>}
                    </span>
                    <span className="block text-xs text-gray-500">{v.uitleg}</span>
                  </span>
                </label>
              ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Nieuwe klant</p>
          <CustomerPicker customers={customers} value={nieuw?.debiteurnummer} onChange={setNieuw} exclude={contract.debiteurnummer} />
          <p className="mt-1 text-xs text-gray-500">
            Staat de klant er niet tussen? <Link href="/customers" className="text-blue-600 hover:underline">Maak eerst een klant aan</Link>.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          {r.datum && (
            <label className="text-xs font-medium text-gray-500">
              Ingangsdatum
              <input type="date" value={ingangsdatum} onChange={(e) => setIngangsdatum(e.target.value)} className={inputClass} />
            </label>
          )}
          <label className={`text-xs font-medium text-gray-500 ${r.datum ? 'sm:col-span-2' : 'sm:col-span-3'}`}>
            Toelichting (optioneel)
            <input type="text" value={toelichting} onChange={(e) => setToelichting(e.target.value)} placeholder="bv. notariële akte 12-11-2026, kenmerk …" className={inputClass} />
          </label>
        </div>

        {nieuw && (
          <div className="px-3 py-2 rounded-lg bg-gray-50 border border-gray-200 text-sm text-gray-700">
            <span className="text-gray-500">{current ? `${current.debiteurnummer} ${current.name}` : 'Geen klant'}</span>
            {' → '}
            <span className="font-medium">{nieuw.debiteurnummer} {nieuw.name}</span>
            {r.datum && <span className="text-gray-500"> per {ingangsdatum.split('-').reverse().join('-')}</span>}
            <p className="text-xs text-gray-500 mt-1">
              Wordt vastgelegd als notitie bij het contract en is terug te zien op beide klantkaarten.
              {reden === 'overdracht' && ' Facturen die al zijn gemaakt blijven op naam van de vorige klant.'}
            </p>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Annuleren</button>
          <button type="button" onClick={submit} disabled={!nieuw || saving} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Bezig…' : zonderKlant ? 'Koppelen' : 'Klant wijzigen'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Klant van het contract: kaartje met gegevens, wijzigen (overdracht/correctie) en toekomstige opties
export default function ContractCustomer({ contract, debiteurnummer, customers, onChanged }) {
  const [open, setOpen] = useState(false)
  const current = customers.find((c) => c.debiteurnummer === debiteurnummer || (debiteurnummer && c.debiteurnummerOud === debiteurnummer))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-4 p-3 rounded-lg border border-gray-200 bg-gray-50/60">
        <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
          <Building2 className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          {current ? (
            <>
              <Link href={`/customers/${current.id}`} className="font-medium text-gray-900 hover:text-blue-700 hover:underline">{current.name}</Link>
              <p className="text-xs text-gray-500">
                Debiteur {current.debiteurnummer}
                {current.debiteurnummerOud && ` (oud ${current.debiteurnummerOud})`}
                {[current.address, current.city].some(Boolean) && ` · ${[current.address, current.city].filter(Boolean).join(', ')}`}
                {current.email && ` · ${current.email}`}
              </p>
            </>
          ) : debiteurnummer ? (
            <>
              <p className="font-medium text-gray-900">Debiteur {debiteurnummer}</p>
              <p className="text-xs text-amber-700">Dit debiteurnummer staat niet in de klantenlijst. <Link href="/customers" className="underline">Klant aanmaken</Link></p>
            </>
          ) : (
            <>
              <p className="font-medium text-gray-900">Geen klant gekoppeld</p>
              <p className="text-xs text-gray-500">Koppel een klant om dit contract te kunnen factureren.</p>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-700 bg-white border border-blue-200 rounded-lg hover:bg-blue-50"
        >
          {debiteurnummer ? <ArrowRightLeft className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
          {debiteurnummer ? 'Klant wijzigen' : 'Klant koppelen'}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <FutureButton icon={Scissors} label="Grond splitsen" uitleg={KLANTWIJZIGING_REDENEN.splitsing.uitleg} />
        <FutureButton icon={Users} label="Meerdere klanten" uitleg={KLANTWIJZIGING_REDENEN.gedeeltelijk.uitleg} />
      </div>
      {open && (
        <ChangeDialog
          contract={{ ...contract, debiteurnummer }}
          current={current}
          customers={customers}
          onClose={() => setOpen(false)}
          onDone={(nieuw) => {
            setOpen(false)
            onChanged(nieuw)
          }}
        />
      )}
    </div>
  )
}
