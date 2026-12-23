// Werkdagen voor de termijnen T1–T7: maandag t/m vrijdag, zonder de Nederlandse nationale feestdagen
// (Nieuwjaarsdag, 2e paasdag, Koningsdag, Bevrijdingsdag in lustrumjaren, Hemelvaart, 2e pinksterdag, kerst).
// Belgische feestdagen en eigen sluitingsdagen zitten er (nog) niet in.

const sleutel = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

function pasen(jaar) {
  // Anonieme gregoriaanse berekening
  const a = jaar % 19, b = Math.floor(jaar / 100), c = jaar % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const maand = Math.floor((h + l - 7 * m + 114) / 31), dag = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(jaar, maand - 1, dag)
}

const cache = new Map()
function feestdagen(jaar) {
  if (cache.has(jaar)) return cache.get(jaar)
  const p = pasen(jaar)
  const plus = (n) => new Date(p.getFullYear(), p.getMonth(), p.getDate() + n)
  const koning = new Date(jaar, 3, 27)
  if (koning.getDay() === 0) koning.setDate(26) // op zondag: zaterdag ervoor (valt dan in het weekend)
  const dagen = [new Date(jaar, 0, 1), plus(1), koning, plus(39), plus(50), new Date(jaar, 11, 25), new Date(jaar, 11, 26)]
  if (jaar % 5 === 0) dagen.push(new Date(jaar, 4, 5))
  const set = new Set(dagen.map(sleutel))
  cache.set(jaar, set)
  return set
}

export const isWerkdag = (d) => d.getDay() !== 0 && d.getDay() !== 6 && !feestdagen(d.getFullYear()).has(sleutel(d))

// Moment na n werkdagen vanaf start (zelfde tijdstip, op een werkdag)
export function plusWerkdagen(start, n) {
  const d = new Date(start)
  let over = n
  while (over > 0) {
    d.setDate(d.getDate() + 1)
    if (isWerkdag(d)) over--
  }
  return d
}

// Aantal hele werkdagen van a naar b (negatief als b eerder is)
export function werkdagenTussen(a, b) {
  const van = new Date(a), tot = new Date(b)
  const teken = tot >= van ? 1 : -1
  const [x, y] = teken > 0 ? [van, tot] : [tot, van]
  let n = 0
  const d = new Date(x)
  d.setHours(0, 0, 0, 0)
  const eind = new Date(y)
  eind.setHours(0, 0, 0, 0)
  while (d < eind) {
    d.setDate(d.getDate() + 1)
    if (isWerkdag(d)) n++
  }
  return teken * n
}
