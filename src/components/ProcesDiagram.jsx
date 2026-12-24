import { Check, Clock, Mail } from 'lucide-react'
import { BANEN, ROLLEN, STAPPEN, isEinde } from '@/lib/proces/definitie'

const MELDING = new Set(['juridisch', 'ontbrekend', 'beoordelen', 'notaris', 'debiteur', 'crmlink', 'vervolg_besluit', 'vervolg_juridisch', 'vervolg_finance', 'vervolg_afgerond'])

// Swimlane-weergave van het BPMN-schema: banen per afdeling, stappen op volgorde van links naar rechts.
// huidig: stap waar het proces nu staat; bezocht: stappen die al doorlopen zijn
// flow: 'nieuw' (contractaanvraag) of 'vervolg' (verlengen of beëindigen)
export default function ProcesDiagram({ huidig = null, bezocht = [], handtekening = null, zonderCrm = false, flow = 'nieuw' }) {
  const stappen = Object.entries(STAPPEN).filter(([, s]) => (s.flow ?? 'nieuw') === flow)
  const KOLOMMEN = Math.max(...stappen.map(([, s]) => s.kolom))
  const gezien = new Set(bezocht)
  const klaar = isEinde(huidig)
  const toestand = (key) => {
    if (key === huidig && !klaar) return 'nu'
    if (gezien.has(key) || (klaar && key === huidig)) return 'klaar'
    // Na de keuze voor de soort ondertekening valt de andere route af
    if (handtekening && (key === 'docusign' || key === 'notaris') && key !== handtekening) return 'vervalt'
    // Contractaanvraag in het portaal: de CRM-stappen doen (nog) niet mee
    if (zonderCrm && (key === 'onderhandelen' || key === 'crmlink')) return 'vervalt'
    return 'open'
  }
  const stijl = {
    nu: 'bg-white border-blue-500 ring-2 ring-blue-400 shadow-md',
    klaar: 'bg-emerald-50 border-emerald-300',
    vervalt: 'bg-white/60 border-dashed border-gray-300 opacity-50',
    open: 'bg-white border-gray-300',
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <div
        className={`grid ${flow === 'vervolg' ? 'min-w-[640px]' : 'min-w-[1180px]'}`}
        style={{ gridTemplateColumns: `124px repeat(${KOLOMMEN}, minmax(88px, 1fr))`, gridTemplateRows: `repeat(${BANEN.length}, minmax(116px, auto))` }}
      >
        {BANEN.map((baan, r) => (
          <div key={baan} className="contents">
            <div className={`${ROLLEN[baan].kop} border-b border-white px-3 flex items-center text-xs font-semibold`} style={{ gridRow: r + 1, gridColumn: 1 }}>
              {baan === 'legal' ? 'Legal (en notaristraject)' : ROLLEN[baan].label}
            </div>
            <div className={`${ROLLEN[baan].kleur} border-b`} style={{ gridRow: r + 1, gridColumn: `2 / ${KOLOMMEN + 2}` }} />
          </div>
        ))}
        {stappen.map(([key, s]) => {
          const t = toestand(key)
          return (
            <div key={key} className="relative z-10 p-1 flex items-center min-w-0" style={{ gridRow: BANEN.indexOf(s.baan) + 1, gridColumn: s.kolom + 1 }}>
              <div className={`relative w-full rounded-xl border px-2 py-2 text-center ${s.einde ? 'rounded-full' : ''} ${stijl[t]}`}>
                {s.onderzoek && <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-orange-500 px-1.5 text-[9px] font-semibold text-white">In onderzoek</span>}
                {t === 'nu' && <span className="absolute -top-2 right-1 rounded bg-blue-600 px-1.5 text-[9px] font-semibold text-white">NU</span>}
                <p lang="nl" className="text-[11px] leading-tight font-medium text-gray-800 hyphens-auto [overflow-wrap:anywhere]">{s.label}</p>
                <p className="mt-1 text-[10px] text-gray-500">[{s.systeem}]</p>
                {s.extern && <p className="text-[10px] text-gray-400 italic">{s.extern}</p>}
                <div className="mt-1 flex items-center justify-center gap-1.5">
                  {t === 'klaar' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                  {s.termijn && <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-1.5 text-[10px] font-semibold text-orange-700"><Clock className="w-2.5 h-2.5" />{s.termijn}</span>}
                  {MELDING.has(key) && <Mail className="w-3 h-3 text-orange-500" title="Melding via Teams en e-mail" />}
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-4 border-t border-gray-100 px-4 py-2 text-[11px] text-gray-500">
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border-2 border-blue-500" /> Huidige stap</span>
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-50" /> Doorlopen</span>
        <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-dashed border-gray-300" /> Vervalt (andere route gekozen)</span>
        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-orange-600" /> Termijn {flow === 'vervolg' ? 'T8–T10' : 'T1–T7'}</span>
        <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3 text-orange-500" /> Melding via Teams en e-mail</span>
        <span>{flow === 'vervolg' ? 'Legal kan terugsturen naar Commercie als het besluit moet veranderen.' : 'Stappen staan van links naar rechts op volgorde; terugsturen (aanvullen, aanpassen) gaat terug naar Legal.'}</span>
      </div>
    </div>
  )
}
