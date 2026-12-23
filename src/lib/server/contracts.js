import { prisma } from '@/lib/prisma'
import { normNummer } from '@/lib/contractNumbering'

// Een contractnummer is uniek, ongeacht hoofdletters en spaties eromheen
export async function nummerBezet(nummer, behalve = null) {
  const n = normNummer(nummer)
  if (!n) return null
  return prisma.contract.findFirst({
    where: { contractNumber: { equals: n, mode: 'insensitive' }, ...(behalve ? { id: { not: behalve } } : {}) },
    select: { id: true, contractNumber: true },
  })
}

const tekst = (v) => (v == null ? null : String(v).trim() || null)

// Controles die bij aanmaken en opslaan gelden. Geeft een foutmelding of null.
export async function contractFout(body, id = null) {
  const nummer = String(body.contractNumber ?? '').trim()
  if (!nummer) return 'Vul een contractnummer in'
  const bezet = await nummerBezet(nummer, id)
  if (bezet) return `Contractnummer ${bezet.contractNumber} bestaat al`
  if (body.onHold && !tekst(body.onHoldReason)) return 'Vul de reden in waarom de facturatie on hold staat'
  return null
}

// Velden van de quick wins, zoals ze in de database komen
export function extraVelden(body) {
  const afwijkend = Boolean(body.invoiceStartDate || body.invoiceEndDate)
  return {
    ...('onHold' in body ? { onHold: Boolean(body.onHold), onHoldReason: body.onHold ? tekst(body.onHoldReason) : null } : {}),
    ...('invoiceDateReason' in body || !afwijkend ? { invoiceDateReason: afwijkend ? tekst(body.invoiceDateReason) : null } : {}),
  }
}
