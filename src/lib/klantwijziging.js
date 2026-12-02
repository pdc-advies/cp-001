// Redenen om de klant van een contract te wijzigen. 'toekomst' = nog niet beschikbaar, wel getoond (uitgegrijsd).
export const KLANTWIJZIGING_REDENEN = {
  overdracht: {
    label: 'Overdracht van eigendom',
    uitleg: 'De grond of het recht gaat over naar een andere klant. Het contract loopt door op naam van de nieuwe klant.',
    datum: true,
  },
  correctie: {
    label: 'Correctie',
    uitleg: 'De verkeerde klant stond op het contract. Er verandert niets aan de afspraken.',
  },
  koppeling: {
    label: 'Klant koppelen',
    uitleg: 'Het contract had nog geen klant.',
    alleenZonderKlant: true,
  },
  splitsing: {
    label: 'Splitsing van de grond',
    uitleg: 'Een deel van het perceel gaat naar een nieuwe klant; het contract wordt in twee contracten gesplitst.',
    toekomst: true,
  },
  gedeeltelijk: {
    label: 'Gedeeltelijke overdracht',
    uitleg: 'Meerdere klanten op één contract, elk met een eigen aandeel.',
    toekomst: true,
  },
  gepland: {
    label: 'Overdracht vooruit plannen',
    uitleg: 'De wijziging gaat automatisch in op een datum in de toekomst; facturen tot die datum blijven bij de huidige klant.',
    toekomst: true,
  },
  fusie: {
    label: 'Fusie of naamswijziging van de klant',
    uitleg: 'Alle contracten van een klant in één keer overzetten naar een andere klant.',
    toekomst: true,
  },
}

export const KLANTWIJZIGING_PREFIX = 'Klantwijziging'

const datumNL = (s) => (s ? s.split('-').reverse().join('-') : '')
const klantLabel = (k) => (k ? `${k.debiteurnummer}${k.name ? ` ${k.name}` : ''}` : 'geen klant')

// Tekst van de notitie die bij elke wijziging wordt vastgelegd (ook terug te vinden op de klantkaart)
export function klantwijzigingTekst({ reden, ingangsdatum, van, naar, toelichting }) {
  const r = KLANTWIJZIGING_REDENEN[reden]
  const per = r?.datum && ingangsdatum ? ` per ${datumNL(ingangsdatum)}` : ''
  const extra = toelichting?.trim() ? `\nToelichting: ${toelichting.trim()}` : ''
  return `${KLANTWIJZIGING_PREFIX} (${r?.label.toLowerCase() ?? reden})${per}: ${klantLabel(van)} → ${klantLabel(naar)}${extra}`
}
