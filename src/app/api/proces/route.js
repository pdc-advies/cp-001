import { NextResponse } from 'next/server'
import { author } from '@/lib/authUser'
import { ProcesFout, startAanvraag, verstuurMeldingen } from '@/lib/server/proces'
import { basisUrl } from '@/lib/server/mail'

export const dynamic = 'force-dynamic'

const tekst = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim())
const getal = (v) => (v == null || v === '' ? null : Number(v))
const datum = (v) => (v ? new Date(v) : null)

// Nieuwe contractaanvraag (MVP): conceptcontract + contractproces bij Commercie. Onvolledig mag; de
// verplichte gegevens worden gecontroleerd als de aanvraag naar Legal gaat.
export async function POST(request) {
  const b = await request.json()
  const velden = {
    customerName: tekst(b.customerName) ?? '',
    debiteurnummer: tekst(b.debiteurnummer),
    description: tekst(b.description),
    kadastrale: tekst(b.kadastrale),
    contractType: tekst(b.contractType),
    fixedPrice: Boolean(b.fixedPrice),
    m2: getal(b.m2),
    pricePerM2: b.fixedPrice ? null : getal(b.pricePerM2),
    contractValue: b.fixedPrice ? getal(b.contractValue) : null,
    startDate: datum(b.startDate),
    endDate: datum(b.endDate),
  }
  for (const k of ['m2', 'pricePerM2', 'contractValue']) if (velden[k] != null && !(velden[k] > 0)) return NextResponse.json({ error: 'Bedragen en oppervlakte moeten groter zijn dan 0' }, { status: 400 })
  if (!velden.startDate || isNaN(velden.startDate)) return NextResponse.json({ error: 'Vul de startdatum in (nodig voor het contract)' }, { status: 400 })
  if (velden.endDate && (isNaN(velden.endDate) || velden.endDate <= velden.startDate)) return NextResponse.json({ error: 'De einddatum moet na de startdatum liggen' }, { status: 400 })
  try {
    const p = await startAanvraag(velden, b.land, author(request))
    await verstuurMeldingen(p.id, basisUrl(request))
    return NextResponse.json({ id: p.id, contractId: p.contractId }, { status: 201 })
  } catch (e) {
    if (e instanceof ProcesFout) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }
}
