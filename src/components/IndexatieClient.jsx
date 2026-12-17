'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { CloudDownload, Calculator, FilePlus2, Send, RefreshCw, ChevronRight, ChevronDown, Info, Loader2 } from 'lucide-react'
import { CORRECTIE_REDENEN, INDEX_REEKSEN, INDEX_STATUS, PEILJAAR_VERSCHIL, fmtIndex } from '@/lib/indexatie'
import { eur, fmtDateTime } from '@/components/InvoiceStatus'

const inputClass = 'px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const btn = 'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg disabled:opacity-50'
const HUIDIG_JAAR = new Date().getFullYear()

const CONTROLE = {
  'sluit-aan': { label: 'Formule sluit aan', className: 'bg-green-50 text-green-700' },
  'wijkt-af': { label: 'Wijkt af', className: 'bg-amber-50 text-amber-800' },
  'geen-cijfers': { label: 'Geen indexcijfers', className: 'bg-gray-100 text-gray-600' },
  onvolledig: { label: 'Clausule onvolledig', className: 'bg-gray-100 text-gray-600' },
  vast: { label: 'Vaste prijs', className: 'bg-gray-100 text-gray-600' },
}

function Badge({ cfg, children }) {
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${cfg?.className ?? 'bg-gray-100 text-gray-700'}`}>{children ?? cfg?.label}</span>
}

function Section({ nr, title, sub, actions, children }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="w-7 h-7 shrink-0 rounded-full bg-blue-600 text-white text-sm font-semibold flex items-center justify-center">{nr}</span>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {sub && <p className="text-sm text-gray-500">{sub}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

async function call(url, method = 'GET', body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const json = res.status === 204 ? {} : await res.json()
  if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`)
  return json
}

// ---- 1. Indexcijfers ---------------------------------------------------------------------------------------

function Indexcijfers({ cijfers, busy, run, setMelding }) {
  const reeksen = [...new Set([...Object.keys(INDEX_REEKSEN), ...cijfers.map((c) => c.reeks)])]
  const [reeks, setReeks] = useState('CPI')
  const [alles, setAlles] = useState(false)
  const [form, setForm] = useState({ jaar: HUIDIG_JAAR, waarde: '', status: 'definitief' })
  const rows = cijfers.filter((c) => c.reeks === reeks)
  const shown = alles ? rows : rows.slice(0, 8)
  const voorlopig = cijfers.filter((c) => c.status === 'voorlopig')

  const ophalen = () => run(async () => {
    const r = await call('/api/indexatie/cbs', 'POST')
    setMelding(`CBS: ${r.nieuw} nieuw, ${r.bijgewerkt} bijgewerkt, ${r.ongewijzigd} ongewijzigd${r.handmatig ? `, ${r.handmatig} handmatig vastgelegd cijfer niet overschreven` : ''}. Laatste maand: ${r.laatsteMaand ?? '—'}.`)
  })
  const vastleggen = (e) => {
    e.preventDefault()
    run(async () => {
      await call('/api/indexatie/cijfers', 'POST', { reeks, ...form })
      setMelding(`${reeks} ${form.jaar} vastgelegd op ${fmtIndex(form.waarde)} (${form.status}).`)
      setForm((f) => ({ ...f, waarde: '' }))
    })
  }

  return (
    <Section
      nr={1}
      title="Indexcijfers"
      sub="Jaargemiddelden per reeks. Zolang het CBS het jaarcijfer niet heeft gepubliceerd, rekent het portaal met een voorlopig cijfer."
      actions={
        <button onClick={ophalen} disabled={busy} className={`${btn} text-white bg-blue-600 hover:bg-blue-700`}>
          <CloudDownload className="w-4 h-4" /> CPI ophalen bij CBS
        </button>
      }
    >
      {voorlopig.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
          Voorlopig: {voorlopig.map((v) => `${v.reeks} ${v.jaar} (${fmtIndex(v.waarde)})`).join(', ')}. Facturen met deze cijfers worden herberekend zodra het definitieve cijfer er is.
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {reeksen.map((r) => (
          <button key={r} onClick={() => setReeks(r)} className={`px-3 py-1.5 text-sm rounded-md ${r === reeks ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100'}`}>
            {r} <span className="text-xs text-gray-400">{cijfers.filter((c) => c.reeks === r).length}</span>
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-[1fr_280px] gap-5 items-start">
        <div>
          {rows.length === 0 ? (
            <p className="text-sm text-gray-400 py-4">
              Nog geen cijfers voor {reeks}. {INDEX_REEKSEN[reeks]?.cbs ? 'Haal ze op bij het CBS.' : 'Leg ze handmatig vast.'}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-200">
                  <th className="py-1.5 text-left font-medium">Jaar</th>
                  <th className="py-1.5 text-right font-medium">Index</th>
                  <th className="py-1.5 pl-4 text-left font-medium">Status</th>
                  <th className="py-1.5 text-left font-medium">Bron</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-b border-gray-100">
                    <td className="py-1.5 font-medium text-gray-800">{c.jaar}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {fmtIndex(c.waarde)}
                      {c.vorigeWaarde != null && <span className="block text-[11px] text-gray-400">was {fmtIndex(c.vorigeWaarde)} ({c.vorigeStatus})</span>}
                    </td>
                    <td className="py-1.5 pl-4"><Badge cfg={INDEX_STATUS[c.status]} /></td>
                    <td className="py-1.5 text-xs text-gray-500">
                      {c.bron}
                      <span className="block text-[11px] text-gray-400">{fmtDateTime(c.bijgewerktOp)}{c.bijgewerktDoor && ` · ${c.bijgewerktDoor}`}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {rows.length > 8 && (
            <button onClick={() => setAlles((a) => !a)} className="mt-2 text-xs text-blue-600 hover:underline">{alles ? 'Minder tonen' : `Alle ${rows.length} jaren tonen`}</button>
          )}
        </div>
        <form onSubmit={vastleggen} className="space-y-2 p-3 rounded-lg bg-gray-50 border border-gray-200">
          <p className="text-xs font-medium text-gray-600">Handmatig vastleggen ({reeks})</p>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={form.jaar} onChange={(e) => setForm((f) => ({ ...f, jaar: e.target.value }))} className={inputClass} aria-label="Jaar" />
            <input type="number" step="0.01" min="0" value={form.waarde} onChange={(e) => setForm((f) => ({ ...f, waarde: e.target.value }))} placeholder="Index" className={inputClass} aria-label="Index" />
          </div>
          <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={`${inputClass} w-full`}>
            <option value="definitief">Definitief</option>
            <option value="voorlopig">Voorlopig</option>
          </select>
          <button disabled={busy || !form.waarde} className={`${btn} w-full justify-center text-blue-700 bg-white border border-blue-200 hover:bg-blue-50`}>Vastleggen</button>
          <p className="text-[11px] text-gray-500">
            Voor reeksen zonder koppeling (PPI, PPIB), of om de publicatie van een definitief cijfer na te bootsen in de demo.
            Een handmatig cijfer wordt alleen overschreven door een definitief CBS-cijfer.
          </p>
        </form>
      </div>
    </Section>
  )
}

// ---- 2. Contracten -----------------------------------------------------------------------------------------

function Contracten({ overzicht, busy, run, setMelding }) {
  const [filter, setFilter] = useState('sluit-aan')
  const [zoek, setZoek] = useState('')
  const rows = overzicht?.rows ?? []
  const tel = rows.reduce((a, r) => ((a[r.controle.state] = (a[r.controle.state] ?? 0) + 1), a), {})
  const aan = rows.filter((r) => r.indexatie).length
  const kandidaten = rows.filter((r) => r.controle.state === 'sluit-aan' && !r.indexatie)
  const shown = rows
    .filter((r) => (filter === 'aan' ? r.indexatie : r.controle.state === filter))
    .filter((r) => !zoek || `${r.contractNumber} ${r.customerName}`.toLowerCase().includes(zoek.toLowerCase()))

  const zet = (ids, waarde) => run(async () => {
    const r = await call('/api/indexatie/contracten', 'POST', { ids, aan: waarde, prijsjaar: overzicht.prijsjaar })
    setMelding(`Indexatie ${waarde ? 'aangezet' : 'uitgezet'} voor ${r.gewijzigd} contract${r.gewijzigd === 1 ? '' : 'en'} (vastgelegd als notitie bij elk contract).`)
  })

  const chips = [['aan', `Indexatie aan`, aan], ...Object.entries(CONTROLE).map(([k, v]) => [k, v.label, tel[k] ?? 0])]

  return (
    <Section
      nr={2}
      title="Indexeringsclausule per contract"
      sub={`Controle: geeft de formule voor ${overzicht?.prijsjaar ?? HUIDIG_JAAR} dezelfde prijs per m² als nu op het contract staat (marge 0,5%)? Alleen dan is indexatie veilig aan te zetten.`}
      actions={
        kandidaten.length > 0 && (
          <button onClick={() => zet(kandidaten.map((r) => r.id), true)} disabled={busy} className={`${btn} text-white bg-blue-600 hover:bg-blue-700`}>
            <Calculator className="w-4 h-4" /> Indexatie aanzetten voor {kandidaten.length} contracten
          </button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {chips.map(([k, label, n]) => (
          <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 text-xs rounded-full border ${filter === k ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            {label} <span className="font-semibold">{n}</span>
          </button>
        ))}
        <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek contract of klant" className={`${inputClass} ml-auto w-56`} />
      </div>
      <div className="max-h-[420px] overflow-auto border border-gray-100 rounded-lg">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-white">
            <tr className="text-xs text-gray-500 border-b border-gray-200">
              <th className="py-1.5 px-2 text-left font-medium">Contract</th>
              <th className="py-1.5 px-2 text-left font-medium">Clausule</th>
              <th className="py-1.5 px-2 text-right font-medium">Huidige prijs/m²</th>
              <th className="py-1.5 px-2 text-right font-medium">Volgens formule</th>
              <th className="py-1.5 px-2 text-left font-medium">Controle</th>
              <th className="py-1.5 px-2 text-right font-medium">Indexatie</th>
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, 300).map((r) => (
              <tr key={r.id} className="border-b border-gray-100">
                <td className="py-1.5 px-2">
                  <Link href={`/contracts/${r.id}`} className="font-medium text-blue-700 hover:underline">{r.contractNumber}</Link>
                  <span className="block text-xs text-gray-500 truncate max-w-[220px]">{r.customerName}</span>
                </td>
                <td className="py-1.5 px-2 text-xs text-gray-600">
                  {r.indexSeries && r.basePricePerM2 != null ? `€ ${r.basePricePerM2} × ${r.indexSeries}(J−${PEILJAAR_VERSCHIL}) / ${r.indexSeries} ${r.baseIndexYear ?? '?'}` : '—'}
                </td>
                <td className="py-1.5 px-2 text-right tabular-nums">{r.pricePerM2 != null ? eur(r.pricePerM2) : '—'}</td>
                <td className="py-1.5 px-2 text-right tabular-nums">
                  {r.controle.berekend != null ? eur(r.controle.berekend) : '—'}
                  {r.controle.afwijking != null && Math.abs(r.controle.afwijking) >= 0.005 && (
                    <span className="block text-[11px] text-amber-700">{(r.controle.afwijking * 100).toLocaleString('nl-NL', { maximumFractionDigits: 1 })}%</span>
                  )}
                </td>
                <td className="py-1.5 px-2"><Badge cfg={CONTROLE[r.controle.state]} />{r.controle.reden && <span className="block text-[11px] text-gray-400">{r.controle.reden}</span>}</td>
                <td className="py-1.5 px-2 text-right">
                  {r.indexatie ? (
                    <button onClick={() => zet([r.id], false)} disabled={busy} className="text-xs text-gray-500 hover:text-red-600">Aan · uitzetten</button>
                  ) : ['sluit-aan', 'wijkt-af'].includes(r.controle.state) ? (
                    <button onClick={() => zet([r.id], true)} disabled={busy} className="text-xs text-blue-600 hover:underline">Aanzetten</button>
                  ) : (
                    <span className="text-xs text-gray-300">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="text-sm text-gray-400 p-4">Geen contracten in deze selectie.</p>}
        {shown.length > 300 && <p className="text-xs text-gray-400 p-2">De eerste 300 van {shown.length} getoond; zoek om te verfijnen.</p>}
      </div>
    </Section>
  )
}

// ---- 3. Herberekening --------------------------------------------------------------------------------------

function Herberekening({ data, busy, run, setMelding, reload }) {
  const [open, setOpen] = useState({})
  const [gekozen, setGekozen] = useState(null)
  const [gemaakt, setGemaakt] = useState([])
  const voorstellen = data?.voorstellen ?? []
  const keys = gekozen ?? voorstellen.map((v) => v.key)
  const sel = voorstellen.filter((v) => keys.includes(v.key))
  const som = (lijst, f) => lijst.filter(f).reduce((s, v) => s + v.verschil, 0)

  const maken = () => run(async () => {
    const r = await call('/api/indexatie/herberekening', 'POST', { action: 'correcties', keys })
    setGemaakt(r.ids)
    setGekozen(null)
    setMelding(`${r.gemaakt} correctiefactu${r.gemaakt === 1 ? 'ur' : 'ren'} als concept aangemaakt.`)
  })
  const versturen = () => run(async () => {
    for (const id of gemaakt) await call(`/api/invoices/${id}`, 'PATCH', { action: 'send' })
    setMelding(`${gemaakt.length} correctiefactu${gemaakt.length === 1 ? 'ur' : 'ren'} verstuurd naar Unit4. Unit4 boekt ze als losse factuur of creditnota; het rekent zelf niets.`)
    setGemaakt([])
  })
  const bijwerken = () => run(async () => {
    const r = await call('/api/indexatie/herberekening', 'POST', { action: 'concepten' })
    setMelding(`${r.bijgewerkt} concept${r.bijgewerkt === 1 ? '' : 'en'} opnieuw berekend.`)
  })

  return (
    <Section
      nr={3}
      title="Herberekening van gefactureerde perioden"
      sub="Vergelijkt elke factuur die al naar Unit4 is gegaan (plus eerdere correcties) met wat die nu zou zijn, met de huidige indexcijfers en contractgegevens. Het verschil wordt een nabetaling of creditnota."
      actions={
        <button onClick={() => run(reload)} disabled={busy} className={`${btn} text-gray-700 bg-white border border-gray-300 hover:bg-gray-50`}>
          <RefreshCw className="w-4 h-4" /> Opnieuw berekenen
        </button>
      }
    >
      {!data ? (
        <p className="text-sm text-gray-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Berekenen…</p>
      ) : (
        <>
          <div className="grid sm:grid-cols-4 gap-3">
            {[
              ['Gecontroleerde facturen', data.gecontroleerd],
              ['Correctievoorstellen', voorstellen.length],
              ['Nabetalingen', eur(som(voorstellen, (v) => v.verschil > 0))],
              ['Creditnota’s', eur(som(voorstellen, (v) => v.verschil < 0))],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="text-lg font-semibold text-gray-900 tabular-nums">{value}</p>
              </div>
            ))}
          </div>

          {data.concepten.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
              <Info className="w-4 h-4 text-blue-600" />
              <span className="flex-1 text-blue-900">
                {data.concepten.length} conceptfactu{data.concepten.length === 1 ? 'ur is' : 'ren zijn'} nog niet verstuurd en gebruiken oude cijfers
                ({data.concepten.slice(0, 4).map((c) => `${c.contractNumber} ${c.invoice.periodLabel}`).join(', ')}{data.concepten.length > 4 && ', …'}).
                Die worden bijgewerkt, niet gecorrigeerd.
              </span>
              <button onClick={bijwerken} disabled={busy} className={`${btn} text-blue-700 bg-white border border-blue-200 hover:bg-blue-100`}>Concepten bijwerken</button>
            </div>
          )}

          {gemaakt.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm bg-green-50 border border-green-100 rounded-lg px-3 py-2">
              <span className="flex-1 text-green-900">
                {gemaakt.length} correctiefactu{gemaakt.length === 1 ? 'ur staat' : 'ren staan'} klaar als concept:{' '}
                {gemaakt.slice(0, 6).map((id, n) => (
                  <span key={id}>{n > 0 && ', '}<Link href={`/facturen/${id}`} className="underline">CP001-{id}</Link></span>
                ))}
                {gemaakt.length > 6 && ' …'}
              </span>
              <button onClick={versturen} disabled={busy} className={`${btn} text-white bg-green-600 hover:bg-green-700`}><Send className="w-4 h-4" /> Versturen naar Unit4</button>
            </div>
          )}

          {data.vastePrijs > 0 && (
            <p className="text-xs text-gray-500">
              {data.vastePrijs} factu{data.vastePrijs === 1 ? 'ur is' : 'ren zijn'} gemaakt tegen de contractprijs, voordat de indexatie aanstond. Die blijven zoals ze zijn en worden niet herberekend.
            </p>
          )}

          {voorstellen.length === 0 ? (
            <p className="text-sm text-gray-500 py-2">
              Geen verschillen: alles wat naar Unit4 is gegaan, klopt met de huidige cijfers.
              {data.gecontroleerd === 0 && data.vastePrijs === 0 && <> Er zijn nog geen contractfacturen; maak ze in de <Link href="/facturatie" className="text-blue-600 hover:underline">factuurrun</Link>.</>}
            </p>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-500 border-b border-gray-200">
                    <th className="py-1.5 w-8">
                      <input type="checkbox" checked={sel.length === voorstellen.length} onChange={(e) => setGekozen(e.target.checked ? null : [])} />
                    </th>
                    <th className="py-1.5 text-left font-medium">Contract</th>
                    <th className="py-1.5 text-left font-medium">Jaar</th>
                    <th className="py-1.5 text-left font-medium">Reden</th>
                    <th className="py-1.5 text-right font-medium">Gefactureerd</th>
                    <th className="py-1.5 text-right font-medium">Opnieuw berekend</th>
                    <th className="py-1.5 text-right font-medium">Verschil excl. BTW</th>
                  </tr>
                </thead>
                <tbody>
                  {voorstellen.map((v) => (
                    <Fragment key={v.key}>
                      <tr className="border-b border-gray-100">
                        <td className="py-2">
                          <input
                            type="checkbox"
                            checked={keys.includes(v.key)}
                            onChange={(e) => setGekozen(e.target.checked ? [...keys, v.key] : keys.filter((k) => k !== v.key))}
                          />
                        </td>
                        <td className="py-2">
                          <button onClick={() => setOpen((o) => ({ ...o, [v.key]: !o[v.key] }))} className="inline-flex items-center gap-1 font-medium text-gray-900">
                            {open[v.key] ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                            {v.contractNumber}
                          </button>
                          <span className="block pl-5 text-xs text-gray-500">{v.customerName}</span>
                        </td>
                        <td className="py-2">{v.jaar}</td>
                        <td className="py-2 text-xs">{CORRECTIE_REDENEN[v.reden]}</td>
                        <td className="py-2 text-right tabular-nums">{eur(v.gefactureerd)}</td>
                        <td className="py-2 text-right tabular-nums">{eur(v.nieuw)}</td>
                        <td className={`py-2 text-right tabular-nums font-semibold ${v.verschil > 0 ? 'text-green-700' : 'text-red-700'}`}>
                          {v.verschil > 0 && '+'}{eur(v.verschil)}
                          <span className="block text-[11px] font-normal text-gray-500">{v.soort === 'nabetaling' ? 'nabetaling' : 'creditnota'}</span>
                        </td>
                      </tr>
                      {open[v.key] && v.regels.map((r) => (
                        <tr key={`${v.key}-${r.invoice.id}`} className="bg-gray-50 text-xs text-gray-600 border-b border-gray-100">
                          <td />
                          <td className="py-1.5 pl-5" colSpan={3}>
                            <Link href={`/facturen/${r.invoice.id}`} className="text-blue-700 hover:underline">{r.invoice.unit4Number ?? `CP001-${r.invoice.id}`}</Link> · {r.invoice.periodLabel}
                            {r.oud?.index && r.grondslag?.index && (
                              <span className="block">
                                {r.grondslag.index.reeks} {r.grondslag.index.peiljaar}: {fmtIndex(r.oud.index.waarde)} ({r.oud.index.status}) → {fmtIndex(r.grondslag.index.waarde)} ({r.grondslag.index.status})
                                {' · '}prijs/m² {eur(r.oud.prijsPerM2)} → {eur(r.grondslag.prijsPerM2)}
                              </span>
                            )}
                            {r.reden === 'oppervlaktecorrectie' && r.oud && <span className="block">{r.oud.m2} m² → {r.grondslag.m2} m²</span>}
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{eur(r.gefactureerd)}</td>
                          <td className="py-1.5 text-right tabular-nums">{eur(r.nieuw)}</td>
                          <td className="py-1.5 text-right tabular-nums">{eur(r.verschil)}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center justify-end gap-3">
                <span className="text-xs text-gray-500">Per contract en jaar één factuur, met een regel per gecorrigeerde periode en een verwijzing naar de oorspronkelijke factuur.</span>
                <button onClick={maken} disabled={busy || sel.length === 0} className={`${btn} text-white bg-blue-600 hover:bg-blue-700`}>
                  <FilePlus2 className="w-4 h-4" /> Correctiefacturen maken ({sel.length})
                </button>
              </div>
            </>
          )}

          {data.overgeslagen.length > 0 && (
            <details className="text-xs text-gray-500">
              <summary className="cursor-pointer">{data.overgeslagen.length} facturen konden niet herberekend worden</summary>
              <ul className="mt-1 space-y-0.5">
                {data.overgeslagen.slice(0, 50).map((o) => <li key={o.id}>{o.contractNumber} {o.periodLabel}: {o.reden}</li>)}
              </ul>
            </details>
          )}
        </>
      )}
    </Section>
  )
}

// ---- Pagina ------------------------------------------------------------------------------------------------

export default function IndexatieClient({ demo }) {
  const [cijfers, setCijfers] = useState([])
  const [overzicht, setOverzicht] = useState(null)
  const [herberekening, setHerberekening] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [melding, setMelding] = useState(null)

  const load = useCallback(async () => {
    const [c, o, h] = await Promise.all([
      call('/api/indexatie/cijfers'),
      call(`/api/indexatie/contracten?prijsjaar=${HUIDIG_JAAR}`),
      demo ? call('/api/indexatie/herberekening') : null,
    ])
    setCijfers(c)
    setOverzicht(o)
    setHerberekening(h)
  }, [demo])

  useEffect(() => {
    load().catch((err) => setError(err.message))
  }, [load])

  const run = async (fn) => {
    setBusy(true)
    setError(null)
    setMelding(null)
    try {
      await fn()
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const voorbeeld = useMemo(() => cijfers.filter((c) => c.reeks === 'CPI'), [cijfers])
  const cpi = (j) => voorbeeld.find((c) => c.jaar === j)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Indexatie en herberekening</h1>
        <p className="mt-1 text-sm text-gray-600 max-w-3xl">
          Het contractenportaal rekent de contractwaarde uit, verwerkt de indexering en bepaalt verrekenbedragen. Unit4 ontvangt alleen
          factuuropdrachten (een factuur, een nabetaling of een creditnota) en voert de debiteurenadministratie.
        </p>
        <div className="mt-3 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 bg-white border border-gray-200 rounded-lg px-3 py-2">
          <span className="font-medium text-gray-800">Indexeringsclausule</span>
          <span>prijs per m² in jaar J = basisprijs × index(J − {PEILJAAR_VERSCHIL}) / index(basisjaar)</span>
          {cpi(2015) && cpi(2025) && (
            <span className="text-gray-500">bv. ZSUG0001: € 4,69 × CPI 2025 {fmtIndex(cpi(2025).waarde)} / CPI 2015 {fmtIndex(cpi(2015).waarde)} = {eur(Math.round(4.69 * (cpi(2025).waarde / cpi(2015).waarde) * 100) / 100)} voor 2026</span>
          )}
        </div>
      </div>

      {error && <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
      {melding && <div className="px-4 py-3 bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg">{melding}</div>}

      <Indexcijfers cijfers={cijfers} busy={busy} run={run} setMelding={setMelding} />
      <Contracten overzicht={overzicht} busy={busy} run={run} setMelding={setMelding} />
      {demo && (
        <>
          <div className="flex items-center gap-2 text-sm text-gray-600 px-1">
            <ChevronDown className="w-4 h-4" />
            Factureren gebeurt in de <Link href="/facturatie" className="text-blue-600 hover:underline">factuurrun</Link>: geïndexeerde contracten krijgen daar de prijs volgens de clausule, met het gebruikte indexcijfer op de factuurregel.
          </div>
          <Herberekening data={herberekening} busy={busy} run={run} setMelding={setMelding} reload={load} />
        </>
      )}
    </div>
  )
}
