import { prisma } from '@/lib/prisma'
import { STAPPEN, isEinde, isTaak } from '@/lib/proces/definitie'
import { werkdagenTussen } from '@/lib/werkdagen'

// Doorlooptijd per stap (PROC-13), uit het logboek: een stap loopt van "Stap gestart" tot de start van de
// volgende stap, of tot nu als het proces er nog staat. Alleen taken van afdelingen tellen mee.
export async function doorlooptijden(where = {}, t = {}) {
  const processen = await prisma.contractProces.findMany({
    where,
    select: {
      id: true, soort: true, stap: true, stapSinds: true, createdAt: true,
      gebeurtenissen: { where: { soort: 'stap', tekst: { startsWith: 'Stap gestart' } }, select: { stap: true, at: true }, orderBy: { id: 'asc' } },
    },
  })
  const nu = new Date()
  const stappen = []
  const totalen = []
  for (const p of processen) {
    const ev = p.gebeurtenissen
    ev.forEach((e, i) => {
      if (!isTaak(e.stap)) return
      const lopend = i === ev.length - 1 && !isEinde(p.stap)
      const eind = i < ev.length - 1 ? ev[i + 1].at : lopend ? nu : p.stapSinds
      const wd = Math.max(0, werkdagenTussen(e.at, eind))
      const termijn = t[e.stap]?.werkdagen ?? null
      stappen.push({ procesId: p.id, soort: p.soort, stap: e.stap, rol: STAPPEN[e.stap].rol, start: e.at.toISOString(), werkdagen: wd, lopend, teLaat: termijn != null && wd > termijn })
    })
    if (ev.length) totalen.push({ procesId: p.id, soort: p.soort, start: ev[0].at.toISOString(), afgerond: isEinde(p.stap), werkdagen: Math.max(0, werkdagenTussen(ev[0].at, isEinde(p.stap) ? p.stapSinds : nu)) })
  }
  return { stappen, totalen }
}
