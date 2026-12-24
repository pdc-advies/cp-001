'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Clock, Mail, Bell, AlertTriangle, CheckCircle2, GitBranch, Cpu, Building2, Flag, ExternalLink } from 'lucide-react'
import ProcesDiagram from './ProcesDiagram'
import { FACTUURPERIODES, ROLLEN, STAPPEN, flowVan, isEinde } from '@/lib/proces/definitie'

const input = 'w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500'
const knop = 'rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60'
const primair = `${knop} bg-blue-600 text-white hover:bg-blue-700`
const secundair = `${knop} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`
const tijd = (s) => new Date(s).toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const SOORT = {
  stap: { icon: Flag, cls: 'text-blue-600' },
  beslissing: { icon: GitBranch, cls: 'text-violet-600' },
  melding: { icon: Mail, cls: 'text-orange-500' },
  herinnering: { icon: Bell, cls: 'text-amber-600' },
  escalatie: { icon: AlertTriangle, cls: 'text-red-600' },
  systeem: { icon: Cpu, cls: 'text-cyan-700' },
  crm: { icon: Building2, cls: 'text-indigo-600' },
}

function Veld({ label, children }) {
  return <label className="block"><span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>{children}</label>
}

export default function ProcesDetail({ proces, klanten, btwCodes, demo = false, koppelingen = {} }) {
  const router = useRouter()
  const { aanvraag: a, gegevens: g } = proces
  const crm = a.bron === 'crm'
  const dyn = Boolean(a.crmOpportunityId) // contractaanvraag vanuit Dynamics 365 (PROC-06)
  const tv = proces.termijn
  const vervolg = proces.soort === 'vervolg'
  const ds = g.docusign
  const b = g.besluit
  const da = g.debiteurAanvraag
  const wachtOpUnit4 = da?.status === 'ontvangen'
  const stap = STAPPEN[proces.stap]
  const [bezig, setBezig] = useState(false)
  const [fout, setFout] = useState(null)
  const [v, setV] = useState({})
  const zet = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const stuurAkte = async () => {
    setBezig(true)
    setFout(null)
    const f = new FormData()
    for (const k of ['datum', 'nummer', 'link']) if (v[k]) f.append(k, v[k])
    if (v.bestand) f.append('bestand', v.bestand)
    const res = await fetch(`/api/proces/${proces.id}/akte`, { method: 'POST', body: f })
    const d = await res.json().catch(() => ({}))
    setBezig(false)
    if (!res.ok) return setFout(d.error || 'Er ging iets mis')
    setV({})
    router.refresh()
  }
  const doe = async (actie, extra = {}) => {
    setBezig(true)
    setFout(null)
    const res = await fetch(`/api/proces/${proces.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ actie, ...v, ...extra }) })
    const d = await res.json().catch(() => ({}))
    setBezig(false)
    if (!res.ok) return setFout(d.error || 'Er ging iets mis')
    setV({})
    router.refresh()
  }

  const bezocht = [...new Set(proces.gebeurtenissen.filter((e) => e.soort === 'stap' || e.soort === 'crm').map((e) => e.stap))]
  const inStap = proces.gebeurtenissen.filter((e) => e.stap === proces.stap && new Date(e.at) >= new Date(proces.stapSinds))
  const herinnerd = inStap.some((e) => e.soort === 'herinnering')
  const geescaleerd = inStap.some((e) => e.soort === 'escalatie')
  const terug = proces.stap === 'vervolg_besluit' ? [...proces.gebeurtenissen].reverse().find((e) => e.soort === 'beslissing' && e.tekst.startsWith('Terug naar Commercie') && new Date(e.at) >= new Date(proces.stapSinds) - 5000) : null
  const laatsteVraag = [...proces.gebeurtenissen].reverse().find((e) => e.soort === 'beslissing' && /Nee/.test(e.tekst))
  const mist = a.mist
  const jaarwaarde = a.jaarwaarde ?? ''
  const codeVoorstel = a.land === 'BE' ? 'C' : String(g.debiteur?.naam ?? a.klant ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)
  const suggesties = klanten.filter((k) => a.klant && k.name.toLowerCase().includes(a.klant.toLowerCase().split(' ')[0])).slice(0, 5)
  const crmLink = <Link href={a.bewerkHref} className="text-blue-700 underline">{a.bewerkLabel}</Link>
  const crmVerversen = dyn && <button disabled={bezig} onClick={() => doe('crm_verversen')} className={secundair}>Gegevens opnieuw ophalen uit CRM</button>

  const taak = {
    aanvraag: (
      <>
        <p className="text-sm text-gray-600">{crm ? 'De aanvraag wordt gevuld vanuit CRM (de bron voor relaties).' : 'De gegevens staan op het conceptcontract; vul ze daar aan.'} Controleer of alles compleet is en stuur de aanvraag naar Legal.</p>
        <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
          {a.velden.map(([l, w]) => (
            <div key={l}><dt className="text-xs text-gray-500">{l}</dt><dd className={w == null ? 'text-red-600' : 'text-gray-800'}>{w ?? 'ontbreekt'}</dd></div>
          ))}
        </dl>
        {mist.length > 0 && <p className="text-sm text-amber-800">Niet compleet: {mist.join(', ')} — {crmLink}.</p>}
        <div className="flex flex-wrap gap-2">
          <button disabled={bezig} onClick={() => doe('naar_legal')} className={primair}>Contractaanvraag naar Legal sturen</button>
          {crmVerversen}
        </div>
      </>
    ),
    juridisch: (
      <>
        <p className="text-sm text-gray-600">Beslispunt: <strong>Informatie compleet?</strong></p>
        <div className="flex gap-2"><button disabled={bezig} onClick={() => doe('compleet')} className={primair}>Ja, basiscontract opstellen</button></div>
        <Veld label="Nee: wat ontbreekt er? (gaat met een melding naar Commercie)"><textarea rows={2} value={v.toelichting ?? ''} onChange={zet('toelichting')} className={input} /></Veld>
        <button disabled={bezig} onClick={() => doe('onvolledig')} className={secundair}>Nee, terug naar Commercie</button>
      </>
    ),
    ontbrekend: (
      <>
        {laatsteVraag && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{laatsteVraag.tekst}</p>}
        <p className="text-sm text-gray-600">Vul de gegevens zo nodig aan ({crmLink}) en geef aan wat je hebt aangeleverd.</p>
        <Veld label="Wat heb je aangeleverd?"><textarea rows={2} value={v.toelichting ?? ''} onChange={zet('toelichting')} className={input} /></Veld>
        <div className="flex flex-wrap gap-2">
          <button disabled={bezig} onClick={() => doe('aangeleverd')} className={primair}>Aangeleverd, terug naar Legal</button>
          {crmVerversen}
        </div>
      </>
    ),
    basiscontract: (
      <>
        <p className="text-sm text-gray-600">Legal heeft de contracttekst opgesteld (in SharePoint). Melden dat het basiscontract gereed is; Commercie krijgt een melding.</p>
        <button disabled={bezig} onClick={() => doe('gereed')} className={primair}>Basiscontract gereed melden</button>
      </>
    ),
    beoordelen: (
      <>
        {laatsteVraag && /aanpassen/.test(laatsteVraag.tekst) && <p className="text-xs text-gray-500">Eerder teruggestuurd: {laatsteVraag.tekst}</p>}
        <p className="text-sm text-gray-600">Beslispunt: <strong>Akkoord van de klant?</strong> Bij akkoord: <strong>soort ondertekening?</strong></p>
        <div className="flex gap-4 text-sm">
          <label className="inline-flex items-center gap-2"><input type="radio" name="h" checked={v.handtekening === 'docusign'} onChange={() => setV({ ...v, handtekening: 'docusign' })} /> DocuSign (klant en NSP)</label>
          <label className="inline-flex items-center gap-2"><input type="radio" name="h" checked={v.handtekening === 'notaris'} onChange={() => setV({ ...v, handtekening: 'notaris' })} /> Natte handtekening via de notaris</label>
        </div>
        <button disabled={bezig} onClick={() => doe('akkoord')} className={primair}>Akkoord, naar ondertekening</button>
        <Veld label="Niet akkoord: wat moet er aangepast worden? (terug naar Legal)"><textarea rows={2} value={v.toelichting ?? ''} onChange={zet('toelichting')} className={input} /></Veld>
        <button disabled={bezig} onClick={() => doe('aanpassen')} className={secundair}>Aanpassen, terug naar Legal</button>
      </>
    ),
    docusign: (
      <>
        {crm ? (
          <p className="text-sm text-gray-600">Het contract staat in DocuSign. Zodra beide partijen hebben getekend, bevestigt DocuSign het contract in het portaal (hier nagespeeld).</p>
        ) : koppelingen.docusign && ds?.status === 'sent' ? (
          <div className="flex items-start gap-2 rounded-lg bg-cyan-50 px-3 py-2 text-sm text-cyan-900">
            <Clock className="w-4 h-4 mt-0.5 shrink-0" />
            <span>Envelop verstuurd aan {ds.klant.naam} (klant) en {ds.nsp.naam} (NSP) op {tijd(ds.verstuurd)}. Het proces gaat verder zodra DocuSign meldt dat beide hebben getekend; bij weigering gaat het terug naar beoordelen.</span>
          </div>
        ) : koppelingen.docusign ? (
          <>
            {ds && ['declined', 'voided'].includes(ds.status) && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">De vorige envelop is {ds.status === 'declined' ? 'geweigerd' : 'ingetrokken'}.</p>}
            <p className="text-sm text-gray-600">Verstuur het contract via DocuSign naar de klant en de ondertekenaar namens NSP.</p>
            <div className="grid grid-cols-2 gap-4">
              <Veld label="Klant: naam ondertekenaar"><input value={v.klantNaam ?? ''} onChange={zet('klantNaam')} className={input} /></Veld>
              <Veld label="Klant: e-mail"><input type="email" value={v.klantEmail ?? ''} onChange={zet('klantEmail')} className={input} /></Veld>
              <Veld label="NSP: naam ondertekenaar"><input value={v.nspNaam ?? koppelingen.nsp?.naam ?? ''} onChange={zet('nspNaam')} className={input} /></Veld>
              <Veld label="NSP: e-mail"><input type="email" value={v.nspEmail ?? koppelingen.nsp?.email ?? ''} onChange={zet('nspEmail')} className={input} /></Veld>
            </div>
            <button disabled={bezig} onClick={() => doe('docusign_versturen', { nspNaam: v.nspNaam ?? koppelingen.nsp?.naam, nspEmail: v.nspEmail ?? koppelingen.nsp?.email })} className={primair}>Envelop versturen via DocuSign</button>
          </>
        ) : (
          <p className="text-sm text-gray-600">Registreer dat beide partijen hebben getekend. DocuSign is nog niet ingesteld; met de koppeling verstuurt het portaal de envelop en verwerkt het de ondertekening zelf.</p>
        )}
        <div className={koppelingen.docusign && !crm ? 'border-t border-gray-100 pt-3 space-y-2' : 'space-y-2'}>
          {koppelingen.docusign && !crm && <p className="text-xs text-gray-500">Buiten DocuSign om getekend? Registreer het dan met de hand.</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.klant} onChange={zet('klant')} /> Klant heeft getekend</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!v.nsp} onChange={zet('nsp')} /> NSP heeft getekend</label>
          <button disabled={bezig} onClick={() => doe('getekend')} className={koppelingen.docusign && !crm ? secundair : primair}>{crm ? 'DocuSign-bevestiging verwerken' : 'Ondertekening registreren'}</button>
        </div>
      </>
    ),
    notaris: (
      <>
        <p className="text-sm text-gray-600">Notaristraject (buiten de deur). De uitvoerende afdeling legt de getekende akte vast{koppelingen.sharepoint ? '; het bestand gaat naar de contractmap in SharePoint' : ''}. Welke afdeling dit is, is nog te bepalen.</p>
        <div className="grid grid-cols-2 gap-4">
          <Veld label="Datum akte"><input type="date" value={v.datum ?? ''} onChange={zet('datum')} className={input} /></Veld>
          <Veld label="Aktenummer"><input value={v.nummer ?? ''} onChange={zet('nummer')} className={input} /></Veld>
          {koppelingen.sharepoint
            ? <Veld label="Getekende akte (PDF, max. 25 MB)"><input type="file" accept="application/pdf" onChange={(e) => setV((x) => ({ ...x, bestand: e.target.files?.[0] ?? null }))} className="text-sm" /></Veld>
            : <Veld label="Link naar de akte in het archief (optioneel)"><input value={v.link ?? ''} onChange={zet('link')} className={input} placeholder="https://…" /></Veld>}
        </div>
        <button disabled={bezig} onClick={stuurAkte} className={primair}>Akte vastleggen</button>
      </>
    ),
    vervolg_besluit: (
      <>
        {terug && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{terug.tekst}</p>}
        <p className="text-sm text-gray-600">Contract {a.nummer} loopt {proces.eindDatum ? `af op ${new Date(proces.eindDatum).toLocaleDateString('nl-NL')}` : 'zonder einddatum'}. Beslispunt: <strong>verlengen of beëindigen?</strong></p>
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <Veld label="Verlengen tot"><input type="date" value={v.einddatum ?? ''} onChange={zet('einddatum')} className={input} /></Veld>
            <Veld label={`Nieuwe prijs per m² (optioneel; nu ${proces.prijsPerM2 ?? '—'})`}><input type="number" step="any" value={v.prijsPerM2 ?? ''} onChange={zet('prijsPerM2')} className={input} /></Veld>
            <Veld label="Toelichting (optioneel)"><input value={v.toelichting ?? ''} onChange={zet('toelichting')} className={input} /></Veld>
            <button disabled={bezig} onClick={() => doe('verlengen')} className={primair}>Verlengen, naar Legal</button>
          </div>
          <div className="space-y-2">
            <Veld label="Beëindigen per"><input type="date" value={v.beeindigPer ?? ''} onChange={zet('beeindigPer')} className={input} /></Veld>
            <Veld label="Reden"><input value={v.reden ?? ''} onChange={zet('reden')} className={input} /></Veld>
            <button disabled={bezig} onClick={() => doe('beeindigen', { einddatum: v.beeindigPer })} className={secundair}>Beëindigen, naar Legal</button>
          </div>
        </div>
      </>
    ),
    vervolg_juridisch: b && (
      <>
        <p className="text-sm text-gray-600">Besluit van Commercie: <strong>{b.soort === 'verlengen' ? `verlengen tot ${b.einddatum}${b.prijsPerM2 != null ? `, € ${b.prijsPerM2} per m²` : ''}` : `beëindigen per ${b.einddatum} (${b.reden})`}</strong>. {b.soort === 'verlengen' ? 'Stel de verlengingsovereenkomst op en laat hem tekenen.' : 'Bevestig de beëindiging aan de klant.'}</p>
        <div className="grid grid-cols-3 gap-4">
          <Veld label={b.soort === 'verlengen' ? 'Datum ondertekening' : 'Datum opzegging of bevestiging'}><input type="date" value={v.datum ?? ''} onChange={zet('datum')} className={input} /></Veld>
          <Veld label="Kenmerk (optioneel)"><input value={v.kenmerk ?? ''} onChange={zet('kenmerk')} className={input} /></Veld>
          <Veld label="Link naar het document (optioneel)"><input value={v.link ?? ''} onChange={zet('link')} className={input} placeholder="https://…" /></Veld>
        </div>
        <button disabled={bezig} onClick={() => doe('vastgelegd')} className={primair}>{b.soort === 'verlengen' ? 'Verlenging getekend, naar Finance' : 'Beëindiging bevestigd, naar Finance'}</button>
        <Veld label="Besluit moet anders? (terug naar Commercie)"><textarea rows={2} value={v.toelichting ?? ''} onChange={zet('toelichting')} className={input} /></Veld>
        <button disabled={bezig} onClick={() => doe('terug')} className={secundair}>Terug naar Commercie</button>
      </>
    ),
    vervolg_finance: b && (
      <>
        <p className="text-sm text-gray-600">Verwerk het besluit in het contract. {b.soort === 'verlengen' ? `De einddatum wordt ${b.einddatum}${b.prijsPerM2 != null ? ` en de prijs € ${b.prijsPerM2} per m²` : ''}; de facturatie loopt door.` : `De einddatum en de laatste factuurdatum worden ${b.einddatum}; daarna wordt niet meer gefactureerd.`} Alles komt in de wijzigingshistorie.</p>
        <button disabled={bezig} onClick={() => doe('verwerken')} className={primair}>Facturatie aanpassen</button>
      </>
    ),
    debiteur: wachtOpUnit4 ? (
      <>
        <div className="flex items-start gap-2 rounded-lg bg-cyan-50 px-3 py-2 text-sm text-cyan-900">
          <Clock className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Aanvraag nieuwe debiteur <strong>{da.naam}</strong> staat bij Unit4 (aanvraag {da.id}). Het proces gaat verder zodra Unit4 het debiteurnummer terugmeldt.{demo && <> Afhandelen in de <Link href="/unit4#debiteuren" className="underline">Unit4-simulatie</Link>.</>}</span>
        </div>
        <div className="grid grid-cols-2 gap-4 items-end">
          <Veld label="Zonder koppeling: debiteurnummer dat Finance in Unit4 heeft aangemaakt"><input value={v.debiteurnummer ?? ''} onChange={zet('debiteurnummer')} className={input} /></Veld>
          <div><button disabled={bezig} onClick={() => doe('ingevoerd')} className={secundair}>Debiteurnummer vastleggen</button></div>
        </div>
      </>
    ) : (
      <>
        <p className="text-sm text-gray-600">Bestaat de klant al als debiteur in Unit4? Zo niet, vraag de debiteur aan; Unit4 meldt het nieuwe debiteurnummer terug. <span className="text-orange-700">Wie de debiteur in Unit4 aanmaakt en goedkeurt is nog in onderzoek.</span></p>
        {da?.status === 'afgewezen' && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">Unit4 wees de aanvraag voor {da.naam} af: {da.reden}</p>}
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <Veld label="Bestaande debiteur (debiteurnummer)">
              <input list="debiteuren" value={v.debiteurnummer ?? a.debiteurnummer ?? ''} onChange={zet('debiteurnummer')} className={input} />
              <datalist id="debiteuren">{klanten.map((k) => <option key={k.debiteurnummer} value={k.debiteurnummer}>{k.name}</option>)}</datalist>
            </Veld>
            {suggesties.length > 0 && <p className="text-xs text-gray-500">Mogelijk: {suggesties.map((k) => `${k.debiteurnummer} ${k.name}`).join(' · ')}</p>}
            <button disabled={bezig} onClick={() => doe('bestaand', { debiteurnummer: v.debiteurnummer ?? a.debiteurnummer })} className={primair}>Debiteur bestaat</button>
          </div>
          <div className="space-y-2">
            <Veld label="Nieuwe debiteur: naam"><input value={v.naam ?? a.klant ?? ''} onChange={zet('naam')} className={input} /></Veld>
            <div className="grid grid-cols-2 gap-2">
              <Veld label="Adres"><input value={v.adres ?? ''} onChange={zet('adres')} className={input} /></Veld>
              <Veld label="Plaats"><input value={v.plaats ?? ''} onChange={zet('plaats')} className={input} /></Veld>
              <Veld label={a.land === 'BE' ? 'KBO-nummer' : 'KvK-nummer'}><input value={v.kvkKbo ?? ''} onChange={zet('kvkKbo')} className={input} /></Veld>
              <Veld label="E-mail facturen"><input value={v.email ?? ''} onChange={zet('email')} className={input} /></Veld>
            </div>
            <button disabled={bezig} onClick={() => doe('aanvragen', { naam: v.naam ?? a.klant })} className={secundair}>Debiteur aanvragen in Unit4</button>
          </div>
        </div>
      </>
    ),
    financieel: (
      <>
        <div className="grid grid-cols-3 gap-4">
          <Veld label="Contractwaarde per jaar (€)"><input type="number" step="any" value={v.contractWaarde ?? jaarwaarde} onChange={zet('contractWaarde')} className={input} /></Veld>
          <Veld label="Factuurperiode">
            <select value={v.factuurperiode ?? ''} onChange={zet('factuurperiode')} className={input}>
              <option value="">Kies…</option>
              {FACTUURPERIODES.map((f) => <option key={f}>{f}</option>)}
            </select>
          </Veld>
          <Veld label="BTW code">
            <select value={v.btwCode ?? ''} onChange={zet('btwCode')} className={input}>
              <option value="">Kies…</option>
              {btwCodes.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.description}{b.percentage != null ? ` (${b.percentage}%)` : ''}</option>)}
            </select>
          </Veld>
          <Veld label="Bankgarantie (€, optioneel)"><input type="number" step="any" value={v.bankgarantie ?? ''} onChange={zet('bankgarantie')} className={input} /></Veld>
          <Veld label={a.land === 'BE' ? 'Code contractnummer (letter of Romeins cijfer)' : 'Klantcode contractnummer (2–6 letters)'}>
            <input value={v.nummerCode ?? codeVoorstel} onChange={zet('nummerCode')} className={input} />
          </Veld>
          <Veld label="Verplichtingen (optioneel)"><input value={v.verplichtingen ?? ''} onChange={zet('verplichtingen')} className={input} /></Veld>
        </div>
        <button disabled={bezig} onClick={() => doe('vastleggen', { contractWaarde: v.contractWaarde ?? jaarwaarde, nummerCode: v.nummerCode ?? codeVoorstel })} className={primair}>Financiële gegevens vastleggen</button>
      </>
    ),
    factuurinfo: (
      <>
        <p className="text-sm text-gray-600">Controleer en zet de factuurinformatie klaar. Het portaal zet het contract daarna automatisch op actief, kent het contractnummer toe en zet nummer en link terug in CRM.</p>
        {g.financieel && (
          <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
            <div><dt className="text-xs text-gray-500">Debiteur</dt><dd>{g.debiteur?.debiteurnummer ?? 'nieuw (zonder nummer)'} {g.debiteur?.naam}</dd></div>
            <div><dt className="text-xs text-gray-500">Jaarwaarde</dt><dd>€ {g.financieel.contractWaarde}</dd></div>
            <div><dt className="text-xs text-gray-500">Factuur per</dt><dd>{g.financieel.factuurperiode}</dd></div>
            <div><dt className="text-xs text-gray-500">BTW</dt><dd>{g.financieel.btwCode}</dd></div>
            <div><dt className="text-xs text-gray-500">Nummer begint met</dt><dd>{g.financieel.nummerCode}</dd></div>
            <div><dt className="text-xs text-gray-500">Ondertekend</dt><dd>{g.handtekening === 'notaris' ? `Notaris, akte ${g.akte?.nummer}` : 'DocuSign'}</dd></div>
          </dl>
        )}
        <button disabled={bezig} onClick={() => doe('klaarzetten')} className={primair}>Factuurinformatie klaarzetten</button>
      </>
    ),
  }[proces.stap]

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Link href="/proces" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Terug naar het contractproces"><ArrowLeft className="w-5 h-5" /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{vervolg ? `Verlengen of beëindigen: ${a.nummer}` : a.onderwerp ?? 'Contractaanvraag'}</h1>
          <p className="text-sm text-gray-500">{dyn && <span className="mr-2 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">uit Dynamics 365</span>}{crm ? `${a.nummer} (CRM-simulatie)` : vervolg ? (a.onderwerp ?? 'Vervolgproces') : a.contractNummer ? 'Contractaanvraag' : `Contractaanvraag ${a.nummer}`} · {a.klant ?? 'klant onbekend'}{a.contractNummer && <> · contract <Link href={`/contracts/${a.contractId}`} className="text-blue-700 hover:underline">{a.contractNummer}</Link></>}</p>
        </div>
        {crm
          ? <Link href={`/crm?deal=${a.dealId}`} className="ml-auto inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">Deal in CRM <ExternalLink className="w-3.5 h-3.5" /></Link>
          : <Link href={`/contracts/${a.contractId}`} className="ml-auto inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">{a.contractNummer ? 'Contract' : 'Conceptcontract'} openen <ExternalLink className="w-3.5 h-3.5" /></Link>}
      </div>

      <ProcesDiagram huidig={proces.stap} bezocht={bezocht} handtekening={g.handtekening ?? null} zonderCrm={!crm && !dyn} flow={flowVan(proces.stap)} />

      <div className="grid grid-cols-3 gap-5">
        <div className="col-span-2 rounded-xl border border-gray-200 bg-white p-5 space-y-4">
          {proces.stap === 'vervolg_afgerond' ? (
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <h2 className="font-semibold text-gray-900">{b?.soort === 'verlengen' ? 'Contract verlengd' : 'Contract beëindigd'}</h2>
                <p className="text-sm text-gray-600">Contract <Link href={`/contracts/${a.contractId}`} className="text-blue-700 underline">{a.nummer}</Link> {b?.soort === 'verlengen' ? `loopt nu tot ${b.einddatum}` : `eindigt op ${b?.einddatum}; daarna wordt niet meer gefactureerd`}. Commercie en Legal hebben een melding gekregen; de wijzigingen staan in de historie van het contract.</p>
              </div>
            </div>
          ) : proces.stap === 'afgerond' ? (
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <h2 className="font-semibold text-gray-900">Contract actief</h2>
                {g.akte?.link && <p className="mb-1 text-sm"><a href={g.akte.link} target="_blank" rel="noreferrer" className="text-blue-700 underline">Akte {g.akte.nummer} in het archief</a></p>}
                {ds?.archief?.link && <p className="mb-1 text-sm"><a href={ds.archief.link} target="_blank" rel="noreferrer" className="text-blue-700 underline">Getekend contract in SharePoint</a></p>}
                <p className="text-sm text-gray-600">Contract <Link href={`/contracts/${a.contractId}`} className="text-blue-700 underline">{a.contractNummer}</Link> staat actief in het portaal en de facturatie loopt per {g.financieel?.factuurperiode?.toLowerCase()}.{crm ? <> Nummer en link staan bij de deal in <Link href="/crm" className="text-blue-700 underline">CRM</Link>;</> : ''} Commercie en Finance hebben een melding gekregen.</p>
                {dyn && (g.crmTerugmelding?.ok
                  ? <p className="mt-2 text-sm text-emerald-700">Contractnummer en link teruggezet bij de opportunity in Dynamics 365.</p>
                  : <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                      <span className="text-red-700">Terugmelden aan Dynamics 365 {g.crmTerugmelding ? `mislukt: ${g.crmTerugmelding.fout}` : 'nog niet gedaan'}</span>
                      <button disabled={bezig} onClick={() => doe('crm_terugmelden')} className={secundair}>Opnieuw proberen</button>
                    </div>)}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-md px-2 py-1 text-xs font-semibold ${ROLLEN[stap.rol].kop}`}>Taak voor: {ROLLEN[stap.rol].label}</span>
                <h2 className="font-semibold text-gray-900">{stap.label}</h2>
                <span className="text-xs text-gray-500">[{stap.systeem}]</span>
              </div>
              {tv && (
                <div className={`flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-xs ${tv.teLaat ? 'bg-red-50 text-red-900' : 'bg-gray-50 text-gray-700'}`}>
                  <Clock className="w-4 h-4" />
                  <span>Termijn {tv.code}: {tv.werkdagen} werkdagen{tv.vastgesteld ? '' : ' (aanname)'}, uiterlijk {new Date(tv.deadline).toLocaleDateString('nl-NL')}. {tv.teLaat ? `${Math.abs(tv.rest)} werkdag(en) te laat.` : `Nog ${tv.rest} werkdag(en).`}</span>
                  {geescaleerd ? <span className="font-semibold text-red-700">Geëscaleerd</span> : herinnerd ? <span className="font-semibold text-amber-700">Herinnering verstuurd</span> : null}
                  {demo && <button onClick={() => doe('termijn')} disabled={bezig} className="ml-auto rounded border border-gray-300 bg-white px-2 py-1 hover:bg-gray-100">Termijn laten verstrijken (simulatie)</button>}
                </div>
              )}
              {taak}
            </>
          )}
          {fout && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{fout}</div>}
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-gray-800 mb-3">Logboek</h3>
          <ol className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {[...proces.gebeurtenissen].reverse().map((e) => {
              const S = SOORT[e.soort] ?? SOORT.stap
              return (
                <li key={e.id} className="flex gap-2 text-xs">
                  <S.icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${S.cls}`} />
                  <div>
                    <p className="text-gray-800">{e.tekst}</p>
                    <p className="text-gray-400">{tijd(e.at)}{e.door && e.door !== 'systeem' ? ` · ${e.door}` : e.door === 'systeem' ? ' · automatisch' : ''}</p>
                    {e.verzondenOp && <p className="text-emerald-700">E-mail verstuurd aan {e.aan}</p>}
                    {e.mailFout && <p className="text-red-600">Niet gemaild: {e.mailFout}</p>}
                    {e.teamsOp && <p className="text-emerald-700">In Teams geplaatst</p>}
                    {e.teamsFout && <p className="text-red-600">Niet in Teams: {e.teamsFout}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </div>
  )
}
