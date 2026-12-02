// Maakt fictieve klanten aan voor elk debiteurnummer dat op een contract staat maar nog geen klant heeft.
// Alleen voor demo's: namen, adressen en e-mailadressen zijn verzonnen (e-mail op het gereserveerde domein .example).
// Bestaande klanten worden niet aangeraakt. Herhaalbaar: dezelfde code geeft altijd dezelfde klant.
//
// Gebruik:  CP_URL=https://… CP_AUTH=gebruiker:wachtwoord node scripts/fake-customers.mjs [--dry-run]

const BASE = process.env.CP_URL
const AUTH = process.env.CP_AUTH
const DRY = process.argv.includes('--dry-run')
if (!BASE || !AUTH) {
  console.error('Zet CP_URL en CP_AUTH (gebruiker:wachtwoord)')
  process.exit(1)
}
const headers = { Authorization: `Basic ${Buffer.from(AUTH).toString('base64')}`, 'Content-Type': 'application/json' }
const get = async (path) => {
  const res = await fetch(`${BASE}${path}`, { headers })
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

// Deterministische "random" per debiteurnummer
function rng(seed) {
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
const pick = (r, list) => list[Math.floor(r() * list.length)]

const EERSTE = ['Schelde', 'Kanaal', 'Haven', 'Delta', 'Noordzee', 'Polder', 'Kaai', 'Sluis', 'Dok', 'Getij', 'Kreek', 'Oostkade',
  'Westkade', 'Zeebries', 'Dijk', 'Ankerplaats', 'Golfslag', 'Meeuw', 'Baken', 'Vaargeul', 'Kustlicht', 'Zilte', 'Eb & Vloed', 'Kaapstander']
const TWEEDE = ['Logistiek', 'Terminals', 'Overslag', 'Chemie', 'Energie', 'Recycling', 'Bouw', 'Opslag', 'Metaal', 'Agro', 'Shipping',
  'Tankopslag', 'Bulk', 'Offshore', 'Transport', 'Projecten', 'Vastgoed', 'Stuwadoors', 'Windenergie', 'Staalbouw', 'Coatings', 'Food',
  'Scheepsreparatie', 'Containerdiensten']
const NL = {
  rechtsvorm: ['B.V.', 'B.V.', 'B.V.', 'N.V.', 'V.O.F.', 'Holding B.V.'],
  plaatsen: [['Vlissingen', '4380'], ['Terneuzen', '4530'], ['Borssele', '4454'], ['Middelburg', '4330'], ['Sas van Gent', '4551'], ['Sluiskil', '4541'], ['Goes', '4460']],
  straten: ['Havenweg', 'Kanaalweg', 'Industrieweg', 'Scheldekade', 'Dokweg', 'Sluisweg', 'Zeedijk', 'Loswal', 'Kaaistraat', 'Bijleveldhaven'],
  postcode: (r, basis) => `${Number(basis) + Math.floor(r() * 9)} ${String.fromCharCode(65 + Math.floor(r() * 26))}${String.fromCharCode(65 + Math.floor(r() * 26))}`,
}
const BE = {
  rechtsvorm: ['NV', 'NV', 'BV', 'BV', 'CommV'],
  plaatsen: [['Gent', '9000'], ['Zelzate', '9060'], ['Evergem', '9940'], ['Desteldonk', '9042'], ['Kluizendok', '9042'], ['Wondelgem', '9032'], ['Ertvelde', '9940']],
  straten: ['Kanaaldijk', 'Havenlaan', 'Dok-Noord', 'Skaldenstraat', 'Kluizendokstraat', 'Rodenhuizekaai', 'Zeehavenlaan', 'Moervaartkaai'],
  postcode: (_r, basis) => basis,
}

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'en').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function klantVoor(debiteurnummer, land, gebruikt) {
  const r = rng(debiteurnummer)
  const L = land === 'BE' ? BE : NL
  const [plaats, basis] = pick(r, L.plaatsen)
  let naam
  for (let i = 0; i < 20; i++) {
    naam = `${pick(r, EERSTE)} ${pick(r, TWEEDE)}${r() < 0.3 ? ` ${plaats}` : ''} ${pick(r, L.rechtsvorm)}`
    if (!gebruikt.has(naam)) break
  }
  gebruikt.add(naam)
  const handelsnaam = naam.replace(/ (B\.V\.|N\.V\.|V\.O\.F\.|Holding B\.V\.|NV|BV|CommV)$/, '')
  return {
    debiteurnummer,
    name: naam,
    address: `${pick(r, L.straten)} ${1 + Math.floor(r() * 180)}`,
    city: `${L.postcode(r, basis)} ${plaats}${land === 'BE' ? ' (BE)' : ''}`,
    email: `administratie@${slug(handelsnaam)}.example`,
    phone: null,
    notes: 'Fictieve klant (demo-gegevens), aangemaakt bij het debiteurnummer van bestaande contracten.',
  }
}

const CAPAKEY = /\b\d{5}[A-Z]\d{4}\/\d{2}[A-Z_]\d{3}\b/
const [contracts, customers] = await Promise.all([get('/api/contracts'), get('/api/customers')])
const bekend = new Set(customers.flatMap((k) => [k.debiteurnummer, k.debiteurnummerOud]).filter(Boolean))

// Land per debiteurnummer: België als de meeste contracten Belgische percelen hebben
const landTelling = {}
for (const c of contracts) {
  if (!c.debiteurnummer || bekend.has(c.debiteurnummer)) continue
  const t = (landTelling[c.debiteurnummer] ??= { BE: 0, NL: 0 })
  t[CAPAKEY.test(c.kadastrale ?? '') ? 'BE' : 'NL']++
}
const gebruikt = new Set(customers.map((k) => k.name))
const nieuw = Object.entries(landTelling)
  .sort(([a], [b]) => a.localeCompare(b, 'nl', { numeric: true }))
  .map(([deb, t]) => klantVoor(deb, t.BE > t.NL ? 'BE' : 'NL', gebruikt))

console.log(`${customers.length} bestaande klanten, ${nieuw.length} nieuwe fictieve klanten${DRY ? ' (dry-run)' : ''}`)
for (const k of nieuw.slice(0, 5)) console.log(`  ${k.debiteurnummer}  ${k.name}  ·  ${k.address}, ${k.city}`)
if (DRY) process.exit(0)

let ok = 0
const fouten = []
for (const k of nieuw) {
  const res = await fetch(`${BASE}/api/customers`, { method: 'POST', headers, body: JSON.stringify(k) })
  if (res.ok) ok++
  else fouten.push(`${k.debiteurnummer}: ${(await res.json().catch(() => ({}))).error ?? res.status}`)
}
console.log(`${ok} aangemaakt${fouten.length ? `, ${fouten.length} mislukt:\n  ${fouten.join('\n  ')}` : ''}`)
