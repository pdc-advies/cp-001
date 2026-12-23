// Melding in een Teams-kanaal via een webhook (Teams Workflows of een inkomende webhook).
// Alleen adressen van Microsoft, zodat de server niet naar willekeurige adressen kan posten.
const TOEGESTAAN = [/\.webhook\.office\.com$/i, /\.logic\.azure\.com$/i, /\.api\.powerplatform\.com$/i, /\.powerautomate\.com$/i]

export function geldigeTeamsUrl(v) {
  if (!v) return true
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && TOEGESTAAN.some((r) => r.test(u.hostname))
  } catch {
    return false
  }
}

// Adaptive Card-bericht; werkt met Teams Workflows ("bij ontvangst van een webhookverzoek") en oude connectors
export async function stuurTeams(url, { titel, tekst, link }) {
  if (!geldigeTeamsUrl(url)) return { fout: 'Ongeldig Teams-webhookadres' }
  const kaart = {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4',
        body: [{ type: 'TextBlock', text: titel, weight: 'Bolder', wrap: true }, { type: 'TextBlock', text: tekst, wrap: true }],
        actions: link ? [{ type: 'Action.OpenUrl', title: 'Openen in het Contractenportaal', url: link }] : [],
      },
    }],
  }
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(kaart), signal: AbortSignal.timeout(10000) })
    return res.ok ? { ok: true } : { fout: `Teams antwoordde ${res.status}` }
  } catch (e) {
    return { fout: `Teams niet bereikbaar: ${e.message}`.slice(0, 300) }
  }
}
