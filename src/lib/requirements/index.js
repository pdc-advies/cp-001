import { STORIES } from './stories'
import { KOPPELINGEN, SCHERMEN } from './koppelingen'

export const STATUS_LABELS = {
  gerealiseerd: { label: 'Gerealiseerd', className: 'bg-green-50 text-green-700 ring-green-600/20' },
  deels: { label: 'Deels', className: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  niet: { label: 'Nog niet gebouwd', className: 'bg-gray-100 text-gray-600 ring-gray-500/20' },
  onduidelijk: { label: 'Onduidelijk', className: 'bg-gray-100 text-gray-600 ring-gray-500/20' },
}

// Alle stories met hun schermen; voorbeelden = { contract, factuur } voor de links
export function requirements(voorbeelden = {}) {
  const href = (h) => h.replace(':contract', voorbeelden.contract ?? '').replace(':factuur', voorbeelden.factuur ?? '')
  return STORIES.map(([id, titel, prio, status, thema]) => {
    const k = KOPPELINGEN[id] ?? {}
    const schermen = (k.waar ?? []).map((key) => {
      const s = SCHERMEN[key]
      const zonderVoorbeeld = (s.href.includes(':contract') && !voorbeelden.contract) || (s.href.includes(':factuur') && !voorbeelden.factuur)
      return { key, label: s.label, href: zonderVoorbeeld ? null : href(s.href) }
    })
    return { id, titel, prio, thema, status: k.status ?? status, demo: k.demo ?? null, mist: k.mist ?? null, schermen }
  })
}
