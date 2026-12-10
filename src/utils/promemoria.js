import { useEffect, useState } from 'react'
import api from '../api/client'

// Promemoria per l'Admin: richieste in attesa nelle altre sezioni di Kollegas,
// raccolte in Richieste di Modifica per non perdere pezzi (decisione del 10/12/2026).
const FONTI = [
  { chiave: 'account', label: 'Richieste di creazione / eliminazione profilo', to: '/account',
    conta: () => api.get('/account-badge/').then(({ data }) => data.count || 0) },
  { chiave: 'password', label: 'Richieste reset password', to: '/richieste-password',
    conta: () => api.get('/richieste-reset-password/').then(({ data }) => data.length) },
  { chiave: 'ehs', label: 'Richieste di modifica EHS', to: '/ehs/richieste-modifica',
    conta: () => Promise.all([
      api.get('/ehs/richieste-inserimento/', { params: { stato: 'pending' } }).then(({ data }) => data.length),
      api.get('/richieste-cancellazione/', { params: { ambito: 'ehs', stato: 'pending' } }).then(({ data }) => data.length),
    ]).then(([a, b]) => a + b) },
  { chiave: 'assistenza', label: 'Assistenza: richieste nuove', to: '/assistenza',
    conta: () => api.get('/assistenza/contatori/').then(({ data }) => data.da_vedere || 0) },
  { chiave: 'gwu', label: 'Sblocchi GWU (destinazioni e valutazioni)', to: '/gwu',
    conta: () => api.get('/gwu/accesso/').then(({ data }) => data.sblocchi_in_attesa || 0) },
  { chiave: 'pin', label: 'Richieste di reset PIN Area Riservata', to: '/gwu?tab=accessi',
    conta: () => api.get('/gwu/pin/richieste/').then(({ data }) => data.length) },
  { chiave: 'archivio', label: 'Archivio documenti EHS: mesi da esportare', to: '/ehs/archivio',
    conta: () => api.get('/ehs/archivio-documenti/').then(({ data }) => (data.esportazione_aperta ? 0 : (data.mesi_precedenti || 0))) },
]

export function usePromemoriaAdmin(attivo, giro = 0) {
  const [voci, setVoci] = useState([])
  useEffect(() => {
    if (!attivo) { setVoci([]); return }
    let vivo = true
    Promise.all(FONTI.map(f => f.conta().catch(() => 0).then(n => ({ ...f, n }))))
      .then(r => { if (vivo) setVoci(r.filter(v => v.n > 0)) })
    return () => { vivo = false }
  }, [attivo, giro])
  return voci
}
