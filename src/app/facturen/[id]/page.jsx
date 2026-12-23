import { Fragment } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { isDemo } from '@/lib/demo'
import { AFZENDER, BELASTINGEN } from '@/lib/invoicing'
import { fmtIndex } from '@/lib/indexatie'
import { CREDIT_REDENEN, factuurNummer, factuurRelaties, nogTeCrediteren } from '@/lib/invoiceRelations'
import CreditForm from '@/components/CreditForm'
import { StatusBadge, eur, fmtDate, invoiceKind } from '@/components/InvoiceStatus'
import MessageList from '@/components/MessageList'
import PrintButton from '@/components/PrintButton'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Factuur · Contractenportaal' }

// Het factuurdocument zoals de klant het krijgt, plus de koppelingsberichten van deze factuur
export default async function InvoicePage({ params }) {
  if (!isDemo()) notFound()
  const id = parseInt((await params).id)
  const invoice = await prisma.invoice.findFirst({ where: { id } })
  if (!invoice) notFound()
  const [customer, messages, vanContract] = await Promise.all([
    invoice.debiteurnummer ? prisma.customer.findFirst({ where: { debiteurnummer: invoice.debiteurnummer } }) : null,
    prisma.interfaceMessage.findMany({ where: { invoiceId: id }, orderBy: { id: 'asc' } }),
    prisma.invoice.findMany({ where: { contractId: invoice.contractId } }),
  ])
  // Creditnota's en correcties horen altijd bij een factuur van hetzelfde contract
  const { corrigeert, gecorrigeerdDoor } = factuurRelaties(vanContract)(id)
  const nummerVan = Object.fromEntries(corrigeert.map((r) => [r.invoice.id, factuurNummer(r.invoice)]))
  // Concepten tellen pas mee als ze naar Unit4 zijn, net als in het overzicht op het contract
  const verstuurd = gecorrigeerdDoor.filter((r) => r.invoice.status !== 'aangemaakt')
  const netto = verstuurd.reduce((s, r) => s + r.bedrag, invoice.total)
  const correctie = invoice.type === 'correctie'
  const credit = Boolean(invoice.creditOfId) || (correctie && invoice.total < 0)
  const titel = correctie ? (credit ? 'Creditnota' : 'Factuur (nabetaling)') : credit ? 'Creditfactuur' : 'Factuur'
  const concept = invoice.status === 'aangemaakt' || invoice.status === 'verzonden'
  // Handmatig crediteren kan op een contractfactuur die Unit4 geboekt heeft en nog niet helemaal gecrediteerd is
  const contractFactuur = invoice.type === 'contract' && !invoice.creditOfId
  const open = contractFactuur ? nogTeCrediteren(invoice, vanContract) : 0
  const crediteerbaar = contractFactuur && ['geboekt', 'betaald'].includes(invoice.status) && !invoice.credited && open > 0
  const handmatig = invoice.correctie?.handmatig ? invoice.correctie : null

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex items-center gap-3 print:hidden">
        <Link href={`/contracts/${invoice.contractId}#facturatie`} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Naar het contract">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{titel} {invoice.unit4Number ?? `CP001-${invoice.id}`}</h1>
          <p className="text-sm text-gray-500">{invoice.contractNumber} · {invoice.periodLabel}</p>
        </div>
        <span className="ml-auto flex items-center gap-3">
          <StatusBadge invoice={invoice} />
          <PrintButton />
        </span>
      </div>

      {invoice.status === 'aangemaakt' && invoice.sendError && (
        <p className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 print:hidden">
          Versturen naar Unit4 mislukte op {fmtDate(invoice.sendFailedAt)}: {invoice.sendError}. De factuur is nog een concept en kan opnieuw verstuurd worden vanaf het contract of de pagina Facturatie.
        </p>
      )}

      {gecorrigeerdDoor.length > 0 && (
        <section className="bg-white rounded-xl border border-gray-200 p-5 print:hidden">
          <h2 className="text-sm font-semibold text-gray-800 mb-2">Creditnota&apos;s en correcties op deze factuur</h2>
          <table className="w-full text-sm">
            <tbody>
              {gecorrigeerdDoor.map(({ invoice: c, bedrag }) => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="py-2 pr-3"><Link href={`/facturen/${c.id}`} className="font-medium text-blue-700 hover:underline">{factuurNummer(c)}</Link></td>
                  <td className="py-2 pr-3 text-gray-600">{invoiceKind(c)}</td>
                  <td className="py-2 pr-3"><StatusBadge invoice={c} /></td>
                  <td className={`py-2 text-right tabular-nums ${bedrag < 0 ? 'text-red-700' : ''}`}>{eur(bedrag)}</td>
                </tr>
              ))}
              <tr className="font-semibold text-gray-900">
                <td colSpan={3} className="pt-2">Deze factuur na correctie, inclusief BTW{verstuurd.length < gecorrigeerdDoor.length && ' (zonder concepten)'}</td>
                <td className="pt-2 text-right tabular-nums">{eur(netto)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      {crediteerbaar && <CreditForm invoiceId={invoice.id} subtotal={invoice.subtotal} open={open} btwPct={invoice.lines[0]?.btwPct ?? 0} />}
      {contractFactuur && invoice.status === 'verzonden' && (
        <p className="text-xs text-gray-500 print:hidden">Crediteren kan zodra Unit4 deze factuur geboekt heeft.</p>
      )}

      <article className="relative bg-white rounded-xl border border-gray-200 p-10 text-sm text-gray-800 print:border-0 print:p-0">
        {concept && (
          <p className="absolute top-6 left-1/2 -translate-x-1/2 px-3 py-1 rounded-md bg-amber-50 text-amber-800 text-xs font-medium">
            Concept: het factuurnummer volgt bij boeking in Unit4
          </p>
        )}
        <div className="flex justify-between gap-8">
          <div className="pt-16">
            <p className="font-medium">{invoice.customerName}</p>
            {customer?.address && <p>{customer.address}</p>}
            {customer?.city && <p>{customer.city}</p>}
          </div>
          <div className="text-right text-xs text-gray-600">
            <p className="text-base font-semibold text-gray-900">{AFZENDER.naam}</p>
            {AFZENDER.adres.map((r) => <p key={r}>{r}</p>)}
            <p className="mt-2">IBAN {AFZENDER.iban}</p>
            <p>BTW {AFZENDER.btw} · KvK {AFZENDER.kvk}</p>
          </div>
        </div>

        <h2 className="mt-10 text-2xl font-semibold text-gray-900">{titel}</h2>
        <dl className="mt-4 grid grid-cols-[max-content_1fr_max-content_1fr] gap-x-6 gap-y-1 text-xs">
          <dt className="text-gray-500">Factuurnummer</dt><dd>{invoice.unit4Number ?? '—'}</dd>
          <dt className="text-gray-500">Debiteurnummer</dt><dd>{invoice.debiteurnummer ?? '—'}</dd>
          <dt className="text-gray-500">Factuurdatum</dt><dd>{fmtDate(invoice.invoiceDate)}</dd>
          <dt className="text-gray-500">Contract</dt><dd>{invoice.contractNumber}</dd>
          <dt className="text-gray-500">Vervaldatum</dt><dd>{credit ? '—' : fmtDate(invoice.dueDate)}</dd>
          <dt className="text-gray-500">Periode</dt><dd>{fmtDate(invoice.periodStart)} t/m {fmtDate(invoice.periodEnd)}</dd>
          {invoice.customerReference && (<><dt className="text-gray-500">Uw referentie</dt><dd className="col-span-3">{invoice.customerReference}</dd></>)}
          {invoice.type === 'belasting' && (
            <>
              <dt className="text-gray-500">Aanslag</dt>
              <dd className="col-span-3">
                {BELASTINGEN[invoice.taxType]?.label} aanslagjaar {invoice.taxYear}, ontvangen {fmtDate(invoice.taxReceivedAt)}{invoice.taxReference && `, nummer ${invoice.taxReference}`}
              </dd>
            </>
          )}
          {correctie && (
            <>
              <dt className="text-gray-500">Corrigeert</dt>
              <dd className="col-span-3">
                {corrigeert.map(({ invoice: g }, n) => (
                  <span key={g.id}>{n > 0 && ', '}<Link href={`/facturen/${g.id}`} className="text-blue-700 hover:underline print:text-inherit">{factuurNummer(g)}</Link> ({g.periodLabel})</span>
                ))}
                {handmatig && (
                  <span className="block text-gray-500">Reden: {CREDIT_REDENEN[handmatig.categorie] ?? handmatig.categorie}. {handmatig.toelichting}</span>
                )}
                {invoice.correctie.index && (
                  <span className="block text-gray-500">
                    Reden: {invoice.correctie.index.reeks} {invoice.correctie.index.peiljaar} is vastgesteld op {fmtIndex(invoice.correctie.index.nieuw)}
                    {invoice.correctie.index.oud != null && <> (gefactureerd met {fmtIndex(invoice.correctie.index.oud)}{invoice.correctie.index.oudStatus === 'voorlopig' && ', voorlopig'})</>}
                  </span>
                )}
              </dd>
            </>
          )}
          {invoice.creditOfId && corrigeert.map(({ invoice: g }) => (
            <Fragment key={g.id}>
              <dt className="text-gray-500">Crediteert</dt>
              <dd className="col-span-3">Factuur <Link href={`/facturen/${g.id}`} className="text-blue-700 hover:underline print:text-inherit">{factuurNummer(g)}</Link></dd>
            </Fragment>
          ))}
        </dl>

        <table className="mt-8 w-full">
          <thead>
            <tr className="text-xs text-gray-500 border-b border-gray-300">
              <th className="py-2 text-left font-medium">Omschrijving</th>
              <th className="py-2 text-right font-medium">Bedrag</th>
              <th className="py-2 text-right font-medium">BTW %</th>
              <th className="py-2 text-right font-medium">BTW</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l, n) => (
              <tr key={n} className="border-b border-gray-100">
                <td className="py-2 pr-4">
                  {l.omschrijving}
                  {nummerVan[l.factuurId ?? invoice.creditOfId] && <span className="block text-xs text-gray-500">Betreft factuur {nummerVan[l.factuurId ?? invoice.creditOfId]}</span>}
                </td>
                <td className="py-2 text-right tabular-nums">{eur(l.bedrag)}</td>
                <td className="py-2 text-right tabular-nums">{l.btwPct}%</td>
                <td className="py-2 text-right tabular-nums">{eur(l.btw)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 ml-auto w-64 space-y-1">
          <div className="flex justify-between"><span className="text-gray-500">Subtotaal</span><span className="tabular-nums">{eur(invoice.subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-gray-500">BTW</span><span className="tabular-nums">{eur(invoice.vatAmount)}</span></div>
          <div className="flex justify-between font-semibold border-t border-gray-300 pt-1"><span>Totaal</span><span className="tabular-nums">{eur(invoice.total)}</span></div>
        </div>

        <p className="mt-10 text-xs text-gray-600">
          {credit
            ? correctie ? 'Dit bedrag wordt verrekend met de genoemde facturen.' : 'Dit bedrag wordt verrekend met de oorspronkelijke factuur.'
            : `Wij verzoeken u ${eur(invoice.total)} vóór ${fmtDate(invoice.dueDate)} over te maken op ${AFZENDER.iban}, onder vermelding van het factuurnummer.`}
        </p>
        {invoice.status === 'betaald' && <p className="mt-2 text-xs text-green-700 print:hidden">Betaald op {fmtDate(invoice.paidAt)} (gemeld door Unit4).</p>}
      </article>

      <section className="bg-white rounded-xl border border-gray-200 p-5 print:hidden">
        <h2 className="text-sm font-semibold text-gray-800 mb-2">Koppeling met Unit4</h2>
        <MessageList messages={JSON.parse(JSON.stringify(messages))} />
      </section>
    </div>
  )
}
