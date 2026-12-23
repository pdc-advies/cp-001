import { prisma } from '@/lib/prisma'

// Velden die niet in de historie komen: techniek, geen inhoud
const NIET_BIJHOUDEN = new Set(['id', 'createdAt', 'updatedAt'])

// Waarde als tekst, zodat oud en nieuw vergelijkbaar en leesbaar opgeslagen worden
export function alsTekst(v) {
  if (v == null || v === '') return null
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') return String(v)
  return String(v).trim() || null
}

// Rijen voor contract_changes: één per veld dat verschilt tussen voor en na
export function verschillen(voor, na, { bron, user }) {
  const rijen = []
  for (const field of Object.keys(na)) {
    if (NIET_BIJHOUDEN.has(field)) continue
    const oud = alsTekst(voor[field])
    const nieuw = alsTekst(na[field])
    if (oud === nieuw) continue
    rijen.push({ contractId: na.id, contractNumber: na.contractNumber, field, oldValue: oud, newValue: nieuw, source: bron, changedBy: user })
  }
  return rijen
}

// Contract bijwerken en de gewijzigde velden vastleggen, in één transactie
export async function wijzigMetHistorie(id, data, { bron, user }, extra = () => []) {
  return prisma.$transaction(async (tx) => {
    const voor = await tx.contract.findUnique({ where: { id } })
    const na = await tx.contract.update({ where: { id }, data }) // gooit P2025 als het contract niet bestaat
    const rijen = verschillen(voor, na, { bron, user })
    if (rijen.length) await tx.contractChange.createMany({ data: rijen })
    for (const op of extra(tx, na)) await op
    return na
  })
}

export const aangemaakt = (c, bron, user) => ({
  contractId: c.id, contractNumber: c.contractNumber, field: '_aangemaakt', oldValue: null, newValue: c.contractNumber, source: bron, changedBy: user,
})

export const verwijderd = (c, user) => ({
  contractId: c.id, contractNumber: c.contractNumber, field: '_verwijderd', oldValue: c.contractNumber, newValue: null, source: 'verwijderd', changedBy: user,
})
