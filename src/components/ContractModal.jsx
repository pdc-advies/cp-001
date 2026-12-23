'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import BtwCodeSelect from './BtwCodeSelect'
import CustomerPicker from './CustomerPicker'
import { NUMMER_REGELS } from '@/lib/contractNumbering'

const EMPTY_FORM = {
  contractNumber: '',
  customerName: '',
  kostenplaats: '',
  contractType: '',
  invoiceFrequency: '',
  manager: '',
  debiteurnummer: '',
  kadastrale: '',
  description: '',
  startDate: '',
  endDate: '',
  invoiceStartDate: '',
  invoiceEndDate: '',
  fixedPrice: false,
  contractValue: '',
  m2: '',
  pricePerM2: '',
  priceIndex: '',
  basePricePerM2: '',
  baseIndexYear: '',
  indexSeries: '',
  grootboekNieuw: '',
  grootboekOud: '',
  btwCode: '',
  invoiceRef: '',
  status: 'draft',
  notes: '',
  invoiceDateReason: ''
}

function Field({ label, required, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  )
}

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

export default function ContractModal({ contract, customers = [], onClose, onSave }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [btwCodes, setBtwCodes] = useState([])
  const [kiesKlant, setKiesKlant] = useState(false)
  const gekozenKlant = customers.find(c => c.debiteurnummer === form.debiteurnummer)
  // Nummervoorstel per land: NL klantcode + volgnummer, BE jaar + code + volgnummer
  const [nummer, setNummer] = useState({ land: 'NL', code: '', jaar: new Date().getFullYear(), melding: null })
  const stelNummerVoor = async () => {
    const q = new URLSearchParams({ land: nummer.land, code: nummer.code, jaar: nummer.jaar })
    const res = await fetch(`/api/contracts/nummer?${q}`)
    const d = await res.json()
    if (!res.ok) return setNummer(n => ({ ...n, melding: d.error }))
    setForm(f => ({ ...f, contractNumber: d.voorstel }))
    setNummer(n => ({ ...n, melding: d.laatste ? `Laatste nummer in deze reeks: ${d.laatste}` : 'Eerste nummer in deze reeks' }))
  }

  useEffect(() => {
    fetch('/api/btw-codes').then(r => (r.ok ? r.json() : [])).then(setBtwCodes).catch(() => {})
  }, [])

  useEffect(() => {
    if (contract) {
      setForm({
        contractNumber: contract.contractNumber || '',
        customerName: contract.customerName || '',
        kostenplaats: contract.kostenplaats || '',
        description: contract.description || '',
        startDate: contract.startDate
          ? new Date(contract.startDate).toISOString().split('T')[0]
          : '',
        endDate: contract.endDate
          ? new Date(contract.endDate).toISOString().split('T')[0]
          : '',
        fixedPrice: contract.fixedPrice ?? false,
        contractValue: contract.contractValue ?? '',
        m2: contract.m2 ?? '',
        pricePerM2: contract.pricePerM2 ?? '',
        priceIndex: contract.priceIndex ?? '',
        basePricePerM2: contract.basePricePerM2 ?? '',
        baseIndexYear: contract.baseIndexYear ?? '',
        indexSeries: contract.indexSeries ?? '',
        contractType: contract.contractType ?? '',
        invoiceFrequency: contract.invoiceFrequency ?? '',
        manager: contract.manager ?? '',
        debiteurnummer: contract.debiteurnummer ?? '',
        kadastrale: contract.kadastrale ?? '',
        invoiceStartDate: contract.invoiceStartDate
          ? new Date(contract.invoiceStartDate).toISOString().split('T')[0] : '',
        invoiceEndDate: contract.invoiceEndDate
          ? new Date(contract.invoiceEndDate).toISOString().split('T')[0] : '',
        grootboekNieuw: contract.grootboekNieuw ?? '',
        grootboekOud: contract.grootboekOud ?? '',
        btwCode: contract.btwCode ?? '',
        invoiceRef: contract.invoiceRef ?? '',
        status: contract.status || 'draft',
        notes: contract.notes || ''
      })
    } else {
      setForm(EMPTY_FORM)
    }
    setError(null)
  }, [contract])

  const set = field => e => setForm(f => ({ ...f, [field]: e.target.value }))
  const setCheck = field => e => setForm(f => ({ ...f, [field]: e.target.checked }))

  const handleSubmit = async e => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const body = {
        ...form,
        fixedPrice: form.fixedPrice,
        contractValue: form.contractValue !== '' ? parseFloat(form.contractValue) : null,
        m2: form.m2 !== '' ? parseFloat(form.m2) : null,
        pricePerM2: !form.fixedPrice && form.pricePerM2 !== '' ? parseFloat(form.pricePerM2) : null,
        priceIndex: form.priceIndex !== '' ? parseFloat(form.priceIndex) : null,
        basePricePerM2: form.basePricePerM2 !== '' ? parseFloat(form.basePricePerM2) : null,
        baseIndexYear: form.baseIndexYear !== '' ? parseInt(form.baseIndexYear) : null,
        endDate: form.endDate || null,
        invoiceStartDate: form.invoiceStartDate || null,
        invoiceEndDate: form.invoiceEndDate || null,
        kostenplaats: form.kostenplaats || null,
        contractType: form.contractType || null,
        invoiceFrequency: form.invoiceFrequency || null,
        manager: form.manager || null,
        debiteurnummer: form.debiteurnummer || null,
        kadastrale: form.kadastrale || null,
        indexSeries: form.indexSeries || null,
        description: form.description || null,
        grootboekNieuw: form.grootboekNieuw || null,
        grootboekOud: form.grootboekOud || null,
        btwCode: form.btwCode || null,
        invoiceRef: form.invoiceRef || null,
        notes: form.notes || null,
        // Zonder klant staat het contractnummer in customerName (zoals bij de geïmporteerde contracten)
        customerName: gekozenKlant?.name ?? (form.customerName || form.contractNumber),
      }
      const url = contract ? `/api/contracts/${contract.id}` : '/api/contracts'
      const res = await fetch(url, {
        method: contract ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Er is een fout opgetreden')
      }
      onSave()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200">
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
        <h2 className="text-base font-semibold text-gray-900">
          {contract ? 'Contract bewerken' : 'Nieuw contract'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
        {error && (
          <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Field label="Contractnummer" required>
            <input
              type="text"
              required
              value={form.contractNumber}
              onChange={set('contractNumber')}
              placeholder={NUMMER_REGELS[nummer.land].voorbeeld}
              className={inputClass}
            />
            {!contract && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <select value={nummer.land} onChange={e => setNummer(n => ({ ...n, land: e.target.value, melding: null }))} className="px-2 py-1 border border-gray-300 rounded-md bg-white">
                  {Object.entries(NUMMER_REGELS).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}
                </select>
                {nummer.land === 'BE' && (
                  <input type="number" value={nummer.jaar} onChange={e => setNummer(n => ({ ...n, jaar: e.target.value }))} className="w-20 px-2 py-1 border border-gray-300 rounded-md" title="Jaar" />
                )}
                <input value={nummer.code} onChange={e => setNummer(n => ({ ...n, code: e.target.value.toUpperCase() }))} placeholder={nummer.land === 'NL' ? 'Klantcode' : 'Code'} title={NUMMER_REGELS[nummer.land].uitleg} className="w-24 px-2 py-1 border border-gray-300 rounded-md" />
                <button type="button" onClick={stelNummerVoor} disabled={!nummer.code} className="px-2 py-1 text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 disabled:opacity-50">Volgend nummer</button>
                {nummer.melding && <span className="w-full text-gray-500">{nummer.melding}</span>}
              </div>
            )}
          </Field>
          <Field label="Klant">
            <button
              type="button"
              onClick={() => setKiesKlant(k => !k)}
              className={`${inputClass} text-left truncate ${gekozenKlant ? 'text-gray-900' : 'text-gray-400'}`}
            >
              {gekozenKlant ? `${gekozenKlant.debiteurnummer} · ${gekozenKlant.name}` : form.debiteurnummer || 'Kies een klant (optioneel)'}
            </button>
          </Field>
        </div>

        {kiesKlant && (
          <CustomerPicker
            customers={customers}
            value={form.debiteurnummer}
            autoFocus
            onChange={c => {
              setForm(p => ({ ...p, debiteurnummer: c.debiteurnummer, customerName: c.name }))
              setKiesKlant(false)
            }}
          />
        )}

        <div className="grid grid-cols-3 gap-4">
          <Field label="Kostenplaats">
            <input type="text" value={form.kostenplaats} onChange={set('kostenplaats')} placeholder="KP-100" className={inputClass} />
          </Field>
          <Field label="Type contract">
            <input type="text" value={form.contractType} onChange={set('contractType')} placeholder="Erfpacht, Huur…" className={inputClass} />
          </Field>
          <Field label="Frequentie">
            <select value={form.invoiceFrequency} onChange={set('invoiceFrequency')} className={inputClass}>
              <option value="">—</option>
              <option>Maand</option>
              <option>Kwartaal</option>
              <option>Jaar</option>
              <option>Ad Hoc</option>
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Field label="Kadastrale notatie">
            <input type="text" value={form.kadastrale} onChange={set('kadastrale')} placeholder="SvG M 1790" className={inputClass} />
          </Field>
          <Field label="Manager">
            <input type="text" value={form.manager} onChange={set('manager')} placeholder="Naam manager" className={inputClass} />
          </Field>
        </div>

        <Field label="Omschrijving">
          <textarea
            rows={2}
            value={form.description}
            onChange={set('description')}
            placeholder="Omschrijving van het contract..."
            className={`${inputClass} resize-none`}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Startdatum" required>
            <input
              type="date"
              required
              value={form.startDate}
              onChange={set('startDate')}
              className={inputClass}
            />
          </Field>
          <Field label="Einddatum">
            <input
              type="date"
              value={form.endDate}
              onChange={set('endDate')}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Afwijkende ingangsdatum factuur">
            <input type="date" value={form.invoiceStartDate} onChange={set('invoiceStartDate')} className={inputClass} />
          </Field>
          <Field label="Afwijkende einddatum factuur">
            <input type="date" value={form.invoiceEndDate} onChange={set('invoiceEndDate')} className={inputClass} />
          </Field>
          {(form.invoiceStartDate || form.invoiceEndDate) && (
            <div className="col-span-2">
              <Field label="Reden afwijkende factuurdatums" required>
                <input type="text" required value={form.invoiceDateReason} onChange={set('invoiceDateReason')} placeholder="Bijv. huurvrije periode, later opgeleverd" className={inputClass} />
              </Field>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 py-1">
          <input
            id="modal-fixedPrice"
            type="checkbox"
            checked={form.fixedPrice}
            onChange={setCheck('fixedPrice')}
            className="w-4 h-4 accent-blue-600"
          />
          <label htmlFor="modal-fixedPrice" className="text-sm text-gray-700 select-none cursor-pointer">
            Vaste prijs (74Q) — prijs is totale jaarprijs, geen m² berekening
          </label>
        </div>

        {!form.fixedPrice && (
          <>
            <div className="grid grid-cols-3 gap-4">
              <Field label="Oppervlakte (m²)">
                <input type="number" step="0.01" min="0" value={form.m2} onChange={set('m2')} placeholder="0" className={inputClass} />
              </Field>
              <Field label="Prijs per m² (€)">
                <input type="number" step="0.01" min="0" value={form.pricePerM2} onChange={set('pricePerM2')} placeholder="0" className={inputClass} />
              </Field>
              <Field label="Index">
                <input type="number" step="0.0001" min="0" value={form.priceIndex} onChange={set('priceIndex')} placeholder="bv. 1.05" className={inputClass} />
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Field label="Basisprijs/m²">
                <input type="number" step="0.01" min="0" value={form.basePricePerM2} onChange={set('basePricePerM2')} placeholder="0.00" className={inputClass} />
              </Field>
              <Field label="Basisjaar index">
                <input type="number" step="1" min="1900" max="2100" value={form.baseIndexYear} onChange={set('baseIndexYear')} placeholder="2016" className={inputClass} />
              </Field>
              <Field label="Reeks (bijv. CPI)">
                <input type="text" value={form.indexSeries} onChange={set('indexSeries')} placeholder="CPI" className={inputClass} />
              </Field>
            </div>

            {(form.m2 !== '' && form.pricePerM2 !== '') && (() => {
              const m2 = parseFloat(form.m2) || 0
              const ppm2 = parseFloat(form.pricePerM2) || 0
              const idx = parseFloat(form.priceIndex) || null
              const base = m2 * ppm2
              const indexed = idx ? base * idx : null
              return (
                <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-blue-700">Basisprijs (m² × prijs/m²)</span>
                    <span className="font-semibold text-blue-900">
                      {new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(base)}
                    </span>
                  </div>
                  {indexed != null && (
                    <div className="flex justify-between">
                      <span className="text-blue-700">Geïndexeerde prijs (× {form.priceIndex})</span>
                      <span className="font-semibold text-blue-900">
                        {new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(indexed)}
                      </span>
                    </div>
                  )}
                </div>
              )
            })()}
          </>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Field label={form.fixedPrice ? 'Jaarprijs (€)' : 'Waarde (€)'}>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.contractValue}
              onChange={set('contractValue')}
              placeholder="0"
              className={inputClass}
            />
          </Field>
          <Field label="Status">
            <select value={form.status} onChange={set('status')} className={inputClass}>
              <option value="draft">Concept</option>
              <option value="active">Actief</option>
              <option value="expired">Verlopen</option>
            </select>
          </Field>
        </div>

        <div className="border-t border-gray-100 pt-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Boekhoudkundige gegevens</p>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <Field label="Grootboek nieuw">
              <input type="text" value={form.grootboekNieuw} onChange={set('grootboekNieuw')} placeholder="82000" className={inputClass} />
            </Field>
            <Field label="Grootboek oud">
              <input type="text" value={form.grootboekOud} onChange={set('grootboekOud')} placeholder="oud rekeningnummer" className={inputClass} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="BTW code">
              <BtwCodeSelect value={form.btwCode} onChange={set('btwCode')} codes={btwCodes} className={inputClass} />
            </Field>
            <Field label="Referentie factuur">
              <input type="text" value={form.invoiceRef} onChange={set('invoiceRef')} placeholder="Erfpacht #Ke kwartaal #J" className={inputClass} />
            </Field>
          </div>
        </div>

        <Field label="Notities">
          <textarea
            rows={2}
            value={form.notes}
            onChange={set('notes')}
            placeholder="Aanvullende opmerkingen..."
            className={`${inputClass} resize-none`}
          />
        </Field>

        <div className="flex justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Annuleren
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {saving ? 'Opslaan...' : contract ? 'Opslaan' : 'Aanmaken'}
          </button>
        </div>
      </form>
    </div>
  )
}
