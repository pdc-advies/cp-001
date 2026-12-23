import { AANVRAAG_VELDEN } from '@/lib/proces/definitie'

// Velden van een deal uit het CRM-formulier, opgeschoond; lege waarden worden null
export function dealVelden(body) {
  const d = {}
  for (const k of [...Object.keys(AANVRAAG_VELDEN), 'debiteurnummer']) {
    if (!(k in body)) continue
    const v = body[k] === '' || body[k] == null ? null : body[k]
    if (v == null) d[k] = null
    else if (k === 'm2' || k === 'prijsPerM2') d[k] = Number(v)
    else if (k === 'looptijdJaren') d[k] = parseInt(v)
    else if (k === 'startDatum') d[k] = new Date(v)
    else d[k] = String(v).trim() || null
  }
  for (const k of ['m2', 'prijsPerM2', 'looptijdJaren']) if (d[k] != null && !(d[k] > 0)) return { error: `${AANVRAAG_VELDEN[k]} moet groter zijn dan 0` }
  if (d.startDatum && isNaN(d.startDatum)) return { error: 'Ongeldige ingangsdatum' }
  if (d.land && !['NL', 'BE'].includes(d.land)) return { error: 'Kies Nederland of België' }
  return { data: d }
}
