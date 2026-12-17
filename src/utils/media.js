// Foto e immagini salvate nel database: il server le restituisce come "/media/...", ma il sito e
// il server hanno indirizzi diversi. Qui si aggiunge l'indirizzo del server (17/12/2026).
const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '')

export function urlMedia(percorso) {
  if (!percorso) return null
  if (/^(https?:|data:|blob:)/.test(percorso)) return percorso
  return BASE + (percorso.startsWith('/') ? percorso : `/${percorso}`)
}
