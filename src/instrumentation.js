// Start bij het opstarten van de server; de termijncontrole draait alleen waar TERMIJN_CONTROLE=1 staat
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.TERMIJN_CONTROLE === '1') {
    const { startTermijnControle } = await import('./lib/server/termijnen')
    startTermijnControle()
  }
}
