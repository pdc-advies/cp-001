'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Info, Mail, Bell, AlertTriangle, CircleAlert, Building2, Plus, Settings, Clock } from 'lucide-react'
import ProcesDiagram from './ProcesDiagram'
import { STATUS_LABELS } from '@/lib/requirements'
import { BACKLOG, NOG_TE_BESPREKEN, PROCESEISEN, ROLLEN, STAPPEN, isTaak } from '@/lib/proces/definitie'

const DELEN = [
  ['werk', 'Werkvoorraad'],
  ['meldingen', 'Meldingen'],
  ['alle', 'Alle processen'],
  ['vervolg', 'Verlengen of beëindigen'],
  ['doorlooptijd', 'Doorlooptijd'],
  ['schema', 'Processchema'],
  ['dekking', 'Dekking requirements'],
  ['backlog', 'Backlog en MVP'],
  ['vragen', 'Nog te bespreken'],
]
const tijd = (s) => new Date(s).toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const ICON = { melding: [Mail, 'text-orange-500'], herinnering: [Bell, 'text-amber-600'], escalatie: [AlertTriangle, 'text-red-600'] }

function Badge({ status }) {
  const s = STATUS_LABELS[status] ?? STATUS_LABELS.niet
  return <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] ring-1 ring-inset whitespace-nowrap ${s.className}`}>{s.label}</span>
}

export default function ProcesOverzicht({ processen, meldingen, requirements, demo = false, aflopend = [], doorlooptijd = { stappen: [], totalen: [] }, termijnen = [] }) {
  const [deel, setDeel] = useState('werk')
  const [rol, setRol] = useState('all')
  const router = useRouter()
  const [controle, setControle] = useState(null)
  const controleer = async () => {
    setControle('bezig')
    const r = await fetch('/api/proces/termijnen', { method: 'POST' }).then((x) => x.json()).catch(() => null)
    setControle(r ? `${r.gecontroleerd} open taken gecontroleerd: ${r.herinneringen} herinnering(en), ${r.escalaties} escalatie(s)` : 'Controle mislukt')
    router.refresh()
  }
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get('deel')
    if (DELEN.some(([k]) => k === d)) setDeel(d)
  }, [])
  const kies = (d) => {
    setDeel(d)
    const url = new URL(window.location.href)
    url.searchParams.set('deel', d)
    window.history.replaceState(window.history.state, '', url)
  }

  const reqMap = useMemo(() => Object.fromEntries(requirements.map((r) => [r.id, r])), [requirements])
  const gebruikt = useMemo(() => new Set([...Object.values(STAPPEN), ...PROCESEISEN].flatMap((s) => s.requirements)), [])
  const nietGeraakt = requirements.filter((r) => ['Levenscyclus', 'Relaties & integratie'].includes(r.thema) && !gebruikt.has(r.id))
  const zonder = [...Object.values(STAPPEN).filter((s) => !s.einde), ...PROCESEISEN].filter((s) => !s.requirements.length)

  const ReqLijst = ({ ids }) => ids.length ? (
    <ul className="space-y-1">
      {ids.map((id) => (
        <li key={id} className="flex items-start gap-2">
          <Link href={`/requirements?q=${encodeURIComponent(id)}`} className="font-mono text-xs text-blue-700 hover:underline whitespace-nowrap">{id}</Link>
          <span className="text-xs text-gray-700">{reqMap[id]?.titel ?? 'onbekende story'}</span>
          {reqMap[id] && <Badge status={reqMap[id].status} />}
        </li>
      ))}
    </ul>
  ) : <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700"><CircleAlert className="w-3.5 h-3.5" /> Geen requirement — mogelijk ontbrekend in het PVE</span>

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Contractproces</h1>
          <p className="text-sm text-gray-500">Van onderhandeling tot facturatie, en daarna verlengen of beëindigen, volgens het BPMN-schema. Taken staan op naam van een afdeling of rol, nooit van een persoon.</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Link href="/afdelingen" className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"><Settings className="w-4 h-4" /> Afdelingen en meldingen</Link>
          {demo && <Link href="/crm" className="inline-flex items-center gap-2 rounded-lg bg-[#1f2b4d] px-3 py-2 text-sm text-white hover:opacity-90"><Building2 className="w-4 h-4" /> Start in CRM (simulatie)</Link>}
          <Link href="/proces/nieuw" className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"><Plus className="w-4 h-4" /> Nieuwe contractaanvraag</Link>
        </div>
      </div>

      <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
        <Info className="w-4 h-4 mt-0.5 shrink-0" />
        <p><strong>Randvoorwaarde:</strong> dit proces werkt alleen met juiste en volledige informatie. Een aanvraag gaat pas naar Legal als alle verplichte gegevens zijn ingevuld{demo ? ' (in de CRM-simulatie: in CRM)' : ''}.</p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {DELEN.map(([k, l]) => (
          <button key={k} onClick={() => kies(k)} className={`px-3 py-2 text-sm -mb-px border-b-2 ${deel === k ? 'border-blue-600 text-blue-700 font-medium' : 'border-transparent text-gray-600 hover:text-gray-900'}`}>{l}</button>
        ))}
      </div>

      {deel === 'werk' && (
        <>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button onClick={controleer} disabled={controle === 'bezig'} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-gray-700 hover:bg-gray-50 disabled:opacity-60"><Clock className="w-4 h-4" /> Termijnen nu controleren</button>
          <span className="text-xs text-gray-500">{controle && controle !== 'bezig' ? controle : 'Bij een verlopen termijn gaat een herinnering naar de afdeling en daarna een escalatie naar de leidinggevende.'}</span>
        </div>
        <div className="grid grid-cols-4 gap-4">
          {['commercie', 'legal', 'notaris', 'finance'].map((r) => {
            const taken = processen.filter((p) => isTaak(p.stap) && STAPPEN[p.stap].rol === r).sort((x, y) => (x.termijn?.deadline ?? '9').localeCompare(y.termijn?.deadline ?? '9'))
            return (
              <div key={r} className={`rounded-xl border ${ROLLEN[r].kleur}`}>
                <div className={`rounded-t-xl px-4 py-2 text-sm font-semibold ${ROLLEN[r].kop}`}>{ROLLEN[r].label} <span className="font-normal">· {taken.length}</span></div>
                <div className="space-y-2 p-3">
                  {taken.length === 0 && <p className="text-xs text-gray-400">Geen openstaande taken</p>}
                  {taken.map((p) => (
                    <Link key={p.id} href={`/proces/${p.id}`} className={`block rounded-lg border bg-white p-3 hover:border-blue-300 ${p.termijn?.teLaat ? 'border-red-300' : 'border-gray-200'}`}>
                      <p className="text-xs text-gray-500">{p.kop.nummer} · {p.kop.klant}{p.kop.bron === 'crm' && ' · CRM-simulatie'}{p.kop.dyn && ' · Dynamics 365'}{p.soort === 'vervolg' && ' · vervolg'}</p>
                      <p className="text-sm font-medium text-gray-800">{STAPPEN[p.stap].label}</p>
                      <p className="mt-1 flex items-center gap-2 text-[11px] text-gray-500">
                        {p.termijn && <span className={p.termijn.teLaat ? 'font-semibold text-red-700' : ''}>{p.termijn.code} · {p.termijn.teLaat ? `${Math.abs(p.termijn.rest)} wd te laat` : `uiterlijk ${new Date(p.termijn.deadline).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' })}`}</span>}
                        <span>sinds {tijd(p.stapSinds)}</span>
                        {p.wachtOpUnit4 && <span className="font-semibold text-cyan-700">Wacht op Unit4</span>}
                        {p.signalen.includes('escalatie') ? <span className="font-semibold text-red-700">Geëscaleerd</span> : p.signalen.includes('herinnering') ? <span className="font-semibold text-amber-700">Herinnerd</span> : null}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        </>
      )}

      {deel === 'meldingen' && (
        <div className="rounded-xl border border-gray-200 bg-white">
          <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 text-sm">
            <span className="text-gray-500">Meldingen voor</span>
            <select value={rol} onChange={(e) => setRol(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1 text-sm">
              <option value="all">alle afdelingen</option>
              {['commercie', 'legal', 'notaris', 'finance'].map((r) => <option key={r} value={r}>{ROLLEN[r].label}</option>)}
            </select>
          </div>
          <ul className="divide-y divide-gray-100">
            {meldingen.filter((m) => rol === 'all' || m.rol === rol).map((m) => {
              const [I, cls] = ICON[m.soort]
              return (
                <li key={m.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
                  <I className={`w-4 h-4 mt-0.5 ${cls}`} />
                  <div className="flex-1">
                    <p className="text-gray-800">{m.tekst}</p>
                    <p className="text-xs text-gray-400">{tijd(m.at)} · <Link href={`/proces/${m.procesId}`} className="text-blue-700 hover:underline">{m.nummer}</Link>
                      {m.verzondenOp && <span className="text-emerald-700"> · e-mail verstuurd aan {m.aan}</span>}
                      {m.mailFout && <span className="text-red-600"> · niet gemaild: {m.mailFout}</span>}
                      {m.teamsOp && <span className="text-emerald-700"> · in Teams geplaatst</span>}
                      {m.teamsFout && <span className="text-red-600"> · niet in Teams: {m.teamsFout}</span>}
                    </p>
                  </div>
                </li>
              )
            })}
            {meldingen.length === 0 && <li className="px-4 py-8 text-center text-sm text-gray-400">Nog geen meldingen</li>}
          </ul>
        </div>
      )}

      {deel === 'alle' && (
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-2">Nummer</th><th className="px-4 py-2">Soort</th><th className="px-4 py-2">Onderwerp</th><th className="px-4 py-2">Stap</th><th className="px-4 py-2">Afdeling</th><th className="px-4 py-2">Gestart</th><th className="px-4 py-2">Contract</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {processen.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2"><Link href={`/proces/${p.id}`} className="text-blue-700 hover:underline">{p.kop.nummer}</Link><span className="block text-xs text-gray-500">{p.kop.klant}{p.kop.bron === 'crm' && ' · CRM-simulatie'}</span></td>
                  <td className="px-4 py-2 text-xs text-gray-600">{p.soort === 'vervolg' ? 'Verlengen of beëindigen' : 'Contractaanvraag'}</td>
                  <td className="px-4 py-2">{p.kop.onderwerp}</td>
                  <td className="px-4 py-2">{STAPPEN[p.stap]?.label}</td>
                  <td className="px-4 py-2">{ROLLEN[STAPPEN[p.stap]?.rol]?.label}</td>
                  <td className="px-4 py-2 text-gray-500">{tijd(p.createdAt)}</td>
                  <td className="px-4 py-2">{p.kop.contractNummer ? <Link href={`/contracts/${p.kop.contractId}`} className="text-blue-700 hover:underline">{p.kop.contractNummer}</Link> : '—'}</td>
                </tr>
              ))}
              {processen.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">Nog geen processen. Start een <Link href="/proces/nieuw" className="text-blue-700 underline">nieuwe contractaanvraag</Link>{demo && <> of een deal in <Link href="/crm" className="text-blue-700 underline">CRM (simulatie)</Link></>}.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {deel === 'schema' && (
        <div className="space-y-4">
          <ProcesDiagram />
          <h3 className="text-sm font-semibold text-gray-800">Vervolg op een actief contract: verlengen of beëindigen</h3>
          <ProcesDiagram flow="vervolg" />
        </div>
      )}

      {deel === 'vervolg' && <Vervolg aflopend={aflopend} />}

      {deel === 'doorlooptijd' && <Doorlooptijd data={doorlooptijd} termijnen={termijnen} />}

      {deel === 'dekking' && (
        <div className="space-y-5">
          <p className="text-sm text-gray-600">
            Elke stap en elke proceseis is gekoppeld aan de stories uit de Figma-requirements. Rood betekent: het proces vraagt iets waar geen requirement voor is,
            dus mogelijk ontbreekt het in het PVE of de documenten. De status is die van de Requirements-pagina.
          </p>
          {zonder.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
              <strong>{zonder.length} onderdelen zonder requirement:</strong> {zonder.map((s) => s.label).join(' · ')}
            </div>
          )}
          <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-2 w-[34%]">Processtap</th><th className="px-4 py-2">Afdeling</th><th className="px-4 py-2">Requirements</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {Object.entries(STAPPEN).filter(([, s]) => !s.einde).map(([k, s]) => (
                  <tr key={k} className="align-top">
                    <td className="px-4 py-2.5"><span className="font-medium text-gray-800">{s.label}</span><span className="block text-xs text-gray-500">[{s.systeem}]{s.termijn ? ` · ${s.termijn}` : ''}</span></td>
                    <td className="px-4 py-2.5 text-xs">{ROLLEN[s.rol].label}</td>
                    <td className="px-4 py-2.5"><ReqLijst ids={s.requirements} /></td>
                  </tr>
                ))}
                <tr><td colSpan={3} className="bg-gray-50 px-4 py-1.5 text-xs font-semibold text-gray-500">Proceseisen (geen eigen stap)</td></tr>
                {PROCESEISEN.map((e) => (
                  <tr key={e.label} className="align-top">
                    <td className="px-4 py-2.5 font-medium text-gray-800" colSpan={2}>{e.label}</td>
                    <td className="px-4 py-2.5"><ReqLijst ids={e.requirements} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-gray-800">Requirements over levenscyclus en integratie die het proces niet raakt ({nietGeraakt.length})</h3>
            <p className="mb-2 text-xs text-gray-500">Controleer of deze in een processtap thuishoren, of bewust buiten dit proces vallen.</p>
            <ReqLijst ids={nietGeraakt.map((r) => r.id)} />
          </div>
        </div>
      )}

      {deel === 'backlog' && (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">Inschatting voor de MVP en de iteraties daarna (Scrum). Een voorstel om in de refinement te bespreken, geen besluit.</p>
          {['MVP', 'Iteratie 2', 'Iteratie 3'].map((it) => (
            <div key={it} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-800">{it}</div>
              <table className="w-full text-sm">
                <tbody className="divide-y divide-gray-100">
                  {BACKLOG.filter((b) => b.iteratie === it).map((b) => (
                    <tr key={b.id} className="align-top">
                      <td className="px-4 py-2 font-mono text-xs text-gray-500 w-24">{b.id}</td>
                      <td className="px-4 py-2 font-medium text-gray-800 w-[40%]">{b.titel}</td>
                      <td className="px-4 py-2 w-20"><span className={`rounded px-1.5 py-0.5 text-xs ${b.moscow === 'Must' ? 'bg-red-50 text-red-700' : b.moscow === 'Should' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>{b.moscow}</span>{b.status === 'gebouwd' && <span className="mt-1 block text-[11px] font-medium text-emerald-700" title={b.noot ?? ''}>Gebouwd{b.noot ? ' *' : ''}</span>}</td>
                      <td className="px-4 py-2 text-xs text-gray-600">{b.waarom}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {deel === 'vragen' && (
        <div className="rounded-xl border border-pink-200 bg-pink-50 p-5">
          <h3 className="mb-2 text-sm font-semibold text-gray-800">Nog te bespreken (uit het processchema)</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-gray-800">{NOG_TE_BESPREKEN.map((v) => <li key={v}>{v}</li>)}</ul>
          <p className="mt-3 text-xs text-gray-500">In de simulatie zijn hiervoor aannames gebruikt: termijnen in werkdagen per stap, de rol "Notaristraject (nog te bepalen)", en Finance als afdeling die de debiteur controleert of aanvraagt.</p>
        </div>
      )}
    </div>
  )
}

const dag = (s) => new Date(s).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' })

// PROC-12: actieve contracten die binnen 12 maanden aflopen; vervolg starten of het lopende proces openen
function Vervolg({ aflopend }) {
  const [maanden, setMaanden] = useState(6)
  const [bezig, setBezig] = useState(null)
  const [fout, setFout] = useState(null)
  const grens = new Date()
  grens.setMonth(grens.getMonth() + maanden)
  const lijst = aflopend.filter((c) => new Date(c.eind) <= grens)
  const start = async (id) => {
    setBezig(id)
    setFout(null)
    const res = await fetch('/api/proces/vervolg', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contractId: id }) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setBezig(null); return setFout(d.error || 'Starten mislukt') }
    window.location.href = `/proces/${d.id}`
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-4 py-3 text-sm">
        <span className="text-gray-600">Actieve contracten die aflopen binnen</span>
        <select value={maanden} onChange={(e) => setMaanden(Number(e.target.value))} className="rounded-md border border-gray-300 px-2 py-1 text-sm">
          {[3, 6, 12].map((m) => <option key={m} value={m}>{m} maanden</option>)}
        </select>
        <span className="text-xs text-gray-500">{lijst.length} contract(en). Een vervolg start je per contract; Commercie besluit, Legal legt vast, Finance past de facturatie aan.</span>
      </div>
      {fout && <p className="mx-4 mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{fout}</p>}
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-2">Contract</th><th className="px-4 py-2">Klant</th><th className="px-4 py-2">Loopt af</th><th className="px-4 py-2"></th></tr></thead>
        <tbody className="divide-y divide-gray-100">
          {lijst.map((c) => {
            const verlopen = new Date(c.eind) < new Date()
            return (
              <tr key={c.id}>
                <td className="px-4 py-2"><Link href={`/contracts/${c.id}`} className="text-blue-700 hover:underline">{c.nummer}</Link></td>
                <td className="px-4 py-2">{c.klant}</td>
                <td className={`px-4 py-2 ${verlopen ? 'font-medium text-red-700' : ''}`}>{dag(c.eind)}{verlopen && ' (verlopen)'}</td>
                <td className="px-4 py-2 text-right">
                  {c.proces
                    ? <Link href={`/proces/${c.proces.id}`} className="text-xs text-blue-700 hover:underline">{c.proces.soort === 'vervolg' ? 'Vervolg loopt' : 'Proces loopt'} · {ROLLEN[STAPPEN[c.proces.stap]?.rol]?.label}</Link>
                    : <button onClick={() => start(c.id)} disabled={bezig === c.id} className="rounded-md border border-gray-300 px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-60">Vervolg starten</button>}
                </td>
              </tr>
            )
          })}
          {lijst.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-400">Geen actieve contracten die in deze periode aflopen</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

const gem = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
const mediaan = (xs) => {
  if (!xs.length) return null
  const y = [...xs].sort((a, b) => a - b)
  const m = Math.floor(y.length / 2)
  return y.length % 2 ? y[m] : (y[m - 1] + y[m]) / 2
}
const getal = (x) => (x == null ? '—' : String(x).replace('.', ','))

// PROC-13: doorlooptijd per stap, per afdeling en per proces, in werkdagen
function Doorlooptijd({ data, termijnen }) {
  const [periode, setPeriode] = useState('365')
  const [soort, setSoort] = useState('alle')
  const vanaf = periode === 'alle' ? 0 : Date.now() - Number(periode) * 864e5
  const pas = (x) => new Date(x.start).getTime() >= vanaf && (soort === 'alle' || x.soort === soort)
  const st = data.stappen.filter(pas)
  const tot = data.totalen.filter(pas)
  const termijn = Object.fromEntries(termijnen.map((t) => [t.stap, t]))
  const perStap = Object.entries(STAPPEN).filter(([k]) => isTaak(k)).map(([k, s]) => {
    const rij = st.filter((x) => x.stap === k)
    const klaar = rij.filter((x) => !x.lopend).map((x) => x.werkdagen)
    return { k, s, n: klaar.length, gem: gem(klaar), med: mediaan(klaar), max: klaar.length ? Math.max(...klaar) : null, laat: rij.filter((x) => x.teLaat).length, lopend: rij.filter((x) => x.lopend).length, termijn: termijn[k] }
  }).filter((x) => x.n || x.lopend)
  const perRol = ['commercie', 'legal', 'notaris', 'finance'].map((r) => {
    const rij = st.filter((x) => x.rol === r && !x.lopend)
    return { r, n: rij.length, gem: gem(rij.map((x) => x.werkdagen)), laat: st.filter((x) => x.rol === r && x.teLaat).length }
  })
  const klaar = tot.filter((x) => x.afgerond).map((x) => x.werkdagen)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-gray-600">Gestart in</span>
        <select value={periode} onChange={(e) => setPeriode(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1 text-sm">
          <option value="30">de laatste 30 dagen</option><option value="90">de laatste 90 dagen</option><option value="365">het laatste jaar</option><option value="alle">alle periodes</option>
        </select>
        <select value={soort} onChange={(e) => setSoort(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1 text-sm">
          <option value="alle">alle processen</option><option value="nieuw">contractaanvragen</option><option value="vervolg">verlengen of beëindigen</option>
        </select>
        <span className="text-xs text-gray-500">In werkdagen, uit het logboek van elk proces. Een stap telt van de start tot de volgende stap; terugsturen telt als nieuwe doorgang.</span>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {[['Afgeronde processen', klaar.length], ['Gemiddelde doorlooptijd', klaar.length ? `${getal(gem(klaar))} wd` : '—'], ['Mediaan', klaar.length ? `${getal(mediaan(klaar))} wd` : '—'], ['Lopende processen', tot.filter((x) => !x.afgerond).length]].map(([l, w]) => (
          <div key={l} className="rounded-xl border border-gray-200 bg-white px-4 py-3"><p className="text-xs text-gray-500">{l}</p><p className="text-xl font-semibold text-gray-900">{w}</p></div>
        ))}
      </div>
      <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-2">Stap</th><th className="px-4 py-2">Afdeling</th><th className="px-4 py-2 text-right">Doorgangen</th><th className="px-4 py-2 text-right">Gemiddeld</th><th className="px-4 py-2 text-right">Mediaan</th><th className="px-4 py-2 text-right">Langste</th><th className="px-4 py-2 text-right">Termijn</th><th className="px-4 py-2 text-right">Over termijn</th><th className="px-4 py-2 text-right">Loopt nu</th></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {perStap.map((x) => (
              <tr key={x.k}>
                <td className="px-4 py-2">{x.s.label}</td>
                <td className="px-4 py-2 text-gray-600">{ROLLEN[x.s.rol].label}</td>
                <td className="px-4 py-2 text-right tabular-nums">{x.n}</td>
                <td className="px-4 py-2 text-right tabular-nums">{getal(x.gem)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{getal(x.med)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{getal(x.max)}</td>
                <td className="px-4 py-2 text-right tabular-nums text-gray-500">{x.termijn ? `${x.termijn.code} · ${x.termijn.werkdagen}` : '—'}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${x.laat ? 'font-medium text-red-700' : ''}`}>{x.laat}</td>
                <td className="px-4 py-2 text-right tabular-nums">{x.lopend}</td>
              </tr>
            ))}
            {perStap.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-gray-400">Nog geen procesdata in deze periode</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {perRol.map((x) => (
          <div key={x.r} className={`rounded-xl border px-4 py-3 ${ROLLEN[x.r].kleur}`}>
            <p className="text-xs font-semibold text-gray-700">{ROLLEN[x.r].label}</p>
            <p className="text-sm text-gray-800">{x.n} afgeronde taken · gemiddeld {getal(x.gem)} wd</p>
            <p className={`text-xs ${x.laat ? 'text-red-700' : 'text-gray-500'}`}>{x.laat} over termijn</p>
          </div>
        ))}
      </div>
    </div>
  )
}
