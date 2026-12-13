import axios from 'axios'

export const CHIAVE_PIN = 'pin_area'
export const EVENTO_PIN_RICHIESTO = 'kollegas:pin-richiesto'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
  headers: { 'Content-Type': 'application/json' },
})

// Profilo in sola lettura: le scritture si fermano già qui (il backend le rifiuta comunque).
const SOLA_LETTURA_CONSENTITI = /^\/?auth\/|notifiche/

// SM (13/12/2026): sola lettura, ma può usare il PIN, gli avvisi, l'assistenza e scaricare i file.
const STORE_MANAGER_CONSENTITI = /^\/?(auth\/|gwu\/pin\/|ehs\/avvisi\/|assistenza\/|users\/audit\/download\/)|notifiche/

function isSolaLettura() {
  try {
    const u = JSON.parse(localStorage.getItem('user'))
    return !!(u?.sola_lettura || u?.visualizza_come)  // anche l'Admin in "Visualizza come"
  } catch { return false }
}

function isStoreManager() {
  try { return JSON.parse(localStorage.getItem('user'))?.livello_accesso === 'storemgr' } catch { return false }
}

api.interceptors.request.use((config) => {
  const metodo = (config.method || 'get').toLowerCase()
  if (metodo !== 'get' && isStoreManager() && !STORE_MANAGER_CONSENTITI.test(config.url || '')) {
    const detail = 'Profilo SM in sola lettura: operazione non consentita.'
    return Promise.reject({ config, response: { status: 403, data: { detail } }, message: detail })
  }
  if (metodo !== 'get' && isSolaLettura() && !SOLA_LETTURA_CONSENTITI.test(config.url || '')) {
    const detail = JSON.parse(localStorage.getItem('user') || '{}')?.visualizza_come
      ? 'Stai visualizzando Kollegas come un altro profilo: sola lettura, nessuna modifica.'
      : 'Profilo in sola lettura: operazione non consentita.'
    return Promise.reject({ config, response: { status: 403, data: { detail } }, message: detail })
  }
  const token = localStorage.getItem('access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  // Area Riservata: la verifica del PIN di questo browser (vedi PinGate).
  const pin = localStorage.getItem(CHIAVE_PIN)
  if (pin) config.headers['X-Pin'] = pin
  // People&Culture: il negozio su cui sta lavorando (il backend accetta solo i suoi).
  try {
    const negozio = localStorage.getItem('negozio_attivo')
    if (negozio) config.headers['X-Negozio'] = negozio
  } catch { /* storage non disponibile: vale il primo negozio */ }
  return config
})

// Il backend ruota il refresh token e invalida quello vecchio: se più richieste scadono
// insieme, il rinnovo deve avvenire una volta sola e le altre lo aspettano.
let rinnovoInCorso = null

function rinnovaSessione(refresh) {
  if (!rinnovoInCorso) {
    rinnovoInCorso = axios.post(
      `${import.meta.env.VITE_API_URL || 'http://localhost:8000/api'}/auth/refresh/`,
      { refresh }
    ).then(({ data }) => {
      localStorage.setItem('access_token', data.access)
      if (data.refresh) localStorage.setItem('refresh_token', data.refresh)
      return data.access
    }).finally(() => { rinnovoInCorso = null })
  }
  return rinnovoInCorso
}

// Dopo ogni modifica riuscita (Visto, approva, rifiuta, sblocca…) il menu ricontrolla i pallini rossi.
export const EVENTO_AGGIORNA_PALLINI = 'kollegas:aggiorna-pallini'

api.interceptors.response.use(
  (res) => {
    const metodo = (res.config?.method || 'get').toLowerCase()
    if (metodo !== 'get' && !/\/auth\//.test(res.config?.url || '')) {
      try { window.dispatchEvent(new Event(EVENTO_AGGIORNA_PALLINI)) } catch { /* niente */ }
    }
    return res
  },
  async (err) => {
    const original = err.config
    // Sessione già aperta quando è scattato l'obbligo di cambio password.
    if (err.response?.status === 403 && err.response.data?.codice === 'cambio_password_richiesto') {
      try {
        const utente = JSON.parse(localStorage.getItem('user'))
        localStorage.setItem('user', JSON.stringify({ ...utente, deve_cambiare_password: true }))
      } catch { /* la pagina di login gestisce il caso */ }
      if (window.location.pathname !== '/cambia-password') window.location.href = '/cambia-password'
      return Promise.reject(err)
    }
    // Verifica del PIN dell'Area Riservata scaduta o assente: la pagina torna a chiederlo.
    if (err.response?.status === 403 && err.response.data?.code === 'pin_richiesto') {
      try { localStorage.removeItem(CHIAVE_PIN); window.dispatchEvent(new Event(EVENTO_PIN_RICHIESTO)) } catch { /* niente */ }
      return Promise.reject(err)
    }
    // Credenziali errate al login: nessun token da rinnovare, l'errore lo mostra la pagina.
    if (err.response?.status === 401 && !original._retry && !original.url?.includes('/auth/login')) {
      original._retry = true
      const refresh = localStorage.getItem('refresh_token')
      if (refresh) {
        try {
          const access = await rinnovaSessione(refresh)
          original.headers.Authorization = `Bearer ${access}`
          return api(original)
        } catch {
          localStorage.clear()
          window.location.href = '/login'
        }
      } else {
        localStorage.clear()
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default api
