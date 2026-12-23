import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { VERVOLG_OPTIES } from '@/lib/gebiedStatus'
import { author } from '@/lib/authUser'
import { contractFout, extraVelden } from '@/lib/server/contracts'
import { verwijderd, wijzigMetHistorie } from '@/lib/server/contractHistory'

export async function PUT(request, { params }) {
  try {
    const id = parseInt(params.id)
    const body = await request.json()
    const fout = await contractFout(body, id)
    if (fout) return NextResponse.json({ error: fout }, { status: fout.includes('bestaat al') ? 409 : 400 })
    const contract = await wijzigMetHistorie(id, {
        ...extraVelden(body),
        contractNumber: String(body.contractNumber).trim(),
        // Een lege naam overschrijft de bestaande niet (undefined = ongewijzigd)
        customerName: String(body.customerName ?? '').trim() || undefined,
        kostenplaats: body.kostenplaats ?? null,
        description: body.description ?? null,
        startDate: new Date(body.startDate),
        endDate: body.endDate ? new Date(body.endDate) : null,
        contractValue: body.contractValue ?? null,
        m2: body.m2 ?? null,
        pricePerM2: body.pricePerM2 ?? null,
        priceIndex: body.priceIndex ?? null,
        basePricePerM2: body.basePricePerM2 ?? null,
        baseIndexYear: body.baseIndexYear ?? null,
        indexSeries: body.indexSeries ?? null,
        contractType: body.contractType ?? null,
        invoiceFrequency: body.invoiceFrequency ?? null,
        manager: body.manager ?? null,
        invoiceStartDate: body.invoiceStartDate ? new Date(body.invoiceStartDate) : null,
        invoiceEndDate: body.invoiceEndDate ? new Date(body.invoiceEndDate) : null,
        debiteurnummer: body.debiteurnummer ?? null,
        kadastrale: body.kadastrale ?? null,
        grootboekNieuw: body.grootboekNieuw ?? null,
        grootboekOud: body.grootboekOud ?? null,
        btwCode: body.btwCode ?? null,
        invoiceRef: body.invoiceRef ?? null,
        fixedPrice: body.fixedPrice ?? false,
        status: body.status || 'draft',
        indexatie: 'indexatie' in body ? Boolean(body.indexatie) : undefined,
        // Alleen als meegestuurd (undefined laat Prisma ongemoeid)
        vervolgStatus: 'vervolgStatus' in body ? vervolg(body.vervolgStatus) : undefined,
        gereserveerdVoor: 'gereserveerdVoor' in body ? tekst(body.gereserveerdVoor) : undefined,
        notes: body.notes ?? null,
        kadastraalInkomen: num(body.kadastraalInkomen),
        ovGemeente: body.ovGemeente || null,
        ovProvincie: body.ovProvincie || null,
        ovOpcentiemenGemeente: num(body.ovOpcentiemenGemeente),
        ovOpcentiemenProvincie: num(body.ovOpcentiemenProvincie),
        wozWaarde: num(body.wozWaarde),
        ozbTarief: num(body.ozbTarief),
      }, { bron: 'formulier', user: author(request) })
    return NextResponse.json(contract)
  } catch (err) {
    if (err.code === 'P2025') {
      return NextResponse.json({ error: 'Contract niet gevonden' }, { status: 404 })
    }
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

const num = (v) => (v === '' || v == null ? null : Number(v))
const vervolg = (v) => (v in VERVOLG_OPTIES ? v : null)
const tekst = (v) => (v == null ? null : String(v).trim() || null)

// Gedeeltelijke update vanuit de kaart en facturatie: alleen deze velden, de rest blijft ongemoeid
const PATCH_FIELDS = {
  status: (v) => v || 'draft',
  contractType: (v) => v || null,
  startDate: (v) => new Date(v),
  endDate: (v) => (v ? new Date(v) : null),
  m2: num,
  kadastrale: (v) => v || null,
  description: (v) => v || null,
  pricePerM2: num,
  contractValue: num,
  fixedPrice: Boolean,
  indexatie: Boolean,
  invoiceFrequency: (v) => v || null,
  btwCode: (v) => v || null,
  kadastraalInkomen: num,
  ovGemeente: (v) => v || null,
  ovProvincie: (v) => v || null,
  ovOpcentiemenGemeente: num,
  ovOpcentiemenProvincie: num,
  wozWaarde: num,
  ozbTarief: num,
  vervolgStatus: vervolg,
  gereserveerdVoor: tekst,
}

export async function PATCH(request, { params }) {
  try {
    const id = parseInt(params.id)
    const body = await request.json()
    const data = {}
    for (const [field, convert] of Object.entries(PATCH_FIELDS)) {
      if (field in body) data[field] = convert(body[field])
    }
    if ('startDate' in data && isNaN(data.startDate)) {
      return NextResponse.json({ error: 'Startdatum is verplicht' }, { status: 400 })
    }
    for (const [field, value] of Object.entries(data)) {
      if (typeof value === 'number' && isNaN(value)) {
        return NextResponse.json({ error: `${field} moet een getal zijn` }, { status: 400 })
      }
    }
    const contract = await wijzigMetHistorie(id, data, { bron: 'kaart', user: author(request) })
    return NextResponse.json(contract)
  } catch (err) {
    if (err.code === 'P2025') {
      return NextResponse.json({ error: 'Contract niet gevonden' }, { status: 404 })
    }
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(request, { params }) {
  try {
    const id = parseInt(params.id)
    const contract = await prisma.contract.findUnique({ where: { id }, select: { id: true, contractNumber: true } })
    if (!contract) return NextResponse.json({ error: 'Contract niet gevonden' }, { status: 404 })
    await prisma.$transaction([
      prisma.contract.delete({ where: { id } }),
      prisma.contractChange.create({ data: verwijderd(contract, author(request)) }),
    ])
    return new Response(null, { status: 204 })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
