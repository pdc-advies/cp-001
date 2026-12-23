'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function Nav({ demo = false }) {
  const path = usePathname()
  const link = (href, label, sim = false) => (
    <Link
      href={href}
      className={`px-2.5 py-1.5 text-sm font-medium rounded-md whitespace-nowrap transition-colors ${
        path === href || (href !== '/' && path.startsWith(href))
          ? 'bg-blue-50 text-blue-700'
          : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
      }`}
    >
      {label}
      {sim && <sup className="ml-0.5 text-[9px] font-semibold uppercase text-gray-400">sim</sup>}
    </Link>
  )
  return (
    <nav className="flex items-center gap-0.5 ml-4">
      {link('/', 'Contracten')}
      {link('/customers', 'Klanten')}
      {link('/kaart', 'Kaart')}
      {link('/btw-codes', 'BTW Codes')}
      {link('/indexatie', 'Indexatie')}
      {demo && link('/facturatie', 'Facturatie')}
      {demo && link('/unit4', 'Unit4', true)}
      {demo && link('/koppelingen', 'Koppelingen')}
      {demo && link('/crm', 'CRM', true)}
      {demo && link('/proces', 'Contractproces')}
      {link('/requirements', 'Requirements')}
    </nav>
  )
}
