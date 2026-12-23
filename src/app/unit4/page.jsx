import { notFound } from 'next/navigation'
import { isDemo } from '@/lib/demo'
import Unit4Client from '@/components/Unit4Client'
import Unit4DebiteurAanvragen from '@/components/Unit4DebiteurAanvragen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Unit4 (simulatie) · Contractenportaal' }

export default function Unit4Page() {
  if (!isDemo()) notFound()
  return (
    <div className="space-y-5">
      <Unit4Client />
      <Unit4DebiteurAanvragen />
    </div>
  )
}
