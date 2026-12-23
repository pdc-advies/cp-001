import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { author } from '@/lib/authUser'
import { contractFout, extraVelden } from '@/lib/server/contracts'
import { aangemaakt, verwijderd } from '@/lib/server/contractHistory'

export async function GET() {
  const contracts = await prisma.contract.findMany({
    orderBy: { id: 'desc' }
  })
  return NextResponse.json(contracts)
}

export async function POST(request) {
  try {
    const body = await request.json()
    const fout = await contractFout(body)
    if (fout) return NextResponse.json({ error: fout }, { status: fout.includes('bestaat al') ? 409 : 400 })
    const contract = await prisma.$transaction(async (tx) => {
      const c = await tx.contract.create({
      data: {
        ...extraVelden(body),
        contractNumber: String(body.contractNumber).trim(),
        customerName: body.customerName,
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
        btwCode: body.btwCode ?? null,
        invoiceRef: body.invoiceRef ?? null,
        fixedPrice: body.fixedPrice ?? false,
        indexatie: Boolean(body.indexatie),
        status: body.status || 'draft',
        notes: body.notes ?? null
      }
      })
      await tx.contractChange.create({ data: aangemaakt(c, 'formulier', author(request)) })
      return c
    })
    return NextResponse.json(contract, { status: 201 })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(request) {
  try {
    // Ook bij alles verwijderen blijft per contract vastgelegd wie het verwijderde
    const alle = await prisma.contract.findMany({ select: { id: true, contractNumber: true } })
    const [{ count }] = await prisma.$transaction([
      prisma.contract.deleteMany({ where: { id: { in: alle.map((c) => c.id) } } }),
      prisma.contractChange.createMany({ data: alle.map((c) => verwijderd(c, author(request))) }),
    ])
    return NextResponse.json({ deleted: count })
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
