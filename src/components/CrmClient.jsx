'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Plus, Trophy, XCircle, Pencil, Trash2, ExternalLink, Info, Workflow } from 'lucide-react'
import { AANVRAAG_VELDEN, ROLLEN, STAPPEN, ontbrekendeAanvraagVelden } from '@/lib/proces/definitie'

const FASEN = {
  onderhandeling: { label: 'Onderhandeling', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20' },
  gewonnen: { label: 'Gewonnen · contract in behandeling', cls: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  contract_actief: { label: 'Gewonnen · contract actief', cls: 'bg-green-50 text-green-700 ring-green-600/20' },
  verloren: { label: 'Verloren', cls: 'bg-gray-100 text-gray-600 ring-gray-500/20' },
}
const LEEG = { klantNaam: '', debiteurnummer: '', onderwerp: '', land: 'NL', kadastrale: '', contractType: '', m2: '', prijsPerM2: '', startDatum: '', looptijdJaren: '' }
const input = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const euro = (v) => (v == null ? '—' : new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v))

export default function CrmClient({ deals, klanten }) {
  const router = useRouter()
  const [form, setForm] = useState(null) // { id?, ...velden }
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState(null)
  const [verwijder, setVerwijder] = useState(null)

  // ?deal=ID opent die deal om aan te vullen (link vanuit het contractproces)
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('deal'))
    const d = deals.find((x) => x.id === id)
    if (d) bewerk(d)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const bewerk = (d) => setForm({ id: d.id, ...Object.fromEntries(Object.keys(LEEG).map((k) => [k, d[k] ?? ''])) })
  const voorbeeld = () => {
    const k = klanten.length ? klanten[Math.floor(Math.random() * klanten.length)] : { name: 'Voorbeeld Logistiek BV', debiteurnummer: '' }
    setForm((f) => ({ ...f, klantNaam: k.name, debiteurnummer: k.debiteurnummer, onderwerp: 'Erfpacht terrein voor opslag en overslag', land: 'NL', kadastrale: 'Vlissingen K 1234', contractType: 'Erfpacht', m2: '12500', prijsPerM2: '6.75', startDatum: `${new Date().getFullYear() + 1}-01-01`, looptijdJaren: '10' }))
  }

  const verstuur = async (url, method, body) => {
    setBezig(true)
    setFout(null)
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const d = await res.json().catch(() => ({}))
    setBezig(false)
    if (!res.ok) { setFout(d.error || 'Er ging iets mis'); return null }
    router.refresh()
    return d
  }
  const opslaan = async (e) => {
    e.preventDefault()
    const { id, ...velden } = form
    if (await verstuur(id ? `/api/crm/deals/${id}` : '/api/crm/deals', id ? 'PUT' : 'POST', velden)) setForm(null)
  }
  const winnen = async (d) => {
    const p = await verstuur(`/api/crm/deals/${d.id}`, 'POST', { actie: 'winnen' })
    if (p?.id) router.push(`/proces/${p.id}`)
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-[#1f2b4d] text-white px-5 py-4 flex items-center gap-4">
        <div>
          <p className="text-xs uppercase tracking-wide text-white/60">CRM · Sales (simulatie)</p>
          <h1 className="text-lg font-semibold">Deals</h1>
        </div>
        <button onClick={() => setForm({ ...LEEG })} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20">
          <Plus className="w-4 h-4" /> Nieuwe deal
        </button>
      </div>

      <div className="flex gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <Info className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          Dit scherm speelt het CRM na (Microsoft Dynamics 365 Sales), zodat je het contractproces van begin tot eind kunt doorlopen.
          Commercie legt de deal vast; <strong>Gewonnen</strong> start de contractaanvraag in het portaal. Aan het eind komen het contractnummer
          en de link naar het contract hier terug. Er is nog geen echte koppeling met Dynamics.{' '}
          <Link href="/proces" className="underline">Naar het contractproces</Link>
        </p>
      </div>

      {fout && !form && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{fout}</div>}

      {form && (
        <form onSubmit={opslaan} className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-gray-800">{form.id ? 'Deal bewerken' : 'Nieuwe deal'}</h2>
            {!form.id && <button type="button" onClick={voorbeeld} className="text-xs text-blue-700 underline">Voorbeeld invullen</button>}
            <p className="ml-auto text-xs text-gray-500">Randvoorwaarde: alle velden zijn nodig voordat de aanvraag naar Legal kan.</p>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {Object.entries(AANVRAAG_VELDEN).map(([k, label]) => (
              <label key={k} className="block">
                <span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>
                {k === 'land' ? (
                  <select value={form.land} onChange={(e) => setForm({ ...form, land: e.target.value })} className={input}>
                    <option value="NL">Nederland</option>
                    <option value="BE">België</option>
                  </select>
                ) : k === 'klantNaam' ? (
                  <>
                    <input list="crm-klanten" value={form.klantNaam} onChange={(e) => {
                      const m = klanten.find((x) => x.name === e.target.value)
                      setForm({ ...form, klantNaam: e.target.value, debiteurnummer: m?.debiteurnummer ?? '' })
                    }} className={input} />
                    <datalist id="crm-klanten">{klanten.map((x) => <option key={x.debiteurnummer} value={x.name} />)}</datalist>
                  </>
                ) : (
                  <input
                    type={k === 'startDatum' ? 'date' : ['m2', 'prijsPerM2', 'looptijdJaren'].includes(k) ? 'number' : 'text'}
                    step="any"
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                    className={input}
                  />
                )}
              </label>
            ))}
          </div>
          {form.debiteurnummer && <p className="text-xs text-gray-500">Bekende relatie: debiteur {form.debiteurnummer}</p>}
          {fout && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{fout}</div>}
          <div className="flex gap-2">
            <button disabled={bezig} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60">Opslaan in CRM</button>
            <button type="button" onClick={() => { setForm(null); setFout(null) }} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Sluiten</button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500">
            <tr>
              <th className="px-4 py-3">Deal</th>
              <th className="px-4 py-3">Klant</th>
              <th className="px-4 py-3">Onderwerp</th>
              <th className="px-4 py-3 text-right">Jaarwaarde</th>
              <th className="px-4 py-3">Fase</th>
              <th className="px-4 py-3">Contract (uit het portaal)</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {deals.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">Nog geen deals. Maak een nieuwe deal en gebruik "Voorbeeld invullen".</td></tr>
            )}
            {deals.map((d) => {
              const mist = ontbrekendeAanvraagVelden(d)
              const st = d.proces ? STAPPEN[d.proces.stap] : null
              return (
                <tr key={d.id} className="align-top">
                  <td className="px-4 py-3 font-medium text-gray-800 whitespace-nowrap">{d.dealNummer}</td>
                  <td className="px-4 py-3">{d.klantNaam ?? <span className="text-gray-400">—</span>}{d.debiteurnummer && <span className="block text-xs text-gray-400">{d.debiteurnummer}</span>}</td>
                  <td className="px-4 py-3">
                    {d.onderwerp ?? <span className="text-gray-400">—</span>}
                    {mist.length > 0 && d.fase !== 'verloren' && <span className="block text-xs text-amber-700">Nog niet compleet: {mist.join(', ')}</span>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">{euro(d.m2 && d.prijsPerM2 ? d.m2 * d.prijsPerM2 : null)}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs ring-1 ring-inset ${FASEN[d.fase].cls}`}>{FASEN[d.fase].label}</span></td>
                  <td className="px-4 py-3">
                    {d.contractNummer ? (
                      <Link href={`/contracts/${d.contractId}`} className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
                        {d.contractNummer} <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : st ? (
                      <Link href={`/proces/${d.proces.id}`} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                        <Workflow className="w-3.5 h-3.5" /> {st.label}
                        <span className="text-xs text-gray-500">({ROLLEN[st.rol].label})</span>
                      </Link>
                    ) : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {d.fase === 'onderhandeling' && (
                        <>
                          <button onClick={() => winnen(d)} disabled={bezig} className="inline-flex items-center gap-1 rounded-md bg-green-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-green-700 disabled:opacity-60" title="Deal gewonnen: contractaanvraag starten in het portaal">
                            <Trophy className="w-3.5 h-3.5" /> Gewonnen
                          </button>
                          <button onClick={() => verstuur(`/api/crm/deals/${d.id}`, 'POST', { actie: 'verliezen' })} className="p-1.5 text-gray-400 hover:text-gray-700" title="Verloren"><XCircle className="w-4 h-4" /></button>
                        </>
                      )}
                      {(!d.proces || ['aanvraag', 'ontbrekend'].includes(d.proces.stap)) && d.fase !== 'verloren' && (
                        <button onClick={() => bewerk(d)} className="p-1.5 text-gray-400 hover:text-blue-600" title="Bewerken"><Pencil className="w-4 h-4" /></button>
                      )}
                      {verwijder === d.id ? (
                        <span className="inline-flex items-center gap-1 text-xs">
                          <span className="text-gray-600">{d.contractId ? 'Deal én contract verwijderen?' : 'Verwijderen?'}</span>
                          <button onClick={async () => { await verstuur(`/api/crm/deals/${d.id}`, 'DELETE'); setVerwijder(null) }} className="rounded bg-red-600 px-2 py-0.5 text-white">Ja</button>
                          <button onClick={() => setVerwijder(null)} className="rounded border px-2 py-0.5">Nee</button>
                        </span>
                      ) : (
                        <button onClick={() => setVerwijder(d.id)} className="p-1.5 text-gray-400 hover:text-red-600" title="Simulatie verwijderen (deal, proces en het aangemaakte contract)"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
