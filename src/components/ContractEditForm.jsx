'use client'

import { useState, useMemo, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Save, Map as MapIcon, FileText, X, Check } from 'lucide-react'
import ContractNotes from './ContractNotes'
import ContractHistory from './ContractHistory'
import BtwCodeSelect from './BtwCodeSelect'
import ContractCustomer from './ContractCustomer'
import { VERVOLG_OPTIES, isVerlopen } from '@/lib/gebiedStatus'
import ContractBilling from './ContractBilling'
import { parseKadastrale } from '@/lib/kadastrale'
import Link from 'next/link'
import { formuleControle, geindexeerdePrijs, indexKaart, indexTekst } from '@/lib/indexatie'
import opcentiemen from '@/lib/opcentiemen.json'
import { resterend } from '@/lib/looptijd'
import { VELD_LABELS } from '@/lib/contractVelden'
import { LAATSTE_KEY } from '@/lib/weergave'
import { ROLLEN, STAPPEN, isEinde, ontbrekendeContractVelden } from '@/lib/proces/definitie'

// Velden waarmee de facturatie rekent; zolang die niet zijn opgeslagen, toont de facturatie nog de oude waarden
const FACTUURVELDEN = ['btwCode', 'm2', 'pricePerM2', 'fixedPrice', 'contractValue', 'invoiceFrequency', 'startDate', 'endDate', 'invoiceStartDate', 'invoiceEndDate', 'indexatie', 'basePricePerM2', 'baseIndexYear', 'indexSeries', 'grootboekNieuw', 'invoiceRef', 'contractType', 'status', 'onHold', 'kadastraalInkomen', 'wozWaarde', 'ozbTarief']
const gelijk = (a, b) => {
  const x = String(a ?? '').trim()
  const y = String(b ?? '').trim()
  if (x === y) return true
  return x !== '' && y !== '' && !isNaN(x) && !isNaN(y) && Number(x) === Number(y)
}

const inputClass = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'
const labelClass = 'block text-xs font-medium text-gray-500 mb-1'

function Field({ label, children }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <h3 className="text-sm font-semibold text-gray-800 border-b border-gray-100 pb-2">{title}</h3>
      {children}
    </div>
  )
}

function formatCurrency(v) {
  if (!v) return '—'
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(v)
}

export default function ContractEditForm({ contract, customers, btwCodes = [], indexCijfers = [], returnTo = '/', demo = false, proces = null }) {
  const indexen = useMemo(() => indexKaart(indexCijfers), [indexCijfers])
  const router = useRouter()

  const [form, setForm] = useState({
    contractNumber: contract.contractNumber ?? '',
    contractType: contract.contractType ?? '',
    status: contract.status ?? 'draft',
    debiteurnummer: contract.debiteurnummer ?? '',
    kostenplaats: contract.kostenplaats ?? '',
    invoiceFrequency: contract.invoiceFrequency ?? '',
    manager: contract.manager ?? '',
    kadastrale: contract.kadastrale ?? '',
    description: contract.description ?? '',
    startDate: contract.startDate ?? '',
    endDate: contract.endDate ?? '',
    invoiceStartDate: contract.invoiceStartDate ?? '',
    invoiceEndDate: contract.invoiceEndDate ?? '',
    fixedPrice: contract.fixedPrice ?? false,
    m2: contract.m2 ?? '',
    pricePerM2: contract.pricePerM2 ?? '',
    basePricePerM2: contract.basePricePerM2 ?? '',
    baseIndexYear: contract.baseIndexYear ?? '',
    indexSeries: contract.indexSeries ?? '',
    priceIndex: contract.priceIndex ?? '',
    indexatie: contract.indexatie ?? false,
    contractValue: contract.contractValue ?? '',
    grootboekNieuw: contract.grootboekNieuw ?? '',
    grootboekOud: contract.grootboekOud ?? '',
    btwCode: contract.btwCode ?? '',
    invoiceRef: contract.invoiceRef ?? '',
    notes: contract.notes ?? '',
    kadastraalInkomen: contract.kadastraalInkomen ?? '',
    ovGemeente: contract.ovGemeente ?? '',
    ovProvincie: contract.ovProvincie ?? '',
    ovOpcentiemenGemeente: contract.ovOpcentiemenGemeente ?? '',
    ovOpcentiemenProvincie: contract.ovOpcentiemenProvincie ?? '',
    wozWaarde: contract.wozWaarde ?? '',
    ozbTarief: contract.ozbTarief ?? '',
    vervolgStatus: contract.vervolgStatus ?? '',
    gereserveerdVoor: contract.gereserveerdVoor ?? '',
    onHold: contract.onHold ?? false,
    onHoldReason: contract.onHoldReason ?? '',
    invoiceDateReason: contract.invoiceDateReason ?? '',
  })
  const [nummerBezet, setNummerBezet] = useState(null)

  // Stand van het formulier bij openen of laatste keer opslaan; alles wat daarvan afwijkt is nog niet opgeslagen
  const [basis, setBasis] = useState(form)
  const gewijzigd = Object.keys(form).filter(k => !gelijk(form[k], basis[k])).map(k => VELD_LABELS[k] ?? k)
  const [opgeslagenOm, setOpgeslagenOm] = useState(null)
  const [verlaten, setVerlaten] = useState(null) // doel-URL als je wilt sluiten met niet-opgeslagen wijzigingen

  // Laatst geopende contract onthouden, zodat de contractenlijst het bij terugkomst markeert
  useEffect(() => {
    try { sessionStorage.setItem(LAATSTE_KEY, String(contract.id)) } catch {}
  }, [contract.id])

  // Browser waarschuwt bij sluiten of herladen van het tabblad met niet-opgeslagen wijzigingen
  const heeftWijzigingen = gewijzigd.length > 0
  useEffect(() => {
    if (!heeftWijzigingen) return
    const waarschuw = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', waarschuw)
    return () => window.removeEventListener('beforeunload', waarschuw)
  }, [heeftWijzigingen])

  const ga = doel => (heeftWijzigingen ? setVerlaten(doel) : router.push(doel))

  // Bestaat het nummer al bij een ander contract? Wordt bij opslaan ook op de server gecontroleerd.
  const controleerNummer = async () => {
    const n = form.contractNumber.trim()
    if (!n || n === contract.contractNumber) return setNummerBezet(null)
    const res = await fetch(`/api/contracts/nummer?controleer=${encodeURIComponent(n)}&behalve=${contract.id}`)
    if (res.ok) setNummerBezet((await res.json()).bestaat ? n : null)
  }
  const afwijkendeDatums = Boolean(form.invoiceStartDate || form.invoiceEndDate)
  const datumsGewijzigd = form.invoiceStartDate !== (contract.invoiceStartDate ?? '') || form.invoiceEndDate !== (contract.invoiceEndDate ?? '')
  const looptijd = resterend(form.endDate)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [notesVersion, setNotesVersion] = useState(0)

  const set = f => e => setForm(p => ({ ...p, [f]: e.target.value }))
  const setCheck = f => e => setForm(p => ({ ...p, [f]: e.target.checked }))

  // Customer lookup
  const customerMap = useMemo(() => {
    const m = {}
    for (const c of customers) {
      m[c.debiteurnummer] = c
      if (c.debiteurnummerOud) m[c.debiteurnummerOud] = c
    }
    return m
  }, [customers])

  const matchedCustomer = customerMap[form.debiteurnummer]

  // Live price calculation
  const m2Val = parseFloat(form.m2) || 0
  const ppmVal = parseFloat(form.pricePerM2) || 0
  const idxVal = parseFloat(form.priceIndex) || null
  const basePrice = m2Val && ppmVal ? m2Val * ppmVal : null
  const indexedPrice = basePrice && idxVal ? basePrice * idxVal : null

  const nietOpgeslagen = FACTUURVELDEN.filter(f => !gelijk(form[f], contract[f])).map(f => VELD_LABELS[f] ?? f)

  const handleSubmit = e => {
    e.preventDefault()
    opslaan()
  }

  // Opslaan houdt je in het contract; daarna: optioneel doel-URL (bij "Opslaan en sluiten")
  const opslaan = async ({ daarna = null } = {}) => {
    const bewaard = form
    if (form.onHold && !form.onHoldReason.trim()) return setError('Vul de reden in waarom de facturatie on hold staat')
    if (afwijkendeDatums && datumsGewijzigd && !form.invoiceDateReason.trim()) return setError('Vul de reden in voor de afwijkende factuurdatums')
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
        vervolgStatus: form.vervolgStatus || null,
        gereserveerdVoor: form.vervolgStatus === 'gereserveerd' ? form.gereserveerdVoor || null : null,
        // Zonder gekoppelde klant blijft de huidige naam staan (een leeg debiteurnummer wiste die eerder)
        customerName: matchedCustomer?.name ?? (form.debiteurnummer || contract.customerName),
      }
      const res = await fetch(`/api/contracts/${contract.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const d = await res.json()
        throw new Error(d.error || 'Fout bij opslaan')
      }
      setBasis(bewaard)
      setVerlaten(null)
      if (daarna) return router.push(daarna)
      setOpgeslagenOm(new Date())
      router.refresh()
      setSaving(false)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          type="button"
          onClick={() => ga(returnTo)}
          title={returnTo === '/' ? 'Terug naar contracten' : 'Terug naar de kaart'}
          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900 whitespace-nowrap">Contract bewerken</h1>
          <p className="text-sm text-gray-400">{contract.contractNumber}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => ga(`/kaart?contract=${contract.id}`)}
            title="Dit contract op de kaart bekijken"
            className="inline-flex items-center gap-2 px-3 py-2 whitespace-nowrap text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
          >
            <MapIcon className="w-4 h-4" />
            Toon op kaart
          </button>
          {demo && (
            <button
              type="button"
              onClick={() => document.getElementById('facturatie')?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center gap-2 px-3 py-2 whitespace-nowrap text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
            >
              <FileText className="w-4 h-4" />
              Factureren
            </button>
          )}
          {heeftWijzigingen ? (
            <span className="text-xs text-amber-700 whitespace-nowrap" title={gewijzigd.join(', ')}>
              {gewijzigd.length === 1 ? '1 wijziging' : `${gewijzigd.length} wijzigingen`} niet opgeslagen
            </span>
          ) : opgeslagenOm && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 whitespace-nowrap">
              <Check className="w-3.5 h-3.5" />
              Opgeslagen {opgeslagenOm.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <button
            type="button"
            onClick={() => ga(returnTo)}
            title={returnTo === '/' ? 'Contract sluiten en terug naar de contractenlijst' : 'Contract sluiten en terug naar de kaart'}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <X className="w-4 h-4" />
            Sluiten
          </button>
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      </div>

      {/* Contractaanvraag in het contractproces: welke stap, welke afdeling aan zet, wat nog ontbreekt */}
      {proces && !isEinde(proces.stap) && STAPPEN[proces.stap] && (() => {
        const mist = ['aanvraag', 'ontbrekend'].includes(proces.stap) ? ontbrekendeContractVelden(contract) : []
        return (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <span><strong>{proces.soort === 'vervolg' ? 'Verlengen of beëindigen' : 'Contractaanvraag'}</strong> · stap: {STAPPEN[proces.stap].label} · aan zet: <strong>{ROLLEN[STAPPEN[proces.stap].rol].label}</strong></span>
            {mist.length > 0 && <span className="text-amber-800">Nog nodig voor Legal: {mist.join(', ')}</span>}
            <Link href={`/proces/${proces.id}`} className="ml-auto rounded-md bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700">Naar de taak</Link>
          </div>
        )
      })()}
      {(!proces || isEinde(proces.stap)) && (
        <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-gray-500">
          {proces && <span>{proces.soort === 'vervolg' ? 'Het laatste vervolg (verlengen of beëindigen) is afgerond.' : 'Dit contract is via het contractproces tot stand gekomen.'} <Link href={`/proces/${proces.id}`} className="text-blue-700 underline">Logboek bekijken</Link></span>}
          {contract.status === 'active' && <VervolgStarten contractId={contract.id} />}
        </div>
      )}

      {verlaten && (
        <div className="mb-4 px-4 py-3 bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-lg flex flex-wrap items-center gap-3">
          <span className="mr-auto">
            <strong>Niet opgeslagen:</strong> {gewijzigd.join(', ')}. Wat wil je doen?
          </span>
          <button type="button" onClick={() => opslaan({ daarna: verlaten })} disabled={saving} className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60">
            Opslaan en sluiten
          </button>
          <button type="button" onClick={() => router.push(verlaten)} className="px-3 py-1.5 text-sm text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50">
            Sluiten zonder opslaan
          </button>
          <button type="button" onClick={() => setVerlaten(null)} className="px-3 py-1.5 text-sm text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">
            Blijven
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Identificatie */}
        <Section title="Identificatie">
          <div className="grid grid-cols-3 gap-4">
            <Field label="Entity code">
              <input type="text" value={form.contractNumber} onChange={e => { set('contractNumber')(e); setNummerBezet(null) }} onBlur={controleerNummer} className={`${inputClass} ${nummerBezet ? 'border-red-400' : ''}`} />
              {nummerBezet && <p className="mt-1 text-xs text-red-700">{nummerBezet} bestaat al bij een ander contract</p>}
            </Field>
            <Field label="Type contract">
              <input type="text" value={form.contractType} onChange={set('contractType')} placeholder="Erfpacht, Huur…" className={inputClass} />
            </Field>
            <Field label="Status">
              <select value={form.status} onChange={set('status')} className={inputClass}>
                <option value="draft">Concept</option>
                <option value="active">Actief</option>
                <option value="expired">Verlopen</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4 items-start">
            <label className="flex items-center gap-2 text-sm text-gray-700 pt-1">
              <input type="checkbox" checked={form.onHold} onChange={setCheck('onHold')} />
              Facturatie on hold
            </label>
            {form.onHold && (
              <div className="col-span-2">
                <Field label="Reden (verplicht)">
                  <input type="text" value={form.onHoldReason} onChange={set('onHoldReason')} placeholder="Bijv. geschil over de oppervlakte, faillissement" className={inputClass} />
                </Field>
                <p className="mt-1 text-xs text-amber-700">De factuurrun slaat dit contract over zolang het on hold staat.</p>
              </div>
            )}
          </div>
          {isVerlopen(form) && (
            <div className="grid grid-cols-3 gap-4 items-start">
              <Field label="Gebied na afloop (kleur op de kaart)">
                <select
                  value={form.vervolgStatus === 'gereserveerd' ? 'gereserveerd' : 'beschikbaar'}
                  onChange={set('vervolgStatus')}
                  className={inputClass}
                >
                  {Object.entries(VERVOLG_OPTIES).map(([key, o]) => (
                    <option key={key} value={key}>{o.label} ({key === 'gereserveerd' ? 'rood' : 'oranje'}): {o.uitleg.toLowerCase()}</option>
                  ))}
                </select>
              </Field>
              {form.vervolgStatus === 'gereserveerd' && (
                <div className="col-span-2">
                  <Field label="Gereserveerd voor">
                    <input type="text" value={form.gereserveerdVoor} onChange={set('gereserveerdVoor')} placeholder="Partij, kenmerk of toelichting" className={inputClass} />
                  </Field>
                </div>
              )}
              {form.status === 'active' && (
                <p className="col-span-3 text-xs text-amber-700">
                  De einddatum is voorbij maar de status staat nog op Actief; op de kaart telt dit contract als verlopen.
                </p>
              )}
            </div>
          )}
        </Section>

        {/* Klant */}
        <Section title="Klant">
          {/* Klant wijzigen gaat direct (met reden en notitie), los van Opslaan */}
          <ContractCustomer
            contract={contract}
            debiteurnummer={form.debiteurnummer}
            customers={customers}
            onChanged={nieuw => {
              setForm(p => ({ ...p, debiteurnummer: nieuw.debiteurnummer }))
              setNotesVersion(v => v + 1)
            }}
          />
          <div className="grid grid-cols-3 gap-4">
            <Field label="Kostenplaats">
              <input type="text" value={form.kostenplaats} onChange={set('kostenplaats')} className={inputClass} />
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
            <Field label="Manager">
              <input type="text" value={form.manager} onChange={set('manager')} className={inputClass} />
            </Field>
          </div>
        </Section>

        {/* Locatie */}
        <Section title="Locatie">
          <Field label="Kadastrale notatie">
            <input type="text" value={form.kadastrale} onChange={set('kadastrale')} className={`${inputClass} max-w-sm`} />
          </Field>
          <Field label="Omschrijving">
            <textarea rows={2} value={form.description} onChange={set('description')} className={`${inputClass} resize-none`} />
          </Field>
        </Section>

        {/* Datums */}
        <Section title="Datums">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Startdatum contract">
              <input type="date" value={form.startDate} onChange={set('startDate')} className={inputClass} />
            </Field>
            <Field label="Einddatum contract">
              <input type="date" value={form.endDate} onChange={set('endDate')} className={inputClass} />
              {looptijd && (
                <p className={`mt-1 text-xs ${looptijd.verlopen ? 'text-gray-500' : looptijd.maanden < 6 ? 'text-amber-700' : 'text-gray-500'}`}>
                  Resterende looptijd: {looptijd.tekst}
                </p>
              )}
            </Field>
            <Field label="Afwijkende ingangsdatum factuur">
              <input type="date" value={form.invoiceStartDate} onChange={set('invoiceStartDate')} className={inputClass} />
            </Field>
            <Field label="Afwijkende einddatum factuur">
              <input type="date" value={form.invoiceEndDate} onChange={set('invoiceEndDate')} className={inputClass} />
            </Field>
            {afwijkendeDatums && (
              <div className="col-span-2">
                <Field label={`Reden afwijkende factuurdatums${datumsGewijzigd ? ' (verplicht)' : ''}`}>
                  <input type="text" value={form.invoiceDateReason} onChange={set('invoiceDateReason')} placeholder="Bijv. huurvrije periode, later opgeleverd" className={inputClass} />
                </Field>
              </div>
            )}
          </div>
        </Section>

        {/* Boekhoudkundige gegevens */}
        <Section title="Boekhoudkundige gegevens">
          <div className="grid grid-cols-2 gap-4">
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
        </Section>

        {/* Financieel */}
        <Section title="Financieel">
          <div className="flex items-center gap-2 pb-1">
            <input
              id="fixedPrice"
              type="checkbox"
              checked={form.fixedPrice}
              onChange={setCheck('fixedPrice')}
              className="w-4 h-4 accent-blue-600"
            />
            <label htmlFor="fixedPrice" className="text-sm text-gray-700 select-none cursor-pointer">
              Vaste prijs (74Q) — prijs in 77PRIJS is totale jaarprijs, geen m² berekening
            </label>
          </div>

          {!form.fixedPrice && (
            <div className="grid grid-cols-3 gap-4">
              <Field label="Oppervlakte (m²)">
                <input type="number" step="0.01" min="0" value={form.m2} onChange={set('m2')} className={inputClass} />
              </Field>
              <Field label="Jaarprijs per m² (€)">
                <input type="number" step="0.0001" min="0" value={form.pricePerM2} onChange={set('pricePerM2')} className={inputClass} />
              </Field>
              <Field label="Index factor">
                <input type="number" step="0.0001" min="0" value={form.priceIndex} onChange={set('priceIndex')} placeholder="bv. 1.05" className={inputClass} />
              </Field>
              <Field label="Basisprijs/m² (€)">
                <input type="number" step="0.0001" min="0" value={form.basePricePerM2} onChange={set('basePricePerM2')} className={inputClass} />
              </Field>
              <Field label="Basisjaar index">
                <input type="number" step="1" min="1900" max="2100" value={form.baseIndexYear} onChange={set('baseIndexYear')} placeholder="2016" className={inputClass} />
              </Field>
              <Field label="Reeks (bijv. CPI)">
                <input type="text" value={form.indexSeries} onChange={set('indexSeries')} placeholder="CPI" className={inputClass} />
              </Field>
            </div>
          )}

          {!form.fixedPrice && basePrice != null && (
            <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-blue-700">Basisprijs (m² × prijs/m²)</span>
                <span className="font-semibold text-blue-900">{formatCurrency(basePrice)}</span>
              </div>
              {indexedPrice && (
                <div className="flex justify-between">
                  <span className="text-blue-700">Geïndexeerde prijs (× {form.priceIndex})</span>
                  <span className="font-semibold text-blue-900">{formatCurrency(indexedPrice)}</span>
                </div>
              )}
            </div>
          )}

          {!form.fixedPrice && <IndexatieClausule form={form} setForm={setForm} indexen={indexen} formatCurrency={formatCurrency} />}

          <Field label={form.fixedPrice ? 'Jaarprijs (€)' : 'Contractwaarde (€) — handmatig overschrijven'}>
            <input type="number" step="0.01" min="0" value={form.contractValue} onChange={set('contractValue')} className={`${inputClass} max-w-xs`} />
          </Field>
        </Section>

        {/* Belastinggrondslag: voor de controle van ontvangen aanslagen (demo) */}
        {demo && (
          parseKadastrale(form.kadastrale).some(p => p.land === 'BE') || form.kadastraalInkomen !== '' ? (
            <Section title="Grondslag onroerende voorheffing (België)">
              <div className="grid grid-cols-3 gap-4">
                <Field label="Kadastraal inkomen, niet geïndexeerd (€)">
                  <input type="number" step="1" min="0" value={form.kadastraalInkomen} onChange={set('kadastraalInkomen')} className={inputClass} />
                </Field>
                <Field label="Gemeente">
                  <select
                    value={form.ovGemeente}
                    onChange={e => {
                      const g = opcentiemen.gemeenten.find(x => x.naam === e.target.value)
                      setForm(p => ({ ...p, ovGemeente: e.target.value, ovOpcentiemenGemeente: g?.opcentiemen ?? p.ovOpcentiemenGemeente }))
                    }}
                    className={inputClass}
                  >
                    <option value="">Kies…</option>
                    {opcentiemen.gemeenten.map(g => <option key={g.naam}>{g.naam}</option>)}
                  </select>
                </Field>
                <Field label="Provincie">
                  <select
                    value={form.ovProvincie}
                    onChange={e => setForm(p => ({ ...p, ovProvincie: e.target.value, ovOpcentiemenProvincie: opcentiemen.provincies[e.target.value] ?? p.ovOpcentiemenProvincie }))}
                    className={inputClass}
                  >
                    <option value="">Kies…</option>
                    {Object.keys(opcentiemen.provincies).map(p => <option key={p}>{p}</option>)}
                  </select>
                </Field>
                <div />
                <Field label="Opcentiemen gemeente">
                  <input type="number" step="0.01" min="0" value={form.ovOpcentiemenGemeente} onChange={set('ovOpcentiemenGemeente')} className={inputClass} />
                </Field>
                <Field label="Opcentiemen provincie">
                  <input type="number" step="0.01" min="0" value={form.ovOpcentiemenProvincie} onChange={set('ovOpcentiemenProvincie')} className={inputClass} />
                </Field>
              </div>
            </Section>
          ) : (
            <Section title="Grondslag OZB (Nederland)">
              <div className="grid grid-cols-3 gap-4">
                <Field label="WOZ-waarde (€)">
                  <input type="number" step="1000" min="0" value={form.wozWaarde} onChange={set('wozWaarde')} className={inputClass} />
                </Field>
                <Field label="OZB-tarief (% van de WOZ-waarde)">
                  <input type="number" step="0.0001" min="0" value={form.ozbTarief} onChange={set('ozbTarief')} className={inputClass} />
                </Field>
              </div>
            </Section>
          )
        )}

        {/* Notities */}
        <Section title="Notities">
          <p className="text-xs text-gray-400 -mt-2">Een notitie wordt direct opgeslagen, met datum, tijd en je inlognaam.</p>
          <ContractNotes key={notesVersion} contractId={contract.id} />
          {contract.notes && (
            <Field label="Eerdere notitie (zonder datum)">
              <textarea rows={3} value={form.notes} onChange={set('notes')} className={`${inputClass} resize-none`} />
            </Field>
          )}
        </Section>

        {/* Wijzigingshistorie per veld; ververst na een klantwijziging */}
        <ContractHistory key={`h${notesVersion}`} contractId={contract.id} />
      </form>

      {demo && (
        <div className="mt-8">
          <ContractBilling contract={contract} btwCodes={btwCodes} indexen={indexen} nietOpgeslagen={nietOpgeslagen} onOpslaan={() => opslaan()} opslaanBezig={saving} opslaanFout={error} />
        </div>
      )}
    </div>
  )
}

// Indexeringsclausule: aan/uit en wat de formule voor dit en volgend jaar oplevert
function IndexatieClausule({ form, setForm, indexen, formatCurrency }) {
  const jaar = new Date().getFullYear()
  const c = { ...form, fixedPrice: false }
  const controle = formuleControle(c, indexen, jaar)
  const jaren = [jaar, jaar + 1].map((j) => ({ j, g: geindexeerdePrijs(c, j, indexen, { ookZonderVinkje: true }) }))
  const kan = ['sluit-aan', 'wijkt-af'].includes(controle.state)
  return (
    <div className="rounded-lg border border-gray-200 px-4 py-3 text-sm space-y-2">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={Boolean(form.indexatie)}
          disabled={!kan && !form.indexatie}
          onChange={(e) => setForm((f) => ({ ...f, indexatie: e.target.checked }))}
          className="w-4 h-4 accent-blue-600"
        />
        <span className="font-medium text-gray-800">Jaarlijks indexeren volgens de reeks</span>
        <Link href="/indexatie" className="ml-auto text-xs text-blue-600 hover:underline">Indexcijfers</Link>
      </label>
      <p className="text-xs text-gray-500">
        Prijs per m² in jaar J = basisprijs × {form.indexSeries || 'reeks'}(J − 1) / {form.indexSeries || 'reeks'} {form.baseIndexYear || 'basisjaar'}.
        {form.indexatie ? ' Facturen gebruiken deze prijs, niet de vaste prijs per m² hierboven.' : ' Uit: facturen gebruiken de prijs per m² hierboven.'}
      </p>
      {controle.reden && !controle.berekend && <p className="text-xs text-amber-700">{controle.reden}.</p>}
      {jaren.some(({ g }) => g && !g.error) && (
        <ul className="text-xs text-gray-600 space-y-0.5">
          {jaren.map(({ j, g }) => (
            <li key={j} className="flex justify-between gap-4">
              <span>{j}: {g?.error ? g.error : indexTekst(g)}</span>
              {g && !g.error && <span className="tabular-nums font-medium text-gray-800">{formatCurrency(g.prijsPerM2)} per m²</span>}
            </li>
          ))}
        </ul>
      )}
      {controle.state === 'wijkt-af' && (
        <p className="text-xs text-amber-700">
          De formule geeft voor {jaar} {formatCurrency(controle.berekend.prijsPerM2)} per m², op het contract staat {formatCurrency(controle.huidig)}. Controleer basisprijs en basisjaar.
        </p>
      )}
    </div>
  )
}

// Vervolgproces starten vanaf het contract (PROC-12): Commercie besluit, Legal legt vast, Finance verwerkt
function VervolgStarten({ contractId }) {
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState(null)
  const start = async () => {
    setBezig(true)
    setFout(null)
    const res = await fetch('/api/proces/vervolg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contractId }) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setBezig(false); return setFout(d.error || 'Starten mislukt') }
    window.location.href = `/proces/${d.id}`
  }
  return (
    <span className="ml-auto inline-flex items-center gap-2">
      {fout && <span className="text-red-600">{fout}</span>}
      <button type="button" onClick={start} disabled={bezig} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-60">Verlengen of beëindigen starten</button>
    </span>
  )
}
