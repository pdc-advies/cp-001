// Contractnummers zoals ze in de huidige administratie voorkomen:
// - NL: klantcode (letters) + volgnummer van 4 cijfers, bv. OVET0012
// - BE: jaar (2 cijfers) + code (letter of Romeins cijfer) + volgnummer van 2 cijfers, bv. 21C05
export const NUMMER_REGELS = {
  NL: { label: 'Nederland', breedte: 4, voorbeeld: 'OVET0012', code: /^[A-Z]{2,6}$/, uitleg: 'Klantcode van 2 tot 6 letters, bv. OVET' },
  BE: { label: 'België', breedte: 2, voorbeeld: '21C05', code: /^([A-Z]|[IVX]{1,4})$/, uitleg: 'Code: één letter of een Romeins cijfer, bv. C of VI' },
}

export const normNummer = (s) => String(s ?? '').trim().toUpperCase()

// Het vaste deel van het nummer, of { error }
export function stamVoor({ land, code, jaar }) {
  const regel = NUMMER_REGELS[land]
  if (!regel) return { error: 'Kies Nederland of België' }
  const c = normNummer(code)
  if (!regel.code.test(c)) return { error: regel.uitleg }
  if (land === 'NL') return { stam: c, breedte: regel.breedte }
  const j = Number(jaar)
  if (!Number.isInteger(j) || j < 1900 || j > 2999) return { error: 'Vul een geldig jaar in' }
  return { stam: `${String(j).slice(2)}${c}`, breedte: regel.breedte }
}

// Volgende vrije nummer na het hoogste bestaande nummer met deze stam
export function volgendNummer(stam, breedte, bestaande) {
  let hoogste = 0
  let laatste = null
  for (const n of bestaande.map(normNummer)) {
    if (!n.startsWith(stam)) continue
    const rest = n.slice(stam.length)
    if (!/^\d+$/.test(rest)) continue
    if (Number(rest) >= hoogste) { hoogste = Number(rest); laatste = n }
  }
  return { voorstel: `${stam}${String(hoogste + 1).padStart(breedte, '0')}`, laatste, aantal: hoogste }
}
