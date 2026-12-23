// Welke creditnota's en correctiefacturen horen bij welke factuur. Gedeeld door de factuurschermen en de server.

const round2 = (v) => Math.round(v * 100) / 100

// Het nummer uit Unit4, of onze eigen referentie zolang de factuur daar nog niet geboekt is
export const factuurNummer = (i) => i.unit4Number ?? `CP001-${i.id}`

// Redenen voor een handmatige creditnota op een contractfactuur
export const CREDIT_REDENEN = {
  onjuist: 'Onjuist gefactureerd',
  dubbel: 'Dubbel gefactureerd',
  beeindigd: 'Contract beëindigd of gewijzigd',
  coulance: 'Korting of coulance',
  anders: 'Anders',
}

export const isHandmatig = (i) => i.type === 'correctie' && Boolean(i.correctie?.handmatig)

// Een creditfactuur (aanslag) of een correctiefactuur (herberekening: nabetaling of creditnota)
export const isCorrectie = (i) => Boolean(i.creditOfId) || i.type === 'correctie'

// Per oorspronkelijke factuur het gecorrigeerde bedrag inclusief BTW: { [factuurId]: bedrag }
export function correctieBedragen(i) {
  if (i.creditOfId) return { [i.creditOfId]: i.total }
  if (i.type !== 'correctie') return {}
  const bedragen = Object.fromEntries((i.correctie?.originelen ?? []).map((id) => [id, 0]))
  for (const l of i.lines ?? []) {
    if (l.factuurId) bedragen[l.factuurId] = round2((bedragen[l.factuurId] ?? 0) + l.bedrag + (l.btw ?? 0))
  }
  return bedragen
}

// Wat van een factuur nog gecrediteerd kan worden, excl. BTW: het bedrag min alle correcties erop (concepten ook)
export function nogTeCrediteren(origineel, invoices) {
  let open = origineel.subtotal
  for (const c of invoices) {
    if (c.type !== 'correctie') continue
    for (const l of c.lines ?? []) if (l.factuurId === origineel.id) open += l.bedrag
  }
  return Math.max(0, round2(open))
}

/**
 * Koppelt facturen in beide richtingen.
 * Geeft een functie: relatie(id) → { corrigeert: [{ invoice, bedrag }], gecorrigeerdDoor: [{ invoice, bedrag }] }
 */
export function factuurRelaties(invoices) {
  const opId = new Map(invoices.map((i) => [i.id, i]))
  const corrigeert = new Map()
  const gecorrigeerdDoor = new Map()
  const voegToe = (map, id, item) => map.set(id, [...(map.get(id) ?? []), item])
  for (const c of invoices.filter(isCorrectie)) {
    for (const [id, bedrag] of Object.entries(correctieBedragen(c))) {
      const origineel = opId.get(Number(id))
      if (!origineel) continue
      voegToe(corrigeert, c.id, { invoice: origineel, bedrag })
      voegToe(gecorrigeerdDoor, origineel.id, { invoice: c, bedrag })
    }
  }
  return (id) => ({ corrigeert: corrigeert.get(id) ?? [], gecorrigeerdDoor: gecorrigeerdDoor.get(id) ?? [] })
}

// Totalen inclusief BTW: wat oorspronkelijk gefactureerd is, wat erbij en eraf kwam, en wat er per saldo overblijft.
// Concepten tellen niet mee: die zijn nog niet naar Unit4.
export function factuurSaldo(invoices) {
  const verstuurd = invoices.filter((i) => i.status !== 'aangemaakt')
  const som = (lijst) => round2(lijst.reduce((s, i) => s + i.total, 0))
  const correcties = verstuurd.filter(isCorrectie)
  return {
    gefactureerd: som(verstuurd.filter((i) => !isCorrectie(i))),
    nabetaald: som(correcties.filter((i) => i.total > 0)),
    gecrediteerd: som(correcties.filter((i) => i.total < 0)),
    netto: som(verstuurd),
  }
}
