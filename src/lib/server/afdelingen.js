import { prisma } from '@/lib/prisma'
import { ROLLEN } from '@/lib/proces/definitie'

export const AFDELING_CODES = ['commercie', 'legal', 'finance', 'notaris']

// Alle afdelingen, met de standaardnamen voor afdelingen die nog niet zijn vastgelegd
export async function afdelingen(tx = prisma) {
  const rijen = await tx.afdeling.findMany()
  const per = Object.fromEntries(rijen.map((r) => [r.code, r]))
  return AFDELING_CODES.map((code) => per[code] ?? { code, naam: ROLLEN[code].label, email: null, emailLeidinggevende: null, teamsWebhook: null })
}

export const geldigEmail = (v) => !v || /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)
