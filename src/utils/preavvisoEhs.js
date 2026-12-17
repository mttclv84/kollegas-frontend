// Preavviso EHS (17/12/2026): annullare l'aula o togliere un iscritto si può fino a 5 giorni
// lavorativi prima (lunedì-venerdì, festività non contate). Allineato a ehs.services.ultimo_giorno_preavviso.
export const GIORNI_LAVORATIVI_EHS = 5

export function ultimoGiornoPreavvisoEhs(dataIso) {
  if (!dataIso) return null
  const g = new Date(String(dataIso).slice(0, 10) + 'T00:00:00')
  let contati = 0
  while (contati < GIORNI_LAVORATIVI_EHS) {
    g.setDate(g.getDate() - 1)
    if (g.getDay() !== 0 && g.getDay() !== 6) contati += 1
  }
  return g
}

// true = oltre il preavviso: lo store non toglie più da solo (serve la richiesta di cancellazione).
export function oltrePreavvisoEhs(dataIso) {
  const limite = ultimoGiornoPreavvisoEhs(dataIso)
  if (!limite) return false
  const oggi = new Date(); oggi.setHours(0, 0, 0, 0)
  return oggi > limite
}
