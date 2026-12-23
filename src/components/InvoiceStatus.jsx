import Link from 'next/link'
import { factuurNummer } from '@/lib/invoiceRelations'

// Gedeeld door de factuurschermen
export const STATUS = {
  aangemaakt: { label: 'Concept', className: 'bg-gray-100 text-gray-700' },
  verzonden: { label: 'Verzonden naar Unit4', className: 'bg-amber-50 text-amber-800' },
  geboekt: { label: 'Geboekt', className: 'bg-blue-50 text-blue-700' },
  betaald: { label: 'Betaald', className: 'bg-green-50 text-green-700' },
  afgewezen: { label: 'Niet verstuurd: fout', className: 'bg-red-50 text-red-700' },
}

// Een concept waarvan de laatste verzending mislukte, telt als afgewezen
export const invoiceStatus = (i) => (i.status === 'aangemaakt' && i.sendError ? 'afgewezen' : i.status)

export const eur = (v) => new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(v ?? 0)
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')
export const fmtDateTime = (d) =>
  new Date(d).toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function StatusBadge({ status, invoice }) {
  const key = invoice ? invoiceStatus(invoice) : status
  const s = STATUS[key] ?? { label: key, className: 'bg-gray-100 text-gray-700' }
  const title = key === 'afgewezen' ? `Unit4: ${invoice.sendError}` : undefined
  return <span title={title} className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${s.className}`}>{s.label}</span>
}

export const invoiceKind = (i) =>
  i.creditOfId ? 'Creditfactuur'
    : i.type === 'belasting' ? 'Grondgebonden heffing'
      : i.type === 'correctie' ? (i.correctie?.handmatig ? 'Creditnota (handmatig)' : i.total < 0 ? 'Creditnota (correctie)' : 'Nabetaling (correctie)')
        : 'Contract'

// Het factuurnummer uit Unit4, met onze eigen referentie eronder. Unit4 kent het nummer toe bij het boeken.
export function InvoiceNumber({ invoice: i }) {
  return (
    <span className="block">
      {i.unit4Number
        ? <span className="font-medium text-gray-800 whitespace-nowrap">{i.unit4Number}</span>
        : <span className="text-xs text-gray-400">{i.status === 'aangemaakt' ? 'Nog niet verstuurd' : 'Volgt bij boeking in Unit4'}</span>}
      <span className="block text-xs text-gray-400">CP001-{i.id}</span>
    </span>
  )
}

const MAX_RELATIES = 4

// De koppeling tussen een factuur en haar creditnota's of correcties, in beide richtingen en aanklikbaar
export function InvoiceRelations({ relatie }) {
  const regel = (tekst, { invoice, bedrag }) => (
    <span key={`${tekst}-${invoice.id}`} className="block text-xs text-gray-500">
      {tekst} <Link href={`/facturen/${invoice.id}`} className="text-blue-700 hover:underline">{factuurNummer(invoice)}</Link>
      {tekst === 'Corrigeert' && ` (${invoice.periodLabel})`}: <span className={`tabular-nums ${bedrag < 0 ? 'text-red-700' : ''}`}>{eur(bedrag)}</span>
      {tekst !== 'Corrigeert' && invoice.status === 'aangemaakt' && ' (concept)'}
    </span>
  )
  const regels = [
    ...relatie.corrigeert.map((r) => regel('Corrigeert', r)),
    ...relatie.gecorrigeerdDoor.map((r) => regel(r.bedrag < 0 ? 'Creditnota' : 'Nabetaling', r)),
  ]
  if (!regels.length) return null
  return (
    <>
      {regels.slice(0, MAX_RELATIES)}
      {regels.length > MAX_RELATIES && <span className="block text-xs text-gray-400">en nog {regels.length - MAX_RELATIES}</span>}
    </>
  )
}
