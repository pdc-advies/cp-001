import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { author } from '@/lib/authUser'
import { wijzigMetHistorie } from '@/lib/server/contractHistory'
import { KLANTWIJZIGING_REDENEN, klantwijzigingTekst } from '@/lib/klantwijziging'

export const dynamic = 'force-dynamic'

// Klant van een contract wijzigen (overdracht, correctie of eerste koppeling).
// Wijzigt het debiteurnummer en legt de wijziging vast als notitie bij het contract, in één transactie.
// body: { debiteurnummer, reden: 'overdracht' | 'correctie' | 'koppeling', ingangsdatum?: 'YYYY-MM-DD', toelichting? }
export async function POST(request, { params }) {
  try {
    const id = parseInt((await params).id)
    const body = await request.json()
    const reden = KLANTWIJZIGING_REDENEN[body.reden]
    if (!reden || reden.toekomst) return NextResponse.json({ error: 'Kies een geldige reden' }, { status: 400 })
    if (reden.datum && !/^\d{4}-\d{2}-\d{2}$/.test(body.ingangsdatum ?? '')) {
      return NextResponse.json({ error: 'Vul de ingangsdatum in' }, { status: 400 })
    }

    const [contract, nieuw] = await Promise.all([
      prisma.contract.findUnique({ where: { id } }),
      prisma.customer.findUnique({ where: { debiteurnummer: String(body.debiteurnummer ?? '') } }),
    ])
    if (!contract) return NextResponse.json({ error: 'Contract niet gevonden' }, { status: 404 })
    if (!nieuw) return NextResponse.json({ error: 'Klant niet gevonden' }, { status: 400 })
    if (nieuw.debiteurnummer === contract.debiteurnummer) {
      return NextResponse.json({ error: 'Dit is al de klant van het contract' }, { status: 400 })
    }
    const oud = contract.debiteurnummer
      ? await prisma.customer.findFirst({ where: { OR: [{ debiteurnummer: contract.debiteurnummer }, { debiteurnummerOud: contract.debiteurnummer }] } })
      : null

    const text = klantwijzigingTekst({
      reden: body.reden,
      ingangsdatum: body.ingangsdatum,
      van: contract.debiteurnummer ? { debiteurnummer: contract.debiteurnummer, name: oud?.name } : null,
      naar: nieuw,
      toelichting: body.toelichting,
    })
    let note
    const updated = await wijzigMetHistorie(
      id,
      { debiteurnummer: nieuw.debiteurnummer, customerName: nieuw.name },
      { bron: 'klantwijziging', user: author(request) },
      (tx) => [tx.contractNote.create({ data: { contractId: id, text, author: author(request) } }).then((n) => { note = n })],
    )
    return NextResponse.json({ contract: updated, note })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
