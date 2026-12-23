// Resterende looptijd van een contract, gerekend in hele maanden vanaf vandaag
export const AFLOPEND_MAANDEN = 6

const dag = (d) => (d ? String(d instanceof Date ? d.toISOString() : d).slice(0, 10) : null)

export function resterend(endDate, vandaag = new Date()) {
  const eind = dag(endDate)
  if (!eind) return null
  const nu = dag(vandaag)
  if (eind < nu) return { verlopen: true, maanden: 0, tekst: 'verlopen' }
  const [ej, em, ed] = eind.split('-').map(Number)
  const [nj, nm, nd] = nu.split('-').map(Number)
  const maanden = (ej - nj) * 12 + (em - nm) - (ed < nd ? 1 : 0)
  const jaren = Math.floor(maanden / 12)
  const rest = maanden % 12
  const delen = [jaren && `${jaren} jaar`, rest && `${rest} ${rest === 1 ? 'maand' : 'maanden'}`].filter(Boolean)
  return { verlopen: false, maanden, tekst: delen.length ? `nog ${delen.join(' en ')}` : 'minder dan een maand' }
}

// Actief contract dat binnen het aantal maanden afloopt
export const loptAf = (c, maanden = AFLOPEND_MAANDEN, vandaag = new Date()) => {
  if (c.status !== 'active') return false
  const r = resterend(c.endDate, vandaag)
  return Boolean(r && !r.verlopen && r.maanden < maanden)
}
