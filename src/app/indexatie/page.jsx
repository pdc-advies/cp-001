import { isDemo } from '@/lib/demo'
import IndexatieClient from '@/components/IndexatieClient'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Indexatie · Contractenportaal' }

export default function IndexatiePage() {
  return <IndexatieClient demo={isDemo()} />
}
