import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import ExcelJS from 'exceljs'
import { author } from '@/lib/authUser'
import { aangemaakt } from '@/lib/server/contractHistory'
import { normNummer } from '@/lib/contractNumbering'

function parseDate(val) {
  if (!val) return null
  if (val instanceof Date) return isNaN(val) ? null : val
  const s = String(val).trim()
  // MM/DD/YYYY
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return new Date(`${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`)
  const d = new Date(s)
  return isNaN(d) ? null : d
}

function parseNum(val) {
  if (val == null || val === '') return null
  const n = parseFloat(String(val).replace(',', '.').replace(/[^\d.-]/g, ''))
  return isNaN(n) ? null : n
}

function toStr(val) {
  if (val == null || val === '') return null
  const s = String(val).trim()
  return s === '' ? null : s
}

function mapStatus(val) {
  if (!val) return 'draft'
  const s = String(val).toLowerCase().trim()
  if (s === 'lopend' || s === 'vernieuwen') return 'active'
  if (s.startsWith('beindig') || s.startsWith('beëindig') || s.startsWith('beeindig')) return 'expired'
  return 'draft'
}

export async function POST(request) {
  try {
    const formData = await request.formData()
    const file = formData.get('file')
    if (!file) return NextResponse.json({ error: 'Geen bestand meegegeven' }, { status: 400 })

    const buffer = Buffer.from(await file.arrayBuffer())
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.worksheets[0]

    // Build header→column index map from row 3
    const colMap = {}
    sheet.getRow(3).eachCell((cell, col) => {
      if (cell.value) colMap[String(cell.value).trim()] = col
    })

    const get = (row, key) => {
      const col = colMap[key]
      return col ? row.getCell(col).value : null
    }

    const rows = []
    for (let i = 4; i <= sheet.rowCount; i++) {
      const row = sheet.getRow(i)
      const entityCode = toStr(get(row, 'entity code'))
      if (!entityCode || entityCode === 'Total') continue

      const startDate = parseDate(get(row, '22VAN'))
      if (!startDate) continue

      const m2 = parseNum(get(row, '73OPP'))
      const fixedPrice = parseNum(get(row, '74Q')) === 1
      const pricePerM2 = fixedPrice ? null : parseNum(get(row, '77PRIJS'))
      const contractValue = fixedPrice
        ? parseNum(get(row, '77PRIJS'))
        : (m2 != null && pricePerM2 != null ? m2 * pricePerM2 : null)

      const oms = [get(row, '61OMS'), get(row, '62OMS2'), get(row, '63OMS3')]
        .map(toStr).filter(Boolean).join(' | ')

      const notes = [
        get(row, '95AT1'), get(row, '96AT2'), get(row, '97AT3'),
        get(row, '98AT4'), get(row, '99AT5')
      ].map(toStr).filter(Boolean).join('\n')

      const debiteurnummer = toStr(get(row, '40DEB'))
      const bixRaw = get(row, '82BIX')
      const baseIndexYear = bixRaw ? (parseInt(String(bixRaw)) || null) : null

      rows.push({
        contractNumber: entityCode,
        customerName: debiteurnummer ?? entityCode,
        kostenplaats: toStr(get(row, '71KPL')),
        description: oms || null,
        startDate,
        endDate: parseDate(get(row, '23TOT')),
        contractValue,
        m2,
        pricePerM2,
        fixedPrice,
        basePricePerM2: parseNum(get(row, '81BP')),
        baseIndexYear,
        indexSeries: toStr(get(row, '80RKS')),
        contractType: toStr(get(row, '10SRT')),
        invoiceFrequency: toStr(get(row, '20FREQ')),
        manager: toStr(get(row, '21MGR')),
        invoiceStartDate: parseDate(get(row, '24VANFC')),
        invoiceEndDate: parseDate(get(row, '25TOTFC')),
        debiteurnummer,
        kadastrale: toStr(get(row, '51KAD')),
        grootboekNieuw: toStr(get(row, '70GBK')),
        btwCode: toStr(get(row, '72BTW')),
        invoiceRef: toStr(get(row, '60REF')),
        status: mapStatus(get(row, '11STAT')),
        notes: notes || null,
      })
    }

    // De import maakt alleen nieuwe contracten. Een nummer dat al bestaat (of twee keer in het bestand staat) wordt overgeslagen,
    // net als bij handmatig aanmaken: contractnummers zijn uniek, ongeacht hoofdletters en spaties.
    const bestaand = new Set((await prisma.contract.findMany({ select: { contractNumber: true } })).map((c) => normNummer(c.contractNumber)))
    const nieuweRijen = []
    const overgeslagen = []
    for (const r of rows) {
      const n = normNummer(r.contractNumber)
      if (bestaand.has(n)) { overgeslagen.push(r.contractNumber); continue }
      bestaand.add(n)
      nieuweRijen.push(r)
    }

    const user = author(request)
    const created = await prisma.$transaction(async (tx) => {
      const nieuw = await tx.contract.createManyAndReturn({ data: nieuweRijen, select: { id: true, contractNumber: true } })
      await tx.contractChange.createMany({ data: nieuw.map((c) => aangemaakt(c, 'import', user)) })
      return nieuw.length
    })
    return NextResponse.json({ created, skipped: overgeslagen.length, skippedNumbers: overgeslagen.slice(0, 20) })
  } catch (err) {
    console.error('Import error', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
