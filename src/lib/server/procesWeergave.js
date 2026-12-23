import { AANVRAAG_VELDEN, CONTRACT_AANVRAAG_VELDEN, ontbrekendeAanvraagVelden, ontbrekendeContractVelden } from '@/lib/proces/definitie'
import { jaarwaardeContract } from '@/lib/server/proces'

const d = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null)
const leeg = (v) => v == null || String(v).trim() === ''

// Eén weergave van de aanvraag achter een proces: een CRM-deal (simulatie) of een conceptcontract (portaal)
export function samenvatting(p) {
  if (p.deal) {
    const x = p.deal
    return {
      bron: 'crm', nummer: x.dealNummer, klant: x.klantNaam, onderwerp: x.onderwerp, land: x.land,
      debiteurnummer: x.debiteurnummer, jaarwaarde: x.m2 && x.prijsPerM2 ? Math.round(x.m2 * x.prijsPerM2 * 100) / 100 : null,
      contractId: x.contractId, contractNummer: x.contractNummer,
      velden: Object.entries(AANVRAAG_VELDEN).map(([k, l]) => [l, k === 'startDatum' ? d(x[k]) : x[k] ?? null]),
      mist: ontbrekendeAanvraagVelden(x), bewerkHref: `/crm?deal=${x.id}`, bewerkLabel: 'aanvullen in CRM', dealId: x.id,
    }
  }
  const c = p.contract
  const prijs = c.fixedPrice ? (leeg(c.contractValue) ? null : `€ ${c.contractValue} per jaar (vaste prijs)`) : leeg(c.pricePerM2) ? null : `€ ${c.pricePerM2} per m²`
  const waarden = { ...c, startDate: d(c.startDate), endDate: d(c.endDate), prijs, m2: c.fixedPrice && leeg(c.m2) ? 'n.v.t. (vaste prijs)' : c.m2 }
  return {
    bron: 'portaal', nummer: c.contractNumber, klant: c.customerName, onderwerp: c.description, land: p.gegevens?.land ?? null,
    debiteurnummer: c.debiteurnummer, jaarwaarde: jaarwaardeContract(c) || null,
    contractId: c.id, contractNummer: c.status === 'active' ? c.contractNumber : null,
    velden: Object.entries(CONTRACT_AANVRAAG_VELDEN).map(([k, l]) => [l, leeg(waarden[k]) ? null : waarden[k]]),
    mist: ontbrekendeContractVelden(c), bewerkHref: `/contracts/${c.id}`, bewerkLabel: p.crmOpportunityId ? 'aanvullen in CRM en opnieuw ophalen, of in het contract' : 'aanvullen in het contract', dealId: null,
    crmOpportunityId: p.crmOpportunityId ?? null,
  }
}
