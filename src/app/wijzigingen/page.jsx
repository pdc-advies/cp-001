import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import WijzigingenClient from '@/components/WijzigingenClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Wijzigingen · Contractenportaal' }

// Nieuwe, gewijzigde en verwijderde contracten, over alle contracten heen
export default async function WijzigingenPage() {
  const changes = await prisma.contractChange.findMany({ orderBy: [{ changedAt: 'desc' }, { id: 'desc' }], take: 2000 })
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/" className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg" title="Naar contracten"><ArrowLeft className="w-5 h-5" /></Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Wijzigingen</h1>
          <p className="text-sm text-gray-500">Elke wijziging aan een contract, per veld: wie, wat, wanneer en via welk scherm. De laatste 2000.</p>
        </div>
      </div>
      <WijzigingenClient changes={JSON.parse(JSON.stringify(changes))} />
    </div>
  )
}
