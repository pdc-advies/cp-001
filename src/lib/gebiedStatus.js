// Kleur van een contractgebied op de kaart.
// Een verlopen contract (status verlopen, of nog actief maar de einddatum is voorbij) toont wat er met het gebied kan:
//   beschikbaar (oranje): vrij voor een nieuwe klant; standaard na afloop
//   gereserveerd (rood):  al toegezegd aan een (nieuwe) partij, maar het nieuwe contract is nog niet rond
export const VERVOLG_OPTIES = {
  beschikbaar: { label: 'Beschikbaar', uitleg: 'Vrij voor een nieuwe klant' },
  gereserveerd: { label: 'Gereserveerd', uitleg: 'Toegezegd, nieuw contract nog niet rond' },
}

export const KAART_STATUS = {
  active: { label: 'Actief', color: '#16a34a', dot: 'bg-green-600', badge: 'bg-green-50 text-green-700 ring-green-600/20', volgorde: 3 },
  draft: { label: 'Concept', color: '#facc15', dot: 'bg-yellow-400', badge: 'bg-yellow-50 text-yellow-800 ring-yellow-600/20', volgorde: 2 },
  beschikbaar: { label: 'Verlopen · beschikbaar', color: '#f97316', dot: 'bg-orange-500', badge: 'bg-orange-50 text-orange-700 ring-orange-600/20', volgorde: 1 },
  gereserveerd: { label: 'Verlopen · gereserveerd', color: '#dc2626', dot: 'bg-red-600', badge: 'bg-red-50 text-red-700 ring-red-600/20', volgorde: 1 },
}

const vandaag = () => new Date().toISOString().slice(0, 10)

// Verlopen = status verlopen, of status actief met een einddatum in het verleden
export const isVerlopen = (c, today = vandaag()) =>
  c.status === 'expired' || (c.status === 'active' && Boolean(c.endDate) && String(c.endDate).slice(0, 10) < today)

export function kaartStatus(c, today = vandaag()) {
  if (isVerlopen(c, today)) return c.vervolgStatus === 'gereserveerd' ? 'gereserveerd' : 'beschikbaar'
  return c.status === 'active' ? 'active' : 'draft'
}
