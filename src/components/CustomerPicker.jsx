'use client'

import { useMemo, useState } from 'react'
import { Search, Check } from 'lucide-react'
import { searchRecords } from '@/lib/search'
import { customerSchema } from '@/lib/searchSchemas'

// Klant kiezen uit de klantenlijst: zoeken op nummer, naam of plaats
export default function CustomerPicker({ customers, value, onChange, exclude, autoFocus = false }) {
  const [query, setQuery] = useState('')
  const list = useMemo(
    () => searchRecords(customers.filter((c) => c.debiteurnummer !== exclude), query, customerSchema).map((r) => r.item).slice(0, 50),
    [customers, query, exclude]
  )
  return (
    <div className="border border-gray-300 rounded-lg overflow-hidden">
      <div className="relative border-b border-gray-200">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        <input
          type="text"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoek klant op nummer, naam of plaats…"
          className="w-full pl-9 pr-3 py-2 text-sm focus:outline-none"
        />
      </div>
      <ul className="max-h-56 overflow-auto divide-y divide-gray-100">
        {list.length === 0 && <li className="px-3 py-3 text-sm text-gray-400">Geen klanten gevonden</li>}
        {list.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onChange(c)}
              className={`w-full flex items-center gap-3 px-3 py-1.5 text-left text-sm ${value === c.debiteurnummer ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
            >
              <span className="font-mono text-xs text-gray-500 w-16 shrink-0">{c.debiteurnummer}</span>
              <span className="flex-1 min-w-0">
                <span className="block truncate font-medium text-gray-800">{c.name}</span>
                {c.city && <span className="block truncate text-xs text-gray-500">{[c.address, c.city].filter(Boolean).join(', ')}</span>}
              </span>
              {value === c.debiteurnummer && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
